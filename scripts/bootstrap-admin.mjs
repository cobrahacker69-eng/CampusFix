#!/usr/bin/env node
/**
 * Secure First-Administrator Bootstrap Script
 * Usage:
 *   node scripts/bootstrap-admin.mjs --email admin@university.edu --name "System Admin" [--campus northbridge-polytechnic] [--role ADMINISTRATOR]
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment (.env.local).
 * Never runs in the browser and never seeds predictable passwords.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    const k = argv[i]?.replace(/^--/, "");
    const v = argv[i + 1];
    if (k && v) args[k] = v;
  }
  return args;
}

loadEnvLocal();
const args = parseArgs(process.argv);

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const email = args.email;
const fullName = args.name || "Campus Administrator";
const campusSlug = args.campus || process.env.NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG || "northbridge-polytechnic";
const role = args.role || "ADMINISTRATOR";

if (!email || !["ADMINISTRATOR", "TECHNICIAN", "FACULTY", "STUDENT"].includes(role)) {
  console.error(
    "Usage: node scripts/bootstrap-admin.mjs --email <email> [--name <fullName>] [--campus <slug>] [--role ADMINISTRATOR|TECHNICIAN|FACULTY|STUDENT]"
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: campus, error: campusErr } = await admin
    .from("campuses")
    .select("id, name, slug")
    .eq("slug", campusSlug)
    .single();

  if (campusErr || !campus) {
    console.error(`Campus with slug "${campusSlug}" not found. Run migrations & seed.sql first.`);
    process.exit(1);
  }

  const { data: existingList } = await admin.auth.admin.listUsers();
  let user = existingList?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  let generatedPassword = null;

  if (!user) {
    generatedPassword = `${crypto.randomBytes(12).toString("base64url")}!A1`;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: generatedPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        institution: campus.name,
        enrollment_or_employee_id: "ADMIN-001",
        academic_department: "Campus Operations",
      },
    });
    if (createErr || !created.user) {
      console.error("Failed creating auth user:", createErr?.message);
      process.exit(1);
    }
    user = created.user;
  }

  const { error: memErr } = await admin
    .from("campus_memberships")
    .upsert(
      {
        campus_id: campus.id,
        user_id: user.id,
        role,
        is_active: true,
        provisioned_by: user.id,
      },
      { onConflict: "campus_id,user_id" }
    );

  if (memErr) {
    console.error("Failed assigning campus role:", memErr.message);
    process.exit(1);
  }

  await admin.from("audit_logs").insert({
    campus_id: campus.id,
    actor_id: user.id,
    action: "BOOTSTRAP_ROLE_PROVISIONED",
    target_table: "campus_memberships",
    target_id: user.id,
    metadata: { email, role, via: "scripts/bootstrap-admin.mjs" },
  });

  console.log(`Provisioned ${email} as ${role} on ${campus.name} (${campus.slug}).`);
  if (generatedPassword) {
    console.log("Temporary one-time password (rotate immediately after sign-in):");
    console.log(generatedPassword);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
