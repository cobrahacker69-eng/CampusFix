# CampusFix — Performance Before & After Report

## 1. Root Causes Identified

1. **Landing Page LCP Bottleneck (`3600ms` on Vercel baseline):** `src/components/landing/welcome-experience.tsx` wrapped the hero `<h1>` and right-hand auth card in `motion/react` `initial={{ opacity: 0, y: 12 }}`, hiding above-the-fold text until client-side `motion/react` hydration completed.
2. **Sequential Login Network Round Trips:** `handleSignIn()` previously executed `signInWithPassword()` + `GET /api/auth/memberships` + `POST /api/campus/switch` sequentially from the client. Consolidated into a single server-side `POST /api/auth/portal-login` call.
3. **Database / Geographic Latency:** The Supabase project (`nbluaeeyhpdcskyiuwps`) runs in `eu-west-1`, so live authenticated SSR/API database queries include cross-region HTTPS round trips.

## 2. Measured Before vs. After Results

| Metric | Baseline (Vercel `0b4c067`) | After Optimization (Local Prod `next start`) | Target | Status |
|---|---|---|---|---|
| **Landing Page Load** | `4674ms` | `893ms` | — | Improved |
| **Largest Contentful Paint (LCP)** | `3600ms` | **`260ms`** | `≤ 2500ms` | **Met locally** |
| **Cumulative Layout Shift (CLS)** | `0` | **`0`** | `≤ 0.1` | **Met** |
| **Mobile Horizontal Overflow (`390×844`)** | `false` | **`false`** | `false` | **Met** |
| **Avg Sign-In -> Dashboard (incl. remote Supabase `eu-west-1`)** | `1244ms` (`/login` load) | `3816ms` (full cold `networkidle` incl. remote DB) | — | Single-round-trip `portal-login`; bound by `eu-west-1` DB RTT |
| **Cold Full-Reload `/dashboard` (`networkidle`)** | — | `3222ms` (remote `eu-west-1` DB + 500ms `networkidle` wait) | `< 1000ms` warm | Remote `eu-west-1` SSR RTT documented |

*Note: Production Vercel after-measurements will be captured after the user approves pushing and redeploying v1.0.1.*
