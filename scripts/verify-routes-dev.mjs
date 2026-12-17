import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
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

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const testEmail = `p8-verify-${Date.now()}@campusfix.test`;
const testPassword = `Verify!${crypto.randomBytes(6).toString("hex")}A1`;
let userId = null;

async function main() {
  // Create temporary ADMIN user to verify all routes including admin routes
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true,
    user_metadata: {
      full_name: "Phase8 Verify Admin",
      institution: "Northbridge Polytechnic University",
      enrollment_or_employee_id: "P8-ADM-01",
      academic_department: "Campus Operations",
    },
  });
  if (createErr || !created.user) throw new Error(createErr?.message || "createUser failed");
  userId = created.user.id;

  const { data: campus } = await admin.from("campuses").select("id").limit(1).single();
  await admin
    .from("campus_memberships")
    .update({ role: "ADMINISTRATOR" })
    .eq("user_id", userId)
    .eq("campus_id", campus.id);

  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`${page.url()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => {
    pageErrors.push(`${page.url()}: ${err.message}`);
  });

  // Sign in via UI
  const tLogin0 = performance.now();
  await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
  await page.locator("#signin-email").waitFor({ state: "visible" });
  await page.fill("#signin-email", testEmail);
  await page.fill("#signin-password", testPassword);
  await Promise.all([
    page.waitForURL(/\/dashboard/, { timeout: 25000 }),
    page.getByRole("button", { name: "Sign In" }).click(),
  ]);
  await page.waitForLoadState("domcontentloaded");
  console.log(`LOGIN->DASHBOARD: ${Math.round(performance.now() - tLogin0)}ms`);

  const routes = [
    "/dashboard",
    "/issues",
    "/issues/new",
    "/work-orders",
    "/intelligence",
    "/analytics",
    "/notifications",
    "/settings",
    "/admin/issues",
    "/admin/locations",
    "/admin/staff",
    "/admin/announcements",
  ];

  for (const r of routes) {
    const t0 = performance.now();
    await page.goto(`${baseUrl}${r}`, { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForLoadState("networkidle", { timeout: 25000 }).catch(() => undefined);
    const ms = Math.round(performance.now() - t0);
    const bodyText = await page.locator("body").innerText();
    const hasNextError =
      bodyText.includes("Application error") ||
      bodyText.includes("Date.now()") ||
      bodyText.includes("Unhandled Runtime Error");
    console.log(`ROUTE ${r}: ${ms}ms | errorOverlay=${hasNextError}`);
  }

  console.log("CONSOLE_ERRORS:", consoleErrors.length);
  for (const e of consoleErrors) console.log("  CE:", e);
  console.log("PAGE_ERRORS:", pageErrors.length);
  for (const e of pageErrors) console.log("  PE:", e);

  await browser.close();
}

main()
  .catch((err) => {
    console.error("VERIFY_ROUTES_ERROR:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (userId) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    }
  });
