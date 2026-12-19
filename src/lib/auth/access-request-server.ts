import "server-only";
import { z } from "zod";
import { createClient, type User } from "@supabase/supabase-js";

const pendingMetadataSchema = z.object({
  campusSlug: z.literal("msrit-bengaluru").default("msrit-bengaluru"),
  requestedRole: z.enum(["TECHNICIAN", "FACULTY"]),
  identifier: z.string().trim().min(2).max(60),
  department: z.string().trim().max(100).optional().nullable(),
  designation: z.string().trim().max(100).optional().nullable(),
  specialization: z.string().trim().max(120).optional().nullable(),
  justification: z.string().trim().min(10).max(1000),
});

export async function ensurePendingAccessRequestFromMetadata(user: User) {
  const rawPending = user.user_metadata?.pending_access_request;
  if (!rawPending) return null;

  const parsed = pendingMetadataSchema.safeParse(rawPending);
  if (!parsed.success) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const [{ data: campus }, { data: profile }] = await Promise.all([
    admin
      .from("campuses")
      .select("id, name")
      .eq("slug", parsed.data.campusSlug)
      .eq("is_active", true)
      .maybeSingle(),
    admin.from("profiles").select("id, full_name, email").eq("id", user.id).maybeSingle(),
  ]);

  if (!campus || !profile) return null;

  // If already approved in campus_memberships, no new pending request needed
  const { data: existingMembership } = await admin
    .from("campus_memberships")
    .select("id, role, is_active")
    .eq("user_id", user.id)
    .eq("campus_id", campus.id)
    .eq("role", parsed.data.requestedRole)
    .eq("is_active", true)
    .maybeSingle();

  if (existingMembership) {
    return { status: "ALREADY_APPROVED" as const };
  }

  // Idempotent: return existing PENDING request if already created
  const { data: existingPending } = await admin
    .from("role_access_requests")
    .select("*")
    .eq("user_id", user.id)
    .eq("campus_id", campus.id)
    .eq("requested_role", parsed.data.requestedRole)
    .eq("status", "PENDING")
    .maybeSingle();

  if (existingPending) {
    return { status: "PENDING" as const, request: existingPending };
  }

  const { data: inserted, error: insErr } = await admin
    .from("role_access_requests")
    .insert({
      campus_id: campus.id,
      user_id: user.id,
      email: profile.email,
      full_name: profile.full_name,
      requested_role: parsed.data.requestedRole,
      identifier: parsed.data.identifier,
      department: parsed.data.department?.trim() || null,
      designation: parsed.data.designation?.trim() || null,
      specialization: parsed.data.specialization?.trim() || null,
      justification: parsed.data.justification,
      status: "PENDING",
    })
    .select("*")
    .single();

  if (insErr) {
    return null;
  }

  await admin.from("audit_logs").insert({
    campus_id: campus.id,
    actor_id: user.id,
    action: "ROLE_ACCESS_REQUEST_SUBMITTED",
    target_table: "role_access_requests",
    target_id: inserted.id,
    metadata: {
      requested_role: parsed.data.requestedRole,
      source: "email_verification_auto_submit",
    },
  });

  const { data: admins } = await admin
    .from("campus_memberships")
    .select("user_id")
    .eq("campus_id", campus.id)
    .eq("role", "ADMINISTRATOR")
    .eq("is_active", true);

  if (admins && admins.length > 0) {
    await admin.from("notifications").insert(
      admins.map((a) => ({
        campus_id: campus.id,
        user_id: a.user_id,
        type: "NEW_ACCESS_REQUEST",
        title: `New ${parsed.data.requestedRole} access request`,
        body: `${profile.full_name} verified their email and requested ${parsed.data.requestedRole} access for ${campus.name}.`,
        link_url: "/admin/staff",
      }))
    );
  }

  return { status: "PENDING" as const, request: inserted };
}
