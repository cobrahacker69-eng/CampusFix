# MSRIT Campus Research & Provenance Report

**Institution:** Ramaiah Institute of Technology (RIT / MSRIT)  
**Location:** M.S.R. Nagar, Bengaluru, Karnataka 560054, India  
**Official Website:** https://msrit.edu/  
**Campus Center (OpenStreetMap `way/166365464`):** Latitude `13.030912`, Longitude `77.565058` (Reference center: `13.03092, 77.56523`)

---

## 1. Scope & Methodology

CampusFix is an **independent campus maintenance prototype** tailored to MSRIT using strictly public institutional publications and OpenStreetMap geographic data.

- **No fabrication:** Unknown capacities, floors, or coordinates are stored as `null` ("Not verified") rather than invented.
- **No private scraping:** Zero private student portals, attendance systems, or individual hostel room numbers were accessed.
- **Historical vs. current distinction:** The December 2019 NAAC Self Study Report (p. 62) recorded 125 classrooms, 103 laboratories, and ~85,042 sq. m built-up area. These figures are preserved strictly as **historical published context** and are never presented as a live physical survey.

---

## 2. Verified Buildings Inventory

| Code | Building Name | Type | Coordinates (Lat, Lon) | Provenance & Verification Status |
| :--- | :--- | :--- | :--- | :--- |
| `ARC` | Architecture Block | `ACADEMIC` | `13.031272, 77.565998` | **Public map data** (OSM `way/191349518`) + Historical NAAC SSR 2019 |
| `MPB` | Multi Purpose Block | `COMMON` | `13.031563, 77.565439` | **Public map data** (OSM `way/191349265`) |
| `RES-BH` | MSRIT Boys Hostel (Engineering) | `HOSTEL` | `13.032323, 77.564571` | **Public map data** (OSM `way/69042638`) + `msrit.edu/campus-life/hostel` |
| `QUAD` | Central Quadrangle | `COMMON` | `13.031060, 77.565400` | **Public map data** (OSM `way/1418611896`) |
| `APEX` | Apex Block | `ACADEMIC` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/other-facilities`, 2026 timetables) |
| `ESB` | Engineering Sciences Block (ESB) | `ACADEMIC` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/other-facilities`, 2026 timetables) |
| `DES` | DES Block | `ACADEMIC` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/other-facilities`) |
| `LHC` | Lecture Hall Complex (LHC) | `ACADEMIC` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/other-facilities`) |
| `RND` | Research and Development Block | `LABORATORY` | Pending verification (`null`) | **Historical published information** (NAAC SSR Dec 2019, p. 62) |
| `WKSP` | Workshop | `LABORATORY` | Pending verification (`null`) | **Historical published information** (NAAC SSR Dec 2019, p. 62) |
| `HER` | Heritage Block | `ADMIN` | Pending verification (`null`) | **Historical published information** (NAAC SSR Dec 2019, p. 62) |
| `SPT` | Sports and Fitness | `COMMON` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/facilities` & NAAC SSR 2019) |
| `BHAS` | Bhaskara | `ACADEMIC` | Pending verification (`null`) | **Historical published information** (NAAC SSR Dec 2019, p. 62) |
| `LIB` | Central Library | `COMMON` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/facilities`) |
| `CAN` | Campus Canteen & Dining | `COMMON` | Pending verification (`null`) | **Verified from official publication** (`msrit.edu/campus-life/hostel` & `facilities`) |

---

## 3. Verified Rooms, Auditoriums, Seminar Halls & Board Rooms

| Code | Name | Building | Type | Floor | Capacity | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `APEX-AUD` | Apex Block Auditorium | `APEX` | `AUDITORIUM` | Unknown (`Pending verification`) | `1000` | Verified from official publication |
| `APEX-BR` | Apex Board Room | `APEX` | `FACULTY_FACILITY` | Unknown | `60` | Verified from official publication |
| `AB908B` | Classroom AB908B | `APEX` | `CLASSROOM` | Unknown | Unknown (`null`) | Verified from official publication (2026 timetable) |
| `AB901B` | Classroom AB901B | `APEX` | `CLASSROOM` | Unknown | Unknown (`null`) | Verified from official publication (2026 timetable) |
| `AB807B` | Classroom AB807B | `APEX` | `CLASSROOM` | Unknown | Unknown (`null`) | Verified from official publication (2026 timetable) |
| `ESB-SH1` | ESB Seminar Hall 1 | `ESB` | `SEMINAR_HALL` | Unknown | `315` | Verified from official publication |
| `ESB-SH2` | ESB Seminar Hall 2 | `ESB` | `SEMINAR_HALL` | Unknown | `140` | Verified from official publication |
| `ESB-BR` | ESB Board Room | `ESB` | `FACULTY_FACILITY` | Unknown | `60` | Verified from official publication |
| `ESB-329` | Classroom ESB-329 | `ESB` | `CLASSROOM` | 3rd Floor (inferred from code; marked unverified) | Unknown (`null`) | Verified from official publication (2026 timetable) |
| `DES-HTSH` | DES Hi-Tech Seminar Hall | `DES` | `SEMINAR_HALL` | Unknown | `200` | Verified from official publication |
| `DES-BR1` | DES Board Room 1 | `DES` | `FACULTY_FACILITY` | Unknown | `50` | Verified from official publication |
| `DES-BR2` | DES Board Room 2 | `DES` | `FACULTY_FACILITY` | Unknown | `45` | Verified from official publication |
| `LHC-SH1` | LHC Seminar Hall 1 | `LHC` | `SEMINAR_HALL` | Unknown | `115` | Verified from official publication |
| `LHC-SH2` | LHC Seminar Hall 2 | `LHC` | `SEMINAR_HALL` | Unknown | `115` | Verified from official publication |
| `LIB-MAIN` | Central Library Reading & Reference Area | `LIB` | `LIBRARY` | Unknown | Unknown (`null`) | Verified from official publication |
| `SPT-GYM` | Sports & Fitness Complex | `SPT` | `SPORTS_FACILITY` | Unknown | Unknown (`null`) | Verified from official publication |
| `CAN-MAIN` | Main Campus Canteen | `CAN` | `CANTEEN` | Ground | Unknown (`null`) | Verified from official publication |
| `RES-BH-CMN` | Boys Hostel Common & Mess Area | `RES-BH` | `COMMON_AREA` | Common | Unknown (`null`) | Public map + official hostel overview (non-private) |

---

## 4. Data Coverage Summary
- **Verified Buildings Imported:** 15 (4 with verified OpenStreetMap coordinates; 11 directory-only pending coordinate verification)
- **Verified Rooms / Facilities Imported:** 18 (10 with published seating capacities; 8 with capacity `null` / "Not verified")
- **Room Allocations:** Stored in a separate `room_allocations` table (never conflated with permanent physical room identity or real-time occupancy).
