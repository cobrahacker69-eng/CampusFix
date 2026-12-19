# Phase 17.9 — Advanced MSRIT Campus Geo-Spatial Intelligence Report

**Institution:** Ramaiah Institute of Technology (MSRIT Prototype), Bengaluru  
**Date:** 2026-12-19

---

## 1. Geographic Coverage & Verified OSM Footprints

- **Campus Boundary:** OpenStreetMap `way/166365464` (28 polygon nodes).
- **Verified Building Footprints Imported (`scripts/import-msrit-footprints.mjs`, `footprint_geojson` + `footprint_source` + `footprint_verified_at`):**
  1. `ARC` — Architecture Block (`way/191349518`, 13 ring points)
  2. `MPB` — Multi Purpose Block (`way/191349265`, 5 ring points)
  3. `RES-BH` — MSRIT Boys Hostel (`way/69042638`, 9 ring points)
  4. `QUAD` — Central Quadrangle & Grounds (`way/1418611896`, 5 ring points)
- **Directory-Only Pending Coordinate Verification (11 of 15):** `APEX`, `BHAS`, `CAN`, `DES`, `ESB`, `HER`, `LHC`, `LIB`, `SPT`, `WKS`, `AUD` — retained without fabricated coordinates.

---

## 2. Architecture & Visual Improvements

- **Map Provider & Compliance:** Uses authorized OpenStreetMap Standard tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with proper OSM attribution, CSS `.campusfix-dark-tiles` dark-theme rendering, and a single persistent `L.tileLayer` (toggling light/dark themes via CSS with 0 tile re-downloads).
- **GIS Workspace Features:**
  - Interactive GeoJSON building polygons (`L.polygon`) clickable to select buildings, highlighted on selection, with neutral teal/slate styling for 0-issue buildings.
  - Collapsible Campus Building Explorer (`Hide Explorer` / `Explorer (15)`), fullscreen mode, fit-to-campus, reset view, room/building search (`AB807B`), and facility filters.
  - All 5 information layers verified (*Campus Directory*, *Maintenance Activity*, *Facilities*, *Equipment*, *Maintenance Hotspots*).
  - Integrated Building Detail Panel with direct actions: *Report Issue Here*, *View Building Issues*, *Analytics*, *Edit Metadata & QR* (admin), and per-room *QR* (`/report/qr/<token>`) + *Report* shortcuts.
  - Fictional Northbridge campus renders a clearly labeled **Non-Geographic Campus Schematic & Directory**.
  - Automatic `tileerror` directory fallback banner if tiles are unreachable.

---

## 3. Verification & Measured Performance

- **Visual Inspection:** Verified Dark & Light mode rendering (`11` loaded OSM tiles, `0` CARTO watermarks, `9` interactive Leaflet SVG layers: campus boundary + 4 GeoJSON building polygons + 4 markers).
- **Measured Production Timings (`verify-phase17-8-9.mjs`):**
  - Login → Dashboard: `3176ms`
  - MSRIT GIS Map load: `5263ms`
  - Warm `/analytics` navigation: `1916ms`
  - Warm `/intelligence` navigation: `2898ms`
