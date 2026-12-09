---
name: full-stack-qa-auditor
description: Test every feature end-to-end, crawl UI flows, execute API and unit checks, find and fix bugs, and deliver a structured quality review with category ratings. Use whenever the user asks to test every single feature, use the app to find bugs, fix all bugs, audit a full-stack app, or review and rate software quality.
---

# Full-Stack QA Auditor

Run a structured, evidence-backed end-to-end quality audit across `backend/` (.NET 8 + SQLite) and `mobile/` (Expo JS/JSX), fix every uncovered defect, re-verify until clean, and produce a scored engineering and UX review.

## Core Workflow

### Phase 1: Map the Attack Surface & Feature Inventory
1. Inspect backend controllers/routes, database schemas, frontend screens/tabs, modals, and state/storage layers.
2. Run static health checks first (`dotnet build`, dead import scans, zero `.ts`/`.tsx` files in `mobile/`, and local vs. UTC date handling checks).

### Phase 2: Exercise Every Feature End-to-End
1. **Auth & Session Lifecycle:** Registration (duplicate rejection), login (invalid credentials), `401` token refresh handling, password reset flow, and logout cleanup.
2. **Onboarding & Profile Persistence:** Complete multi-step setup, reload the app/page, and verify every saved field hydrates accurately from SQLite.
3. **Core Feature CRUD Loops:** Create, Read/Search, Update, and Delete records across Workouts, Splits, Progressive Overload, Nutrition Logs, Custom Recipes, Automatic Steps, and AI Chat, verifying HTTP responses, reload persistence, and live total recalculations.
4. **UI Geometry & Visual Integrity:** Check for overlapping elements, clipped text, misaligned grids, console errors, uncaught page exceptions, and broken routes.

### Phase 3: Root-Cause Fix & Regression Verification
1. Patch root causes across backend and frontend layers.
2. Re-run `dotnet test` and headless Playwright UI crawls until 0 failing tests, 0 uncaught page errors, and 0 unexpected 4xx/5xx responses remain.

### Phase 4: Structured Review & Quality Rating
Deliver a final report with:
1. **1-10 Category Scorecard** (Feature Completeness, Persistence & Auth, UI Structure & Alignment, Performance & Resilience, Overall Score).
2. **Bugs Found & Fixed** table (issue, root cause, files patched, verification status).
3. **Top 2-3 Next-Step Recommendations.**
