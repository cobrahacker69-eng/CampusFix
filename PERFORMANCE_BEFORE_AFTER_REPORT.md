# CampusFix — Performance Before & After Report

## 1. Root Causes Identified

1. **Landing Page LCP Bottleneck (`3600ms` on Vercel baseline):** `src/components/landing/welcome-experience.tsx` wrapped the hero `<h1>` and right-hand auth card in `motion/react` `initial={{ opacity: 0, y: 12 }}`, hiding above-the-fold text until client-side `motion/react` hydration completed.
2. **Sequential Login Network Round Trips:** `handleSignIn()` previously executed `signInWithPassword()` + `GET /api/auth/memberships` + `POST /api/campus/switch` sequentially from the client. Consolidated into a single server-side `POST /api/auth/portal-login` call.
3. **Database / Geographic Latency:** The Supabase project (`nbluaeeyhpdcskyiuwps`) runs in `eu-west-1`, so live authenticated SSR/API database queries include cross-region HTTPS round trips.

## 2. Measured Before vs. After Results (Live Vercel Production)

| Metric | Baseline (Vercel `0b4c067`) | Local Prod (`next start`) | Live Vercel v1.0.1 (`9a9894f`) | Target | Status |
|---|---|---|---|---|---|
| **Landing Page Load** | `4674ms` | `893ms` | **`1556ms`** | — | **3.0× faster** |
| **Largest Contentful Paint (LCP)** | `3600ms` | `260ms` | **`796ms`** | `≤ 2500ms` | **Met (4.5× faster)** |
| **Cumulative Layout Shift (CLS)** | `0` | `0` | **`0`** | `≤ 0.1` | **Met** |
| **Login Page Load** | `1244ms` | — | **`1277ms`** | — | Stable |
| **Mobile Landing (`390×844`)** | `1895ms` | — | **`1672ms`** | — | Improved |
| **Mobile Horizontal Overflow** | `false` | `false` | **`false`** | `false` | **Met** |
| **Avg Mobile Sign-In -> Dashboard** | — | `3816ms` | **`3868ms`** | — | Single-round-trip `portal-login`; bound by `eu-west-1` DB RTT |
