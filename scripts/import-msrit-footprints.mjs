import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const { createClient } = require("@supabase/supabase-js");

for (const line of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith("#") || !t.includes("=")) continue;
  const i = t.indexOf("=");
  process.env[t.slice(0, i).trim()] ||= t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
}

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const TARGET_WAYS = [
  { code: "ARC", wayId: 191349518, expectedName: "Architecture" },
  { code: "MPB", wayId: 191349265, expectedName: "Multi Purpose" },
  { code: "RES-BH", wayId: 69042638, expectedName: "Hostel" },
  { code: "QUAD", wayId: 1418611896, expectedName: "Quad" },
];

const { data: msrit, error: campErr } = await sb
  .from("campuses")
  .select("id")
  .eq("slug", "msrit-bengaluru")
  .single();
if (campErr || !msrit) throw campErr || new Error("MSRIT campus not found");

const verifiedAt = new Date().toISOString();

for (const target of TARGET_WAYS) {
  const url = `https://api.openstreetmap.org/api/0.6/way/${target.wayId}/full.json`;
  const res = await fetch(url, {
    headers: { "User-Agent": "CampusFix-MSRIT-Research/1.0" },
  });
  if (!res.ok) throw new Error(`OSM fetch failed for way/${target.wayId}: ${res.status}`);
  const data = await res.json();
  const elements = data.elements || [];
  const way = elements.find((e) => e.type === "way" && e.id === target.wayId);
  if (!way || !Array.isArray(way.nodes) || way.nodes.length < 4) {
    throw new Error(`Invalid polygon nodes for way/${target.wayId}`);
  }

  const nodeMap = new Map(
    elements.filter((e) => e.type === "node").map((n) => [n.id, [n.lon, n.lat]])
  );
  const coords = way.nodes.map((nid) => nodeMap.get(nid)).filter(Boolean);
  if (coords.length < 4) throw new Error(`Incomplete coordinates for way/${target.wayId}`);

  // Ensure closed polygon ring
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    coords.push(first);
  }

  const geojson = { type: "Polygon", coordinates: [coords] };
  const sourceUrl = `https://www.openstreetmap.org/way/${target.wayId}`;

  const { error: upErr } = await sb
    .from("buildings")
    .update({
      footprint_geojson: geojson,
      footprint_source: sourceUrl,
      footprint_verified_at: verifiedAt,
      verification_status: "PUBLIC_MAP_DATA",
      source_url: sourceUrl,
    })
    .eq("campus_id", msrit.id)
    .eq("code", target.code);

  if (upErr) throw upErr;
  console.log(
    `IMPORTED ${target.code}: way/${target.wayId} (${coords.length} ring pts) tags=${JSON.stringify(way.tags || {})}`
  );
}
