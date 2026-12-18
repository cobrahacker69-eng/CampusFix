import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const datasetSchema = z.object({
  campus: z.object({
    name: z.string().min(5),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    timezone: z.string(),
    latitude: z.number().min(12.9).max(13.2),
    longitude: z.number().min(77.4).max(77.7),
    is_prototype: z.literal(true),
    prototype_notice: z.string().min(20),
    emergency_phone: z.string().min(5),
    boundary_geojson: z.object({
      type: z.literal("Polygon"),
      coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
    }),
  }),
  departments: z.array(
    z.object({
      code: z.string().min(2),
      name: z.string().min(2),
      kind: z.enum(["ACADEMIC", "MAINTENANCE", "IT", "HOSTEL"]),
    })
  ),
  buildings: z.array(
    z.object({
      code: z.string().min(2),
      name: z.string().min(2),
      building_type: z.enum(["ACADEMIC", "LABORATORY", "HOSTEL", "ADMIN", "UTILITY", "COMMON"]),
      floor_count: z.number().int().min(1),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
      osm_way_id: z.number().nullable(),
      map_x: z.number().min(0).max(100),
      map_y: z.number().min(0).max(100),
      source_url: z.string().url(),
      verification_status: z.enum([
        "VERIFIED_OFFICIAL",
        "HISTORICAL_PUBLISHED",
        "PUBLIC_MAP_DATA",
        "ADMIN_VERIFIED",
        "PENDING_VERIFICATION",
      ]),
      notes: z.string().optional(),
    })
  ),
  locations: z.array(
    z.object({
      building_code: z.string().min(2),
      room_code: z.string().min(2),
      name: z.string().min(2),
      location_type: z.string().min(2),
      floor_label: z.string().min(1),
      capacity: z.number().int().positive().nullable(),
      is_private_residential: z.boolean(),
      criticality: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
      source_url: z.string().url(),
      source_date: z.string(),
      verification_status: z.enum([
        "VERIFIED_OFFICIAL",
        "HISTORICAL_PUBLISHED",
        "PUBLIC_MAP_DATA",
        "ADMIN_VERIFIED",
        "PENDING_VERIFICATION",
      ]),
      notes: z.string().optional(),
    })
  ),
  allocations: z.array(
    z.object({
      room_code: z.string().min(2),
      department_code: z.string().min(2),
      academic_term: z.string().min(3),
      section_label: z.string().min(2),
      source_url: z.string().url(),
      notes: z.string().optional(),
    })
  ),
  categories: z.array(
    z.object({
      slug: z.string().min(2),
      name: z.string().min(2),
      subcategory: z.string().min(2),
      default_sla_hours: z.number().int().positive(),
      base_safety_risk: z.number().int().min(1).max(5),
      is_safety_sensitive: z.boolean(),
      safety_guidance: z.string().nullable(),
    })
  ),
});

const raw = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "data/msrit-campus-dataset.json"), "utf8")
);
const parsed = datasetSchema.parse(raw);

// Cross-reference integrity checks
const buildingCodes = new Set(parsed.buildings.map((b) => b.code));
if (buildingCodes.size !== parsed.buildings.length) {
  throw new Error("Duplicate building codes detected in dataset.");
}
const roomCodes = new Set(parsed.locations.map((l) => l.room_code));
if (roomCodes.size !== parsed.locations.length) {
  throw new Error("Duplicate room codes detected in dataset.");
}
for (const loc of parsed.locations) {
  if (!buildingCodes.has(loc.building_code)) {
    throw new Error(`Location ${loc.room_code} references unknown building ${loc.building_code}`);
  }
}
const deptCodes = new Set(parsed.departments.map((d) => d.code));
for (const alloc of parsed.allocations) {
  if (!roomCodes.has(alloc.room_code)) {
    throw new Error(`Allocation references unknown room ${alloc.room_code}`);
  }
  if (!deptCodes.has(alloc.department_code)) {
    throw new Error(`Allocation references unknown department ${alloc.department_code}`);
  }
}

const mappedBuildings = parsed.buildings.filter((b) => b.latitude !== null && b.longitude !== null);
const verifiedCapacities = parsed.locations.filter((l) => l.capacity !== null);

console.log("MSRIT_DATASET_VALID: true");
console.log("  Buildings:", parsed.buildings.length, `(Geographically mapped: ${mappedBuildings.length})`);
console.log("  Rooms/Facilities:", parsed.locations.length, `(Verified capacities: ${verifiedCapacities.length})`);
console.log("  Departments:", parsed.departments.length);
console.log("  Allocations:", parsed.allocations.length);
console.log("  Categories:", parsed.categories.length);
