#!/usr/bin/env node
/**
 * Idempotent MSRIT Prototype Campus Import Script
 * Usage:
 *   node scripts/import-msrit-campus.mjs --dry-run
 *   node scripts/import-msrit-campus.mjs --apply
 */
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

const isApply = process.argv.includes("--apply");
const dataset = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "data/msrit-campus-dataset.json"), "utf8")
);

if (!isApply) {
  console.log("DRY RUN — MSRIT Prototype Campus Import Preview:");
  console.log("  Campus:", dataset.campus.name, `(${dataset.campus.slug})`);
  console.log("  Departments to upsert:", dataset.departments.length);
  console.log("  Buildings to upsert:", dataset.buildings.length);
  console.log("  Locations/Facilities to upsert:", dataset.locations.length);
  console.log("  Allocations to upsert:", dataset.allocations.length);
  console.log("  Categories to upsert:", dataset.categories.length);
  console.log("Re-run with --apply after migration 0007 is applied to commit.");
  process.exit(0);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secretKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  // 1. Upsert Campus
  const { data: campus, error: cErr } = await admin
    .from("campuses")
    .upsert(
      {
        name: dataset.campus.name,
        slug: dataset.campus.slug,
        timezone: dataset.campus.timezone,
        latitude: dataset.campus.latitude,
        longitude: dataset.campus.longitude,
        boundary_geojson: dataset.campus.boundary_geojson,
        is_prototype: dataset.campus.is_prototype,
        prototype_notice: dataset.campus.prototype_notice,
        emergency_phone: dataset.campus.emergency_phone,
        is_active: true,
      },
      { onConflict: "slug" }
    )
    .select("*")
    .single();
  if (cErr || !campus) throw new Error(`Campus upsert: ${cErr?.message}`);

  // 2. Maintenance rules
  await admin
    .from("maintenance_rules")
    .upsert({ campus_id: campus.id }, { onConflict: "campus_id" });

  // 3. Departments
  const deptMap = new Map();
  for (const d of dataset.departments) {
    const { data: dept, error: dErr } = await admin
      .from("departments")
      .upsert({ campus_id: campus.id, ...d }, { onConflict: "campus_id,code" })
      .select("id, code")
      .single();
    if (dErr) throw new Error(`Dept ${d.code}: ${dErr.message}`);
    deptMap.set(dept.code, dept.id);
  }

  // 4. Categories
  for (const cat of dataset.categories) {
    const { error: catErr } = await admin
      .from("issue_categories")
      .upsert(
        { campus_id: campus.id, ...cat, is_active: true },
        { onConflict: "campus_id,slug,subcategory" }
      );
    if (catErr) throw new Error(`Category ${cat.slug}: ${catErr.message}`);
  }

  // 5. Buildings
  const bldMap = new Map();
  for (const b of dataset.buildings) {
    const { data: bld, error: bErr } = await admin
      .from("buildings")
      .upsert(
        {
          campus_id: campus.id,
          code: b.code,
          name: b.name,
          building_type: b.building_type,
          floor_count: b.floor_count,
          latitude: b.latitude,
          longitude: b.longitude,
          osm_way_id: b.osm_way_id,
          map_x: b.map_x,
          map_y: b.map_y,
          source_url: b.source_url,
          verification_status: b.verification_status,
          verified_at: new Date().toISOString(),
          notes: b.notes ?? null,
          is_active: true,
        },
        { onConflict: "campus_id,code" }
      )
      .select("id, code")
      .single();
    if (bErr) throw new Error(`Building ${b.code}: ${bErr.message}`);
    bldMap.set(bld.code, bld.id);
  }

  // 6. Locations / Rooms
  const locMap = new Map();
  for (const loc of dataset.locations) {
    const buildingId = bldMap.get(loc.building_code);
    if (!buildingId) throw new Error(`Missing building ${loc.building_code}`);
    const { data: row, error: lErr } = await admin
      .from("locations")
      .upsert(
        {
          campus_id: campus.id,
          building_id: buildingId,
          floor_label: loc.floor_label,
          room_code: loc.room_code,
          name: loc.name,
          location_type: loc.location_type,
          capacity: loc.capacity,
          is_private_residential: loc.is_private_residential,
          criticality: loc.criticality,
          source_url: loc.source_url,
          source_date: loc.source_date,
          verification_status: loc.verification_status,
          verified_at: new Date().toISOString(),
          notes: loc.notes ?? null,
          is_active: true,
        },
        { onConflict: "building_id,room_code" }
      )
      .select("id, room_code")
      .single();
    if (lErr) throw new Error(`Location ${loc.room_code}: ${lErr.message}`);
    locMap.set(row.room_code, row.id);
  }

  // 7. Room Allocations
  for (const alloc of dataset.allocations) {
    const locationId = locMap.get(alloc.room_code);
    const departmentId = deptMap.get(alloc.department_code) ?? null;
    if (!locationId) continue;
    const { error: aErr } = await admin.from("room_allocations").upsert(
      {
        campus_id: campus.id,
        location_id: locationId,
        department_id: departmentId,
        academic_term: alloc.academic_term,
        section_label: alloc.section_label,
        source_url: alloc.source_url,
        notes: alloc.notes ?? null,
      },
      { onConflict: "location_id,academic_term,section_label" }
    );
    if (aErr) throw new Error(`Allocation ${alloc.room_code}: ${aErr.message}`);
  }

  console.log("MSRIT_IMPORT_COMPLETE:", {
    campusId: campus.id,
    buildings: bldMap.size,
    locations: locMap.size,
    departments: deptMap.size,
    allocations: dataset.allocations.length,
    categories: dataset.categories.length,
  });
}

main().catch((err) => {
  console.error("MSRIT_IMPORT_ERROR:", err.message);
  process.exit(1);
});
