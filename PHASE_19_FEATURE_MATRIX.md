# CampusFix — Phase 19 Feature & Workspace Matrix

| Module / Capability | Student | Faculty | Technician | Administrator |
|---|---|---|---|---|
| **Dedicated Workspace Sidebar** | Dashboard, Report Issue, My Reports, Campus Map, Notifications, Campus Notices, Campus Intelligence, Settings & Profile | Dashboard, Report Issue, My Reports, Classroom & Lab Facilities, Campus Map, Notifications, Campus Notices, Campus Intelligence, Settings & Profile | Dashboard, My Work Orders, Active Repairs, Completed Work, Campus Map, Notifications, Campus Notices, Availability & Profile | Executive Dashboard, All Complaints, Triage & Dispatch, Work Orders, Repair Verification, Archived Complaints, Campus Map, Campus Intelligence, Analytics & Reports, Buildings/Rooms/Assets/QR, Staff & Access Requests, Announcements, Notifications, Settings & Profile |
| **Report Issue CTA / Sidebar** | Yes | Yes | Removed | Yes |
| **Work Order Execution & Evidence** | No (`403`) | No (`403`) | Assigned only (`403`/`404` on others) | Full campus visibility |
| **Lifecycle Review / Assign / Reject / Duplicate** | No (`403`) | No (`403`) | No (`403`) | Yes (sole authority) |
| **Repair Verification (`CLOSED` / `REOPENED`)** | No (`403`) | No (`403`) | No (`403`) | Yes (sole authority) |
| **Complaint Archival & Restoration** | No (`403`) | No (`403`) | No (`403`) | Yes (`/api/issues/[id]/archive` + `/issues?archived=true`) |
| **MSRIT Interactive Map & 5 Layers** | Yes (privacy-safe) | Yes (facilities layer) | Yes | Yes (+ coordinate verification) |
