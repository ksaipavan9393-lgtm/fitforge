# FitForge Security Audit, QA & Cloud-Readiness Report

**Date:** 2026-12-16
**Scope:** `backend/FitForge.API`, `backend/FitForge.Application`, `backend/FitForge.Infrastructure`, `backend/FitForge.Tests`, `mobile/src`, and Git repository hygiene (`main`).
**Methodologies Applied:**
- Cloudflare `security-audit-skill` (`unit-review/instructions.md`, `unit-review/cross-unit.md`, `WEB-PROTOCOL-AND-AUTH.md` — cloned externally to `C:\Users\ksaip\Downloads\security-audit-skill`)
- `gitleaks` v8.30.1 history and directory secret scanning
- Automated xUnit offensive regression suite (`FitForge.Tests.SecurityPentestTests` + `FitForge.Tests.ApiIntegrationTests`)
- `autocannon` throughput & `/api/auth/login` rate-limit burst verification
- Google Lighthouse CLI audit & 18-screen end-to-end Playwright QA crawl on Expo Web (`localhost:8081` -> `127.0.0.1:5145`)

---

## 1. Secret Hygiene & Repository Tracking (`gitleaks` + `.gitignore`)

| Check | Command / Scope | Observed Result |
|---|---|---|
| Git commit history scan | `gitleaks git -v --redact` (13 commits, ~2 MB) | **PASS (`0` leaks found, exit code `0`)** |
| Workspace directory scan | `gitleaks dir -v --redact .` (147.99 MB) | **1 untracked local warning**: `backend/FitForge.API/.env` (`NVIDIA_API_KEY`). File is untracked (`git ls-files` clean) and excluded by `.gitignore` (`.env*`). |
| Sensitive artifact check | `git ls-files` | Zero `.env`, `*.db`, `*.apk`, or `release.keystore` files tracked. Only standard debug RN `mobile/android/app/debug.keystore` is tracked. |
| `.gitignore` hardening | `.gitignore` | Fixed `/ yarn.lock` and `/p package-lock.json` typos; added `*.apk`, `*.aab`, `*.release.keystore`, `mobile/android/app/build/`, `mobile/android/build/`, `mobile/android/.gradle/`, `mobile/android/app/src/main/assets/`, and `.kotlin/`. |

---

## 2. Security Findings & Applied Remediations (`security-audit-skill` Cross-Unit Review)

| Severity | Finding | Root Cause | Fix Implemented | Regression Test |
|---|---|---|---|---|
| **High** | Cross-Tenant BOLA / IDOR on Custom Foods | `NutritionService.LogFoodAsync`, `NutritionService.CreateRecipeAsync`, and `FoodService.GetFoodByName` queried `FoodItems` without checking `CreatedByUserId == null \|\| CreatedByUserId == userId`. | Scoped all three queries to global items (`CreatedByUserId == null`) or caller-owned items (`CreatedByUserId == userId`); wired `TryGetUserId()` in `NutritionController.GetFoodByName`. | `SecurityPentestTests.Bola_CrossTenantAccessAndMutation_BlockedAcrossAllResources` |
| **High** | Stale Access JWT Valid After Logout / Password Reset | `OnTokenValidated` in `Program.cs` verified `Users.Any(u => u.Id == userId)`, allowing an existing 1-hour access JWT to remain accepted after `POST /api/auth/logout` or `POST /api/auth/reset-password` revoked refresh tokens. | Updated `OnTokenValidated` to require an active, unrevoked, non-expired `RefreshTokens` session (`!r.IsRevoked && r.Expires > DateTime.UtcNow`). | `SecurityPentestTests.JwtValidation_InputValidation_And_QuotaAbuseControls_Work` |
| **High** | OTP Brute-Force Lockout DoS & `423` Email Enumeration | `AuthController.VerifyResetCode` and `ResetPassword` incremented shared `FailedLoginAttempts` and returned `423 Locked` after 5 wrong OTPs on existing accounts (`400` on missing emails). | Extracted `TryValidateResetCodeForUser` using a per-`(email, tokenHash)` attempt counter (`MaxOtpAttempts = 5`) that invalidates `PasswordResetToken` on the 5th bad attempt while returning uniform `400` without locking user login. | `SecurityPentestTests.Auth_OtpBruteForceInvalidatesCodeWithoutLoginDosOrEnumeration` |
| **High** | Proxy Header Trust & Missing Forwarded Headers for Koyeb | Missing `UseForwardedHeaders()` breaks HTTPS redirection and collapses IP rate-limiting buckets behind Koyeb; trusting `X-Forwarded-For` from arbitrary peers in Development would allow rate-limit spoofing. | Configured `ForwardedHeadersOptions` (`ForwardLimit = 1`, `XForwardedFor \| XForwardedProto`, clearing `KnownNetworks`/`KnownProxies` only when `!IsDevelopment()`), Kestrel `MaxRequestBodySize = 12 MB`, and strict `10 req/min` `"otp"` rate limiting. | `SecurityPentestTests.ProductionMode_And_RateLimiter_HardenSwaggerTokensAndBursts` |
| **High** | Stuck Authenticated State & Query Race on `401` Expiry | `api.js` removed stored tokens on refresh failure without resetting navigation or cancelling React Query fetches. | Added `setUnauthorizedHandler` in `mobile/src/config/api.js` and `mobile/AppRoot.js` to cancel in-flight queries, clear React Query & Zustand session state, reset navigation to `Login`, and purge tokens, plus stopped React Query retrying `401` responses. | Playwright QA Screen 18 |
| **Medium** | Plaintext Native JWT Mirroring in `AsyncStorage` | `setStoredToken` in `mobile/src/utils/storage.js` mirrored `accessToken` into unencrypted `AsyncStorage` (`fitforge_auth_token`) on native platforms alongside `SecureStore`. | Stored tokens strictly in `SecureStore` on iOS/Android native and added one-time migration removal of any legacy `fitforge_auth_token` from `AsyncStorage`. | Verified across `mobile/src/utils/storage.js` & Playwright auth cleanup |
| **Medium** | Image Payload & DTO Input Validation Gaps | `ScanMealPhoto` lacked strict base64/data-URI validation; `RegisterRequest`, `CreateRecipeRequest`, `WorkoutDto`, and `WorkoutService` lacked explicit `[EmailAddress]`, `[MaxLength]`, and `double.IsFinite` bounds checks. | Added `IsValidBase64Payload` and strict `data:image/(jpeg\|jpg\|png\|webp);base64,` validation in `NutritionLogController`, `[EmailAddress]`/`[MaxLength]` DTO bounds, and finite numeric validation in `WorkoutService`. | `SecurityPentestTests.JwtValidation_InputValidation_And_QuotaAbuseControls_Work` |

---

## 3. Load Benchmark, Rate-Limit Burst & Lighthouse Metrics

- **`autocannon` Throughput (`npx -y autocannon -c 30 -d 8 http://127.0.0.1:5145/api/health`):**
  - Total: **330k requests in 8.02s** (110 MB read), **0 failures**
  - Throughput: **41,207 req/sec avg** (`50%`: `43,583`, `97.5%`: `47,679`)
  - Latency: **0.09 ms avg**, `p50: 0 ms`, `p99: 1 ms`, `Max: 122 ms`
- **Login Burst Rate-Limit Check (`50` sequential POSTs to `http://127.0.0.1:5145/api/auth/login`):**
  - Observed `LOGIN_BURST_COUNTS: {"401":40,"429":10}` — enforces `40 req/min` IP threshold cleanly with `429 TooManyRequests`.
- **Google Lighthouse (`http://localhost:8081` -> `C:\Users\ksaip\Downloads\fitforge-lh.json`):**
  - **Accessibility: 100 / 100** (remediated from 95 -> 100 after updating `COLORS.textMuted` `#64748B` -> `#475569`, adding high-contrast `COLORS.coralText` `#C81E35`, matching `Create Account` visible label to `accessibilityLabel="Switch to Create Account"`, and changing `autoComplete="password"` to `current-password`/`new-password`)
  - **Best Practices: 100 / 100**
  - **SEO: 82 / 100** (`meta-description` & `robots.txt` on Expo Web dev shell)
  - **Performance: 50 / 100** (expected for unminified Expo Web Metro dev server bundle; production Android Release bundle uses Hermes + R8 minification)

---

## 4. 18-Screen End-to-End QA Coverage (`qa_18_screens.mjs`)

All 18 screens/states passed against Expo Web (`http://localhost:8081`) + live `FitForge.API` (`http://127.0.0.1:5145`):

1. **Login Screen (empty validation & invalid password `401`)** — **PASS**
2. **Create Account Validation & 4-Step Onboarding Flow** — **PASS**
3. **Inline 3-Step Forgot Password / OTP UI Flow** — **PASS** *(Playwright verified full UI flow with mocked reset endpoints for `devResetToken: null`; live SQLite OTP verification & reset verified end-to-end in `ApiIntegrationTests` & `SecurityPentestTests`)*
4. **Home / Today Dashboard (`+250 ml`, calorie/macro rings, split card)** — **PASS**
5. **Steps & Activity Card (`Edit step count` -> `8,450`)** — **PASS**
6. **Eat & Track Screen (full-width `Snap Meal` CTA, zero `Scan Barcode`)** — **PASS**
7. **Snap Meal Analyzer (`Analyze Meal` -> `Log All Items`)** — **PASS**
8. **Food Search (`chick breast`) & Quick Add** — **PASS**
9. **Delete Logged Meal & Recalculation** — **PASS**
10. **Train / Workout Logger (`Log Set`)** — **PASS**
11. **Complete Workout Session & Progressive Overload View** — **PASS**
12. **Body Weight Tracker (`Save Weigh-In` 73.4 kg)** — **PASS**
13. **AI Coach Chat (live NVIDIA LLM reply, rich formatting, zero raw markdown/HTML)** — **PASS**
14. **AI Coach Dismissible Chips (`×` chip, dismiss bar, `Suggestions` restore)** — **PASS**
15. **Profile & Goals + Legal / Privacy Policy Modal** — **PASS**
16. **Account Logout & Session Storage Cleanup** — **PASS**
17. **Offline Mode `NetworkBanner` & Header Clearance** — **PASS**
18. **Token Expiration / `401` Auto-Logout Recovery to `Login`** — **PASS** *(simulated `401` on `/api/profile` & `/api/auth/refresh`)*

---

## 5. Koyeb + Neon PostgreSQL Cloud Readiness

- **Dual Database Support (`backend/FitForge.API/Program.cs` & `backend/FitForge.Infrastructure/FitForge.Infrastructure.csproj`):**
  - Added `Npgsql.EntityFrameworkCore.PostgreSQL` (`8.0.0`).
  - Automatically switches between **Neon PostgreSQL** (`UseNpgsql` when `DATABASE_URL` or `ConnectionStrings:DefaultConnection` uses `postgres://` / `postgresql://` / `Host=...Database=...`, enabling `Npgsql.EnableLegacyTimestampBehavior` and `EnsureCreated()`) and **local SQLite** (`UseSqlite` + `Database.Migrate()` on `fitforge.db`).
- **Container Deployment (`backend/FitForge.API/Dockerfile` & `.dockerignore`):**
  - Multi-stage `.NET 8 SDK -> ASP.NET 8 runtime` container image listening on `http://0.0.0.0:${PORT:-8080}` with `ASPNETCORE_ENVIRONMENT=Production`.
- **Required Koyeb Environment Variables Before Deploy:**
  - `DATABASE_URL` (Neon PostgreSQL connection string with `?sslmode=require`)
  - `JWT_KEY` (64+ char cryptographically random secret; required outside Development)
  - `NVIDIA_API_KEY` / `GEMINI_API_KEY` (server-side AI Coach & Vision keys)
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (Gmail SMTP app password)
  - `Cors__AllowedOrigins__0` (only if deploying Expo Web to a hosted origin)

---

## 6. Post-Remediation Test Verification

- **`dotnet test backend\FitForge.Tests\FitForge.Tests.csproj`:** `15 / 15` passed (`0` failed, `0` skipped)
- **Mobile TypeScript check (`mobile/src`, `mobile/modules`, `mobile/App*.js`):** `TS_COUNT=0` (100% JS/JSX)
- **Mobile local API config (`mobile/.env`):** `EXPO_PUBLIC_API_URL=http://192.168.1.3:5145` preserved
