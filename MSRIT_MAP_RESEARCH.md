# MSRIT Campus Geo-Spatial Intelligence Research

**Institution:** Ramaiah Institute of Technology (MSRIT), Bengaluru, Karnataka, India  
**Research Date:** 2026-12-19  
**Purpose:** Evaluate free/zero-cost GIS architectures, verify public OpenStreetMap & MSRIT institutional data, and guide Phase 17.9 map redesign.

---

## 1. Official & Publicly Accessible Sources Audited

1. **Official MSRIT Pages (`msrit.edu`, HTTP 200 verified):**
   - `https://msrit.edu/campus-life/facilities`
   - `https://msrit.edu/campus-life/other-facilities`
   - `https://msrit.edu/campus-life/hostel`
   - `https://msrit.edu/campus-life/it-infrastructure`
   - `https://msrit.edu/departments`
   - `https://msrit.edu/contact`
2. **Published Academic & Accreditation Documents:**
   - NAAC Self Study Report (Dec 2019, p. 62) — seating capacities for 10 facilities.
   - Published 2026 Timetables (AI & DS, Industrial Engineering & Management) — 4 term-specific room allocations.
3. **OpenStreetMap Public Geographic Data (`api.openstreetmap.org/api/0.6`):**
   - Campus Boundary (`way/166365464`, 28 polygon nodes)
   - Architecture Block (`way/191349518`, 12 nodes, `13.031272, 77.565998`)
   - Multi Purpose Block (`way/191349265`, `13.031563, 77.565439`)
   - MSRIT Boys Hostel Engg (`way/69042638`, `13.032323, 77.564571`)
   - Quadrangle (`way/1418611896`, `13.031060, 77.565400`)

*(Note: Overpass public mirrors `overpass-api.de` and `overpass.kumi.systems` returned transient 502/XML errors during automated research; `api.openstreetmap.org/api/0.6/way/<id>/full.json` responded reliably for individual verified OSM ways.)*

---

## 2. Coverage Summary (15 Registered MSRIT Buildings)

- **Geographically Mapped (4 of 15):** Architecture Block (`ARC`), Multi Purpose Block (`MPB`), MSRIT Boys Hostel (`RES-BH`), Central Quadrangle (`QUAD`).
- **Directory-Only Pending Coordinate Verification (11 of 15):** Apex Block (`APEX`), Bhaskara (`BHAS`), Campus Canteen & Dining (`CAN`), DES Block (`DES`), Engineering Sciences Block (`ESB`), Heritage Block (`HER`), Lecture Hall Complex (`LHC`), Central Library (`LIB`), Sports Complex (`SPT`), Workshop & Utility Block (`WKS`), Auditorium & Seminar Complex (`AUD`).
- **Policy:** Unknown coordinates, indoor floor plans, and private residential room numbers are never fabricated.

---

## 3. Tile Provider & Library Architecture Comparison

| Option | Cost / Auth | Theme Support | Reliability & Verdict |
| :--- | :--- | :--- | :--- |
| **OpenStreetMap Standard (`tile.openstreetmap.org`)** | $0, No API Key | Light native + CSS `.campusfix-dark-tiles` filter | **Selected:** Authorized open tiles, proper OSM attribution, zero watermark risk |
| CARTO Basemaps (`basemaps.cartocdn.com`) | API key / commercial limits | Light & Dark | **Rejected:** Serves `API KEY REQUIRED` watermarks on production |
| Mapbox / Google Maps Platform | Paid / billing required | Full | **Rejected:** Violates zero-cost portfolio constraint |

### Leaflet 1.9.4 vs MapLibre GL JS
- **Leaflet 1.9.4 (Recommended & Retained):** Already integrated and lazy-loaded (`dynamic(..., { ssr: false })`), zero extra bundle weight (~42 KB gzip), supports interactive GeoJSON building polygons, custom SVG category icons, zoom-dependent labels, fullscreen, and clean `tileerror` directory fallback without requiring WebGL or vector-tile server hosting.
- **MapLibre GL JS:** Requires external vector tile sources (most free hosted vector endpoints require API keys/quotas) and adds WebGL/shader overhead on low-end mobile devices without improving accuracy for 4–15 campus buildings.

---

## 4. Recommended Phase 17.9 Architecture
1. Add optional `buildings.footprint_geojson` (additive column) to render verified OSM building footprints as interactive polygons alongside distinct category markers.
2. Full-height split-pane GIS layout: large interactive map + collapsible building/room explorer + slide-over/inline building detail inspector + mobile bottom drawer.
3. Preserve all 5 information layers (*Campus Directory*, *Maintenance Activity*, *Facilities*, *Equipment*, *Maintenance Hotspots*) with neutral styling for 0-issue buildings, room/allocation/asset drill-down, QR production URL (`https://campus-fix-pied.vercel.app`), and admin coordinate/footprint verification.
