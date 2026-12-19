import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { createIssueSchema } from "@/lib/validators/issues";
import { evaluateIssuePriority } from "@/lib/intelligence/priority";
import { normalizeIssueText } from "@/lib/security/sanitize";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";
  const priority = searchParams.get("priority")?.trim() ?? "";
  const categoryId = searchParams.get("categoryId")?.trim() ?? "";
  const buildingId = searchParams.get("buildingId")?.trim() ?? "";
  const scope = searchParams.get("scope") ?? "all";
  const archived = searchParams.get("archived") === "true" && ctx.role === "ADMINISTRATOR";
  const days = Number(searchParams.get("days") ?? 0);
  const sort = searchParams.get("sort") ?? "newest";
  const page = Math.max(1, Number(searchParams.get("page") ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? 15)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("issues")
    .select(
      "id, reference_code, title, status, priority, confirmation_count, safety_flagged, is_privacy_restricted, is_archived, floor_label, sla_due_at, created_at, reporter_id, building_id, category_id, location_id, asset_id, buildings(name, code), issue_categories(name, subcategory), locations(room_code, name, is_private_residential)",
      { count: "exact" }
    )
    .eq("campus_id", ctx.campus.id)
    .eq("is_archived", archived);

  if (sort === "oldest") {
    query = query.order("created_at", { ascending: true });
  } else if (sort === "confirmations") {
    query = query.order("confirmation_count", { ascending: false }).order("created_at", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  query = query.range(from, to);

  if (Number.isFinite(days) && days > 0) {
    query = query.gte("created_at", new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString());
  }

  if (scope === "mine") {
    query = query.eq("reporter_id", ctx.user.id);
  }
  if (status) {
    query = query.eq("status", status);
  }
  if (priority) {
    query = query.eq("priority", priority);
  }
  if (categoryId) {
    query = query.eq("category_id", categoryId);
  }
  if (buildingId) {
    query = query.eq("building_id", buildingId);
  }
  if (q) {
    const safeQ = q.replace(/[%_,()]/g, " ").trim();
    if (safeQ) {
      query = query.or(`title.ilike.%${safeQ}%,reference_code.ilike.%${safeQ}%`);
    }
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const isStaff = ctx.role === "ADMINISTRATOR" || ctx.role === "TECHNICIAN";
  const sanitized = (data ?? []).map((row) => {
    const rec = row as Record<string, unknown>;
    const restricted = Boolean(rec.is_privacy_restricted);
    const isOwner = rec.reporter_id === ctx.user.id;
    return {
      ...rec,
      // Privacy-safe projection: mask exact private residential room info for unrelated peers
      locations:
        restricted && !isOwner && !isStaff
          ? { room_code: "PRIVATE", name: "Private Residential Area", is_private_residential: true }
          : rec.locations,
    };
  });

  return NextResponse.json({
    issues: sanitized,
    total: count ?? 0,
    page,
    pageSize,
  });
}

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`create-issue:${ctx.user.id}`, 12, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // Idempotency check to prevent accidental duplicate submissions from double-clicks
  if (input.idempotencyKey) {
    const { data: existing } = await supabase
      .from("issues")
      .select("id, reference_code, status")
      .eq("reporter_id", ctx.user.id)
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ issue: existing, deduplicatedByKey: true }, { status: 200 });
    }
  }

  // Verify category, building, location, asset all belong to caller's campus
  const [{ data: category }, { data: building }, locationRes, assetRes] = await Promise.all([
    supabase
      .from("issue_categories")
      .select("*")
      .eq("id", input.categoryId)
      .eq("campus_id", ctx.campus.id)
      .single(),
    supabase
      .from("buildings")
      .select("*")
      .eq("id", input.buildingId)
      .eq("campus_id", ctx.campus.id)
      .single(),
    input.locationId
      ? supabase
          .from("locations")
          .select("*")
          .eq("id", input.locationId)
          .eq("campus_id", ctx.campus.id)
          .single()
      : Promise.resolve({ data: null }),
    input.assetId
      ? supabase
          .from("assets")
          .select("*")
          .eq("id", input.assetId)
          .eq("campus_id", ctx.campus.id)
          .single()
      : Promise.resolve({ data: null }),
  ]);

  if (!category || !building) {
    return NextResponse.json(
      { error: "Selected category or building does not belong to your campus." },
      { status: 400 }
    );
  }

  const location = locationRes.data;
  const asset = assetRes.data;
  const isPrivacyRestricted = Boolean(
    location?.is_private_residential || building.building_type === "HOSTEL" && !location
  );

  const evalResult = evaluateIssuePriority({
    title: input.title,
    description: input.description,
    categoryName: category.name,
    baseSafetyRisk: category.base_safety_risk,
    isSafetySensitive: category.is_safety_sensitive,
    categorySafetyGuidance: category.safety_guidance,
    locationCriticality: location?.criticality ?? "MEDIUM",
    assetCriticality: asset?.criticality ?? null,
    userUrgency: input.userUrgency,
    confirmationCount: 1,
    slaTargetHours: category.default_sla_hours,
  });

  const slaDueAt = new Date(
    Date.now() + category.default_sla_hours * 60 * 60 * 1000
  ).toISOString();

  const { data: created, error: insertErr } = await supabase
    .from("issues")
    .insert({
      reference_code: "", // Populated atomically by trg_assign_issue_reference
      campus_id: ctx.campus.id,
      reporter_id: ctx.user.id,
      category_id: category.id,
      building_id: building.id,
      location_id: location?.id ?? null,
      asset_id: asset?.id ?? null,
      floor_label: input.floorLabel,
      unregistered_room_code: !location && input.unregisteredRoomCode ? input.unregisteredRoomCode.toUpperCase() : null,
      room_verification_status:
        !location && input.unregisteredRoomCode
          ? "PENDING_ADMIN_VERIFICATION"
          : "NOT_APPLICABLE",
      custom_location_note: input.customLocationNote || null,
      title: input.title,
      description: input.description,
      normalized_text: normalizeIssueText(`${input.title} ${input.description}`),
      user_urgency: input.userUrgency,
      recommended_priority: evalResult.recommendedPriority,
      priority: evalResult.recommendedPriority,
      priority_reasons: evalResult.reasons,
      safety_flagged: evalResult.safetyFlagged,
      safety_guidance: evalResult.safetyGuidance,
      status: "SUBMITTED",
      is_privacy_restricted: isPrivacyRestricted,
      confirmation_count: 1,
      sla_due_at: slaDueAt,
      idempotency_key: input.idempotencyKey ?? null,
    })
    .select("*")
    .single();

  if (insertErr || !created) {
    return NextResponse.json(
      { error: insertErr?.message ?? "Failed to create issue" },
      { status: 400 }
    );
  }

  // Record reporter's initial confirmation, status history, notification, and audit log
  await Promise.all([
    supabase.from("issue_confirmations").insert({
      campus_id: ctx.campus.id,
      issue_id: created.id,
      user_id: ctx.user.id,
    }),
    supabase.from("issue_status_history").insert({
      campus_id: ctx.campus.id,
      issue_id: created.id,
      previous_status: null,
      new_status: "SUBMITTED",
      actor_id: ctx.user.id,
      reason: "Initial issue submission",
    }),
    supabase.from("notifications").insert({
      campus_id: ctx.campus.id,
      user_id: ctx.user.id,
      type: "ISSUE_SUBMITTED",
      title: `Report logged: ${created.reference_code}`,
      body: `Your issue "${created.title}" has been recorded with ${created.priority} priority.`,
      link_url: `/issues/${created.id}`,
      related_issue_id: created.id,
    }),
    supabase.from("audit_logs").insert({
      campus_id: ctx.campus.id,
      actor_id: ctx.user.id,
      action: "ISSUE_CREATED",
      target_table: "issues",
      target_id: created.id,
      metadata: {
        reference_code: created.reference_code,
        recommended_priority: created.recommended_priority,
        safety_flagged: created.safety_flagged,
      },
    }),
  ]);

  // Notify active campus administrator(s) of the newly submitted complaint
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: admins } = await admin
      .from("campus_memberships")
      .select("user_id")
      .eq("campus_id", ctx.campus.id)
      .eq("role", "ADMINISTRATOR")
      .eq("is_active", true);
    const recipients = (admins ?? []).filter((a) => a.user_id !== ctx.user.id);
    if (recipients.length > 0) {
      await admin.from("notifications").insert(
        recipients.map((a) => ({
          campus_id: ctx.campus.id,
          user_id: a.user_id,
          type: "NEW_ISSUE_REPORTED",
          title: `New report: ${created.reference_code}`,
          body: `${ctx.profile.full_name} reported "${created.title}" (${created.priority}).`,
          link_url: `/issues/${created.id}`,
          related_issue_id: created.id,
        }))
      );
    }
  }

  return NextResponse.json({ issue: created }, { status: 201 });
}
