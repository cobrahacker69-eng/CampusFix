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

async function check() {
  if (!url || !publishableKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or publishable/anon key in .env.local");
    process.exit(1);
  }

  // 1. Auth health endpoint
  const authHealth = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
    headers: { apikey: publishableKey },
  });
  console.log("AUTH_HEALTH_STATUS:", authHealth.status);

  // 2. Supabase JS client REST/Auth check with publishable key
  const pubClient = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: pubErr } = await pubClient.from("campuses").select("id").limit(1);
  console.log("PUBLISHABLE_CLIENT_REACHABLE:", pubErr ? pubErr.message : "OK (campuses table exists)");

  // 3. Admin / secret key check (read-only listUsers page=1 perPage=1)
  if (secretKey) {
    const admin = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
    console.log(
      "SECRET_ADMIN_API_OK:",
      !error,
      error ? `(${error.message})` : `(users_checked=${data.users.length})`
    );
  } else {
    console.log("SECRET_ADMIN_API_OK: false (SUPABASE_SECRET_KEY missing)");
  }
}

check().catch((err) => {
  console.error("CONNECTIVITY_ERROR:", err.message);
  process.exit(1);
});
