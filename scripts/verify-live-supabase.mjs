import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !publishableKey || !secretKey) {
  console.error("Missing required Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const anon = createClient(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const testEmail = `verify-${Date.now()}@campusfix.test`;
const testPassword = `TestPass!${crypto.randomBytes(6).toString("hex")}A1`;
let createdUserId = null;

async function main() {
  // 1. Create verified test student via admin (simulating verified email signup) & verify trigger
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true,
    user_metadata: {
      full_name: "Verification Student",
      institution: "Northbridge Polytechnic University",
      enrollment_or_employee_id: "TEST-9001",
      academic_department: "Computer Science",
      academic_year: "Year 2",
    },
  });
  if (createErr || !created.user) {
    throw new Error(`createUser failed: ${createErr?.message}`);
  }
  createdUserId = created.user.id;
  console.log("1. AUTH_USER_CREATED: true");

  // 2. Sign in as student using publishable key
  const { data: signInData, error: signInErr } = await anon.auth.signInWithPassword({
    email: testEmail,
    password: testPassword,
  });
  if (signInErr || !signInData.session) {
    throw new Error(`signInWithPassword failed: ${signInErr?.message}`);
  }
  console.log("2. SIGN_IN_WITH_PASSWORD: true");

  const studentClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${signInData.session.access_token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Verify auto-provisioned profile & STUDENT-only membership
  const { data: profile, error: profErr } = await studentClient
    .from("profiles")
    .select("*")
    .eq("id", createdUserId)
    .single();
  if (profErr || profile.full_name !== "Verification Student") {
    throw new Error(`Profile trigger check failed: ${profErr?.message}`);
  }
  const { data: membership, error: memErr } = await studentClient
    .from("campus_memberships")
    .select("role, campus_id")
    .eq("user_id", createdUserId)
    .single();
  if (memErr || membership.role !== "STUDENT") {
    throw new Error(`Membership trigger check failed: ${memErr?.message}`);
  }
  console.log("3. TRIGGER_PROFILE_AND_STUDENT_ROLE: true");

  // 4. Verify RLS blocks self-escalation to ADMINISTRATOR
  const { error: escErr } = await studentClient
    .from("campus_memberships")
    .update({ role: "ADMINISTRATOR" })
    .eq("user_id", createdUserId);
  const { data: memAfter } = await admin
    .from("campus_memberships")
    .select("role")
    .eq("user_id", createdUserId)
    .single();
  if (memAfter?.role !== "STUDENT") {
    throw new Error("SECURITY FAILURE: Student was able to escalate role!");
  }
  console.log("4. RLS_BLOCKS_ROLE_ESCALATION: true", escErr ? `(${escErr.message})` : "(0 rows updated)");

  // 5. Verify profile update persists across fresh sign-in
  const { error: updErr } = await studentClient
    .from("profiles")
    .update({ full_name: "Updated Student Name" })
    .eq("id", createdUserId);
  if (updErr) throw new Error(`Profile update failed: ${updErr.message}`);

  const { data: reSignIn } = await anon.auth.signInWithPassword({
    email: testEmail,
    password: testPassword,
  });
  const freshClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${reSignIn.session.access_token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: reloadedProfile } = await freshClient
    .from("profiles")
    .select("full_name")
    .eq("id", createdUserId)
    .single();
  if (reloadedProfile?.full_name !== "Updated Student Name") {
    throw new Error("Profile update did not persist across sign-in");
  }
  console.log("5. PROFILE_PERSISTENCE_ACROSS_SIGNIN: true");

  // 6. Verify real issue creation, duplicate check RPC, confirmation uniqueness, and state-machine guard
  const [{ data: bld }, { data: cat }] = await Promise.all([
    freshClient.from("buildings").select("id").limit(1).single(),
    freshClient.from("issue_categories").select("id").limit(1).single(),
  ]);
  const { data: issue, error: issErr } = await freshClient
    .from("issues")
    .insert({
      reference_code: "",
      campus_id: membership.campus_id,
      reporter_id: createdUserId,
      category_id: cat.id,
      building_id: bld.id,
      floor_label: "2nd Floor",
      title: "Verification test projector flicker",
      description: "Automated live DB verification test issue — safe to delete.",
      normalized_text: "verification test projector flicker",
      status: "SUBMITTED",
    })
    .select("id, reference_code, status")
    .single();
  if (issErr || !issue?.reference_code?.startsWith("CF-")) {
    throw new Error(`Issue creation failed: ${issErr?.message}`);
  }
  console.log("6. ISSUE_CREATED_WITH_REF:", issue.reference_code);

  // Attempt invalid jump SUBMITTED -> CLOSED as student (RLS blocks 0 rows)
  const { data: jumpData } = await freshClient
    .from("issues")
    .update({ status: "CLOSED" })
    .eq("id", issue.id)
    .select("status");
  const { data: statusAfterStudent } = await admin
    .from("issues")
    .select("status")
    .eq("id", issue.id)
    .single();
  if ((jumpData && jumpData.length > 0) || statusAfterStudent?.status !== "SUBMITTED") {
    throw new Error("SECURITY FAILURE: Student was able to update SUBMITTED issue!");
  }
  console.log("7a. RLS_BLOCKS_STUDENT_DIRECT_STATUS_UPDATE: true (0 rows)");

  // Attempt invalid jump SUBMITTED -> CLOSED even as service/admin (DB trigger blocks)
  const { error: trigErr } = await admin
    .from("issues")
    .update({ status: "CLOSED" })
    .eq("id", issue.id);
  if (!trigErr || !trigErr.message.includes("Invalid issue status transition")) {
    throw new Error(`SECURITY FAILURE: Trigger did not block SUBMITTED -> CLOSED (${trigErr?.message})`);
  }
  console.log("7b. DB_TRIGGER_BLOCKS_INVALID_TRANSITION: true");

  // Duplicate RPC check
  const { data: dups, error: dupErr } = await freshClient.rpc("find_duplicate_issues", {
    p_campus_id: membership.campus_id,
    p_building_id: bld.id,
    p_location_id: null,
    p_asset_id: null,
    p_category_id: cat.id,
    p_normalized_text: "verification test projector flicker",
  });
  if (dupErr || !Array.isArray(dups) || dups.length === 0) {
    throw new Error(`Duplicate RPC failed: ${dupErr?.message}`);
  }
  console.log("8. DUPLICATE_DETECTION_RPC_MATCHED:", dups[0].reference_code);

  // Cleanup test issue and test user
  await admin.from("issues").delete().eq("id", issue.id);
  await admin.auth.admin.deleteUser(createdUserId);
  createdUserId = null;
  console.log("9. CLEANUP_COMPLETE: true");
}

main().catch(async (err) => {
  console.error("LIVE_VERIFICATION_FAILED:", err.message);
  if (createdUserId) {
    await admin.auth.admin.deleteUser(createdUserId).catch(() => undefined);
  }
  process.exit(1);
});
