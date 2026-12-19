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

let userId = null;
let createdIssueId = null;

async function cleanupFixtures() {
  if (createdIssueId) {
    const id = createdIssueId;
    createdIssueId = null;
    try {
      await admin.from("issues").delete().eq("id", id);
    } catch {}
  }
  if (userId) {
    const uid = userId;
    userId = null;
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

async function main() {
  const [{ data: msrit }, { data: northbridge }] = await Promise.all([
    admin.from("campuses").select("id").eq("slug", "msrit-bengaluru").single(),
    admin.from("campuses").select("id").eq("slug", "northbridge-polytechnic").single(),
  ]);

  const email = `p9-verify-${Date.now()}@campusfix.test`;
  const password = `Pass!${crypto.randomBytes(6).toString("hex")}A1`;
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: "Phase9 MSRIT Admin",
      institution: "Ramaiah Institute of Technology",
      enrollment_or_employee_id: "P9-ADM-01",
      academic_department: "AI & Data Science",
    },
  });
  if (createErr || !created.user) throw new Error(createErr?.message || "createUser failed");
  userId = created.user.id;

  // Grant admin membership in BOTH campuses so we can test Campus Switcher + MSRIT
  await admin.from("campus_memberships").upsert(
    [
      {
        campus_id: northbridge.id,
        user_id: userId,
        role: "ADMINISTRATOR",
        is_active: true,
        provisioned_by: userId,
      },
      {
        campus_id: msrit.id,
        user_id: userId,
        role: "ADMINISTRATOR",
        is_active: true,
        provisioned_by: userId,
      },
    ],
    { onConflict: "campus_id,user_id" }
  );
  await admin
    .from("user_preferences")
    .update({ active_campus_id: msrit.id })
    .eq("user_id", userId);

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(`${page.url()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => pageErrors.push(`${page.url()}: ${e.message}`));

  try {
    // 1. Login & verify MSRIT Prototype workspace
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.locator("#signin-email").waitFor({ state: "visible" });
    await page.fill("#signin-email", email);
    await page.fill("#signin-password", password);
    await Promise.all([
      page.waitForURL(/\/dashboard/, { timeout: 25000 }),
      page.getByRole("button", { name: "Sign In" }).click(),
    ]);
    await page
      .getByText(/Independent campus maintenance prototype for Ramaiah Institute of Technology/i)
      .waitFor({ timeout: 10000 });
    console.log("PASS: MSRIT prototype banner & dashboard loaded");

    // 2. Instant Theme Switching test (including slow-network /api/profile delay of 2000ms)
    await page.route("**/api/profile", async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue().catch(() => {});
    });

    const themeBtn = page.getByRole("button", { name: "Switch color theme" });
    await themeBtn.waitFor({ state: "visible" });
    const hadDarkBefore = await page.evaluate(() =>
      document.documentElement.classList.contains("dark")
    );
    const tTheme0 = performance.now();
    await page.evaluate(() => {
      window.__themePerf = { clickTs: 0, domTs: 0 };
      const btn = document.querySelector('button[aria-label="Switch color theme"]');
      if (btn) {
        btn.addEventListener("click", () => {
          window.__themePerf.clickTs = performance.now();
        }, { once: true });
      }
      const obs = new MutationObserver(() => {
        window.__themePerf.domTs = performance.now();
        obs.disconnect();
      });
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    });
    await themeBtn.click();
    // Wait strictly for DOM class flip (must happen immediately, NOT after 2000ms API delay)
    await page.waitForFunction(
      (prevDark) => document.documentElement.classList.contains("dark") !== prevDark,
      hadDarkBefore,
      { timeout: 500 }
    );
    const themeDomMs = await page.evaluate(() =>
      window.__themePerf?.domTs && window.__themePerf?.clickTs
        ? Math.round((window.__themePerf.domTs - window.__themePerf.clickTs) * 100) / 100
        : -1
    );
    const themeSwitchMs = Math.round(performance.now() - tTheme0);
    console.log(`PASS: Instant theme switch DOM update in ${themeDomMs}ms in-page (${themeSwitchMs}ms total with Playwright click)`);

    // Verify theme persists across reload
    await page.waitForTimeout(2200);
    await page.unroute("**/api/profile");
    await page.reload({ waitUntil: "load" });
    const darkAfterReload = await page.evaluate(() =>
      document.documentElement.classList.contains("dark")
    );
    if (darkAfterReload === hadDarkBefore) {
      throw new Error("Theme preference did not persist across reload!");
    }
    console.log("PASS: Theme preference persisted across reload");

    // Verify Settings theme select is synchronized with Header
    await page.getByRole("link", { name: "Settings & Profile" }).click();
    await page.waitForURL(/\/settings/);
    const selectVal = await page.inputValue("#pref-theme");
    if (selectVal !== (darkAfterReload ? "dark" : "light")) {
      throw new Error(`Settings theme select out of sync: ${selectVal}`);
    }
    console.log("PASS: Header and Settings theme select are synchronized:", selectVal);
    await page.screenshot({ path: path.join(screenshotDir, "p9-settings-light.png") });

    // Switch back to dark for dark screenshot on Map
    await themeBtn.click(); // system or dark
    await themeBtn.click();

    // 3. Interactive Campus Map (/map)
    await page.getByRole("link", { name: "Campus Map" }).click();
    await page.waitForURL(/\/map/);
    await page.getByRole("heading", { name: /Interactive Campus Map/i }).waitFor({ timeout: 10000 });
    await page.getByText("15 geographically mapped building(s)").or(page.getByText("4 geographically mapped building(s)")).waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: /APEX/i }).click();
    await page.getByText("Apex Block").first().waitFor({ timeout: 5000 });
    await page.screenshot({ path: path.join(screenshotDir, "p9-msrit-map.png") });
    console.log("PASS: Interactive Leaflet Campus Map & building directory verified");

    // 4. Campus Switcher test (switch to Northbridge and back to MSRIT)
    await page.selectOption("#campus-switcher", northbridge.id);
    await page.getByText(/6 directory-only building\(s\)/i).waitFor({ timeout: 15000 });
    await page.selectOption("#campus-switcher", msrit.id);
    await page.getByText("Apex Block").first().waitFor({ timeout: 15000 });
    console.log("PASS: Multi-campus switcher verified (MSRIT <-> Northbridge)");

    // 5. MSRIT Issue Submission with unregistered room code (3-step wizard)
    await page.getByRole("link", { name: "Report Issue", exact: true }).click();
    await page.waitForURL(/\/issues\/new/);
    await page.fill("#issue-floor", "9th Floor");
    await page.fill("#issue-unregistered-room", "AB999T");
    await page.getByRole("button", { name: /Next: Problem/i }).click();
    await page.fill("#issue-title", "P9 Test Projector Check in AB999T");
    await page.locator("#issue-category").selectOption({ index: 1 });
    await page.fill(
      "#issue-desc",
      "Phase 9 automated test for unregistered room verification workflow."
    );
    await page.getByRole("button", { name: /Next: Review/i }).click();
    await Promise.all([
      page.waitForURL(/\/issues\/[0-9a-f-]+\?created=1/, { timeout: 25000 }),
      page.getByRole("button", { name: "Submit Maintenance Report" }).click(),
    ]);
    createdIssueId = new URL(page.url()).pathname.split("/").pop();
    console.log("PASS: MSRIT issue with unregistered room submitted:", createdIssueId);

    // 6. Visit all remaining authenticated routes
    for (const r of [
      "/dashboard",
      "/issues",
      "/work-orders",
      "/intelligence",
      "/analytics",
      "/notifications",
      "/admin/issues",
      "/admin/locations",
      "/admin/staff",
      "/admin/announcements",
    ]) {
      await page.goto(`${baseUrl}${r}`, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => undefined);
    }

    console.log("PHASE9_CONSOLE_ERRORS:", consoleErrors.length);
    for (const e of consoleErrors) console.log("  CE:", e);
    console.log("PHASE9_PAGE_ERRORS:", pageErrors.length);
    for (const e of pageErrors) console.log("  PE:", e);
    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    if (createdIssueId) {
      try {
        await admin.from("issues").delete().eq("id", createdIssueId);
      } catch {}
    }
    if (userId) {
      try {
        await admin.auth.admin.deleteUser(userId);
      } catch {}
    }
  }
}

main().catch((err) => {
  console.error("PHASE9_E2E_FAILED:", err);
  process.exit(1);
});
