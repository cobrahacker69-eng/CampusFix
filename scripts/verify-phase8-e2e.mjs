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

const screenshotDir =
  process.env.SCREENSHOT_DIR ||
  "C:\\Users\\erson\\.gemini\\antigravity\\brain\\76ed5c64-0913-44fb-b9ff-2652754785ba\\scratch";
fs.mkdirSync(screenshotDir, { recursive: true });

// Minimal valid 1x1 PNG buffer
const VALID_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const createdUserIds = [];
const createdIssueIds = [];

async function cleanupFixtures() {
  for (const id of createdIssueIds.splice(0)) {
    try {
      await admin.from("issues").delete().eq("id", id);
    } catch {}
  }
  for (const uid of createdUserIds.splice(0)) {
    try {
      await admin.auth.admin.deleteUser(uid);
    } catch {}
  }
}

process.on("SIGINT", async () => {
  await cleanupFixtures();
  process.exit(130);
});
process.on("SIGTERM", async () => {
  await cleanupFixtures();
  process.exit(143);
});

async function makeUser(prefix, role, campusId, fullName) {
  const email = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}@campusfix.test`;
  const password = `Pass!${crypto.randomBytes(6).toString("hex")}A1`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      institution: "Northbridge Polytechnic University",
      enrollment_or_employee_id: prefix.toUpperCase(),
      academic_department: "Computer Science",
    },
  });
  if (error || !data.user) throw new Error(`createUser ${prefix}: ${error?.message}`);
  createdUserIds.push(data.user.id);

  if (role !== "STUDENT") {
    await admin
      .from("campus_memberships")
      .update({ role })
      .eq("user_id", data.user.id)
      .eq("campus_id", campusId);
  }
  await admin
    .from("user_preferences")
    .upsert({ user_id: data.user.id, active_campus_id: campusId }, { onConflict: "user_id" });
  return { id: data.user.id, email, password, fullName };
}

async function uiLogin(browser, email, password) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto(`${baseUrl}/login`, { waitUntil: "load" });
  await page.fill("#signin-email", email);
  await page.fill("#signin-password", password);
  await Promise.all([
    page.waitForURL(/\/dashboard/, { timeout: 25000 }),
    page.getByRole("button", { name: "Sign In" }).click(),
  ]);
  return { context, page, errors };
}

async function main() {
  const { data: campus } = await admin
    .from("campuses")
    .select("id")
    .eq("slug", "northbridge-polytechnic")
    .single();
  const [studentA, studentB, tech, adminUser] = await Promise.all([
    makeUser("p8-stua", "STUDENT", campus.id, "Student A Tester"),
    makeUser("p8-stub", "STUDENT", campus.id, "Student B Tester"),
    makeUser("p8-tech", "TECHNICIAN", campus.id, "Tech Tester"),
    makeUser("p8-adm", "ADMINISTRATOR", campus.id, "Admin Tester"),
  ]);

  const browser = await chromium.launch();
  const allErrors = [];
  const timings = {};

  try {
    // 1. Student A logs in, updates profile, submits issue with attachment
    const t0 = performance.now();
    const sA = await uiLogin(browser, studentA.email, studentA.password);
    timings.studentLoginDashboardMs = Math.round(performance.now() - t0);
    await sA.page.screenshot({ path: path.join(screenshotDir, "01-student-dashboard.png") });

    // Profile update persistence
    const tSettings = performance.now();
    await sA.page.getByRole("link", { name: "Settings & Profile" }).click();
    await sA.page.waitForURL(/\/settings/);
    timings.warmNavSettingsMs = Math.round(performance.now() - tSettings);
    await sA.page.fill("#prof-name", "Student A Verified");
    await sA.page.getByRole("button", { name: "Save Profile" }).click();
    await sA.page.getByText("Profile updated and persisted.").waitFor({ timeout: 10000 });
    await sA.page.reload({ waitUntil: "load" });
    const persistedName = await sA.page.inputValue("#prof-name");
    if (persistedName !== "Student A Verified") {
      throw new Error(`Profile name did not persist: ${persistedName}`);
    }
    console.log("PASS: Student A profile update persisted across reload");

    // Submit issue with attachment (3-step wizard)
    await sA.page.getByRole("link", { name: "Report Issue", exact: true }).click();
    await sA.page.waitForURL(/\/issues\/new/);
    await sA.page.fill("#issue-floor", "2nd Floor");
    await sA.page.getByRole("button", { name: /Next: Problem/i }).click();
    await sA.page.fill("#issue-title", "E2E Projector HDMI Signal Failure 204");
    await sA.page.locator("#issue-category").selectOption({ index: 1 });
    await sA.page.fill(
      "#issue-desc",
      "Projector in Lecture Hall 204 shows intermittent no-signal flicker during classes."
    );
    const tmpPng = path.join(screenshotDir, "test-attachment.png");
    fs.writeFileSync(tmpPng, VALID_PNG);
    await sA.page.locator('input[type="file"][multiple]').setInputFiles(tmpPng);
    await sA.page.getByRole("button", { name: /Next: Review/i }).click();
    await Promise.all([
      sA.page.waitForURL(/\/issues\/[0-9a-f-]+\?created=1/, { timeout: 25000 }),
      sA.page.getByRole("button", { name: "Submit Maintenance Report" }).click(),
    ]);
    const issueUrl = new URL(sA.page.url());
    const issueId = issueUrl.pathname.split("/").pop();
    createdIssueIds.push(issueId);
    console.log("PASS: Student A submitted issue with attachment:", issueId);

    // 2. Student B confirms duplicate
    const sB = await uiLogin(browser, studentB.email, studentB.password);
    await sB.page.goto(`${baseUrl}/issues/${issueId}`, { waitUntil: "load" });
    await sB.page.getByRole("button", { name: /Confirm Issue/i }).click();
    await sB.page.getByText(/Confirmed \(2\)/).waitFor({ timeout: 20000 });
    console.log("PASS: Student B confirmed existing issue (count=2)");
    allErrors.push(...sB.errors);
    await sB.context.close();

    // 3. Administrator reviews, assigns to Technician, checks analytics & intelligence
    const adm = await uiLogin(browser, adminUser.email, adminUser.password);
    await adm.page.screenshot({ path: path.join(screenshotDir, "02-admin-dashboard.png") });
    await adm.page.goto(`${baseUrl}/issues/${issueId}`, { waitUntil: "load" });
    await adm.page.getByRole("button", { name: /Assign Technician/i }).click();
    await adm.page.selectOption("#assign-tech", tech.id);
    await adm.page.fill("#assign-note", "Inspect HDMI wall plate in 204.");
    await adm.page.locator("form").getByRole("button", { name: "Assign Work Order" }).click();
    await adm.page.getByText("Assigned").first().waitFor({ timeout: 10000 });
    console.log("PASS: Admin assigned issue to Technician");

    // Global Search check
    const searchInput = adm.page.getByLabel("Global campus search");
    await searchInput.fill("E2E Projector");
    await adm.page.getByText("E2E Projector HDMI Signal Failure 204").first().waitFor({ timeout: 10000 });
    console.log("PASS: Global search returned live matching issue");

    // Analytics & Intelligence warm nav
    const tAnalytics = performance.now();
    await adm.page.getByRole("link", { name: "Analytics & Reports" }).click();
    await adm.page.waitForURL(/\/analytics/);
    timings.warmNavAnalyticsMs = Math.round(performance.now() - tAnalytics);
    await adm.page.screenshot({ path: path.join(screenshotDir, "03-analytics.png") });

    allErrors.push(...adm.errors);
    await adm.context.close();

    // 4. Technician accepts, starts, uploads evidence, completes
    const tTech = await uiLogin(browser, tech.email, tech.password);
    await tTech.page.getByRole("link", { name: "Work Orders", exact: true }).click();
    await tTech.page.waitForURL(/\/work-orders/);
    await tTech.page.getByRole("button", { name: "Accept" }).first().click();
    await tTech.page.getByText("Work order updated (ACCEPT)").waitFor({ timeout: 15000 });
    await tTech.page.getByRole("button", { name: "Start Repair" }).first().click();
    await tTech.page.getByText("Work order updated (START)").waitFor({ timeout: 15000 });
    await tTech.page.getByRole("button", { name: "Submit Completion" }).first().click();
    await tTech.page.locator("#wo-complete-notes").waitFor({ state: "visible", timeout: 10000 });
    await tTech.page.fill("#wo-complete-notes", "Replaced faulty HDMI coupler and verified 1080p.");
    await tTech.page.locator("#wo-evidence").setInputFiles(tmpPng);
    await tTech.page.getByRole("button", { name: "Submit for Reporter Verification" }).click();
    await tTech.page.getByText("Work order updated (COMPLETE)").waitFor({ timeout: 15000 });
    console.log("PASS: Technician completed repair with evidence");
    allErrors.push(...tTech.errors);
    await tTech.context.close();

    // 5. Student A verifies & closes, then tests reopen
    await sA.page.goto(`${baseUrl}/issues/${issueId}`, { waitUntil: "load" });
    await sA.page.getByRole("button", { name: /Verify Repair & Close/i }).click();
    await sA.page.getByRole("button", { name: "Confirm", exact: true }).click();
    await sA.page.getByText("Verified closure by reporter").waitFor({ timeout: 10000 });
    console.log("PASS: Student A verified repair and closed issue");

    await sA.page.getByRole("button", { name: "Reopen" }).click();
    await sA.page.fill("#transition-reason", "Flicker returned after 10 minutes of projector use.");
    await sA.page.getByRole("button", { name: "Confirm", exact: true }).click();
    await sA.page.getByText("Reopened").first().waitFor({ timeout: 10000 });
    console.log("PASS: Student A reopened issue with explanation");

    allErrors.push(...sA.errors);
    await sA.context.close();

    // Verify audit trail in DB
    const { count: auditCount } = await admin
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("target_id", issueId);
    if (!auditCount || auditCount < 2) {
      throw new Error(`Expected audit_logs entries for issue, got ${auditCount}`);
    }
    console.log("PASS: Audit trail verified (", auditCount, "entries)");
    console.log("TIMINGS_MS:", JSON.stringify(timings));
    console.log("TOTAL_BROWSER_ERRORS:", allErrors.length);
    if (allErrors.length > 0) {
      console.error("BROWSER_ERRORS:", allErrors);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    for (const id of createdIssueIds) {
      try {
        await admin.from("issues").delete().eq("id", id);
      } catch {}
    }
    for (const uid of createdUserIds) {
      try {
        await admin.auth.admin.deleteUser(uid);
      } catch {}
    }
  }
}

main().catch((err) => {
  console.error("E2E_FAILED:", err);
  process.exit(1);
});
