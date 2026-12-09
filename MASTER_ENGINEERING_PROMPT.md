# FITFORGE 2.0 MASTER ENGINEERING PROMPT
## Complete Production Build Specification

## 0. WORKSPACE RULES & INSTALLED SKILLS
Before writing or modifying any code, read and enforce:
- `GEMINI.md` and `DESIGN.md` in the project root
- Installed project-level skills in `.agents/skills/` and `.agent/skills/`:
  - `gravitas` & `karpathy-guidelines`: Read files before editing, keep diffs minimal and surgical, avoid over-abstraction, and never claim completion without fresh build/test proof.
  - `frontend-design` & `vercel-react-best-practices`: Enforce Tactile Bento Minimalism, smooth 60fps Reanimated transitions, zero waterfall requests, and `tabular-nums` on all timers, weights, and macros.
  - `web-design-guidelines` & `unslop-anything`: Enforce `44x44px` minimum mobile tap targets, high-contrast legibility, and zero AI-slop UI anti-patterns.
  - `api-design-principles` & `security-review`: Enforce clean REST conventions, pagination/filtering, strict user-ownership authorization, input validation, and rate limiting.
  - `reticle`: Run strictly against `localhost` (Expo Web / Swagger UI) to verify zero console errors, valid API calls, and clean DOM rendering.

---
## 1. MANDATORY TECHNOLOGY STACK (STRICT)
- **Mobile Frontend (`mobile/`):**
  - React Native + Expo (**JavaScript & JSX ONLY — ZERO TypeScript or TSX files**)
  - Expo Router, React Query (TanStack Query), Zustand, React Hook Form, Zod, React Native Reanimated
  - Expo SecureStore (JWT & refresh tokens), Expo SQLite (offline-first storage & sync queue), Expo Image Picker & Camera, Expo Notifications
- **Backend API (`backend/`):**
  - ASP.NET Core .NET 8 Web API (C#) + Entity Framework Core + SQLite (abstracted for seamless PostgreSQL migration)
  - Clean Architecture layers: `FitForge.API`, `FitForge.Application`, `FitForge.Domain`, `FitForge.Infrastructure`, `FitForge.Tests`
  - JWT authentication with refresh-token rotation, BCrypt password hashing, global exception handling, rate limiting, API versioning, and Swagger/OpenAPI
- **Localization & Defaults:** Primary market India (`INR` currency default, configurable; metric units `kg`, `cm`, `ml` default with imperial toggle).

---
## 2. DESIGN SYSTEM (TACTILE BENTO MINIMALISM — UPGRADED UI)
- Override the PDF's soft neumorphism with **Tactile Bento Minimalism** inspired by Apple Health, Linear, and Hevy (crisp elevated cards with `1px` hairline borders for maximum gym readability and 60fps Android/iOS rendering):
  - Canvas Background: `#F2F4F8` | Card Surface: `#FFFFFF` | Input/Well Fill: `#F8F9FB` | Hairline Border: `#E4E7EC`
  - Primary Text: `#11131A` | Secondary Text: `#667085` | Muted Caption: `#98A2B3`
  - **Strict Accent Rules (NO GREEN PRIMARY COLOR):** Primary Brand Accent `#6658E8` (Electric Indigo — active sets, primary CTAs, PR highlights), Secondary Accent `#E8A65C` (Warm Amber — calories, streaks), Hydration/Info `#3986C9` (Cobalt Blue), Error/Destructive `#E45B68` (Coral Red).
- Light theme default + optional Obsidian Dark mode (`#0B0D12` canvas / `#141720` cards).
- Enforce `fontVariant: ['tabular-nums']` on all rest timers, weights, reps, steps, and calorie/macro numbers.
- Enforce `44x44px` minimum touch targets in the lower 60% of mobile screens and `<16ms` optimistic local SQLite updates during active workouts and hydration logging.

---

## 3. COMPLETE PRODUCT & DATABASE SCOPE (ALL PDF FEATURES)
Build every feature specified as real, working, interconnected functionality (no placeholder screens, fake production data, or non-functional buttons):
1. Normalized EF Core Database Schema (All 25 Entities): Users, UserProfiles, RefreshTokens, Exercises, ExerciseMuscles, WorkoutPlans, WorkoutDays, WorkoutExercises, WorkoutSessions, WorkoutSets, PersonalRecords, Meals, FoodItems, FoodLogs, CustomFoods, WaterLogs, DailyActivity, Measurements, ProgressPhotos, SleepLogs, AIConversations, AIChatMessages, Notifications, UserPreferences, ConnectedHealthSources (decimal-safe types, UTC timestamps, proper indexes, foreign keys, and cascade/restrict rules).
2. Authentication & Onboarding: Splash, welcome, registration, login, forgot/reset password, email verification, logout, refresh-token rotation, session management, account deletion, privacy/terms consent, and full onboarding questionnaire computing clearly labeled BMI, BMR, TDEE, and safe calorie/macro targets.
3. 5-Tab Bottom Navigation: Home, Workouts, AI Coach, Nutrition, Profile.
4. Customizable Home Dashboard: Bento cards for Daily Nutrition (calories & macros), Activity (steps & active minutes), Today's Scheduled Workout, Hydration quick-add, Body Progress, AI Recommendations, and Weekly Overview backed by real database records.
5. Complete Workout Management System: Multi-muscle exercise database (chest, back, shoulders, biceps, triceps, forearms, legs, glutes, calves, abs, full body, cardio) with instructions, safety notes, and alternatives; split planner (3/4/5/6-day, PPL, Upper/Lower, Full-body, home & gym); live workout execution supporting sets, reps, weight, duration, distance, RPE, RIR, warm-up/drop-set/superset tags, rest timer notifications, previous-set suggestions, estimated 1RM, training volume, PR detection, and crash-safe local persistence.
6. AI Nutritionist & Food Photo Scanner: Daily macro targets, meal logging (breakfast, lunch, dinner, snacks, custom), saved meals, grocery list generator, Indian + international food database (idli, dosa, rice, roti, chapati, dal, sambar, upma, poha, eggs, chicken, fish, paneer, milk, curd, fruits, vegetables, snacks), and camera/gallery food photo scanner returning estimated items, editable portion sizes, and explicit confidence/uncertainty labels.
7. AI Personal Trainer & AI Chat: Provider-independent backend AI service (POST /api/ai/chat, /workout-plan, /meal-plan, /food-scan) configured strictly via environment variables, validated structured JSON responses, medical/injury safety guardrails, text + voice input, conversation history, and privacy-scoped data retrieval.
8. Health, Body & Analytics: Android Health Connect & iOS HealthKit integration + manual fallback for steps, sleep, resting HR, and HRV (anti-double-counting, honest consumer-wearable disclaimers); dedicated water tracker with custom containers & reminders; body circumference tracker + private progress photos (front/side/back with secure access & full deletion); interactive 7-day, 30-day, 90-day, and custom date-range analytics charts.
9. Offline-First Synchronization Engine: Expo SQLite local persistence for exercises, workout plans, active workout logs, water, measurements, nutrition, and cached dashboard with a pending sync queue, exponential retry, conflict resolution, idempotent API operations, and visible sync status.

## 4. PHASED EXECUTION STRATEGY (EXECUTE SEQUENTIALLY)
Do not skip phases or dump everything into giant monolithic files. Verify every phase with real builds and tests before advancing:
- PHASE 1 — Audit & Architecture: Inspect existing files, scaffold mobile/ (Expo JS/JSX) and backend/ (.NET 8 Clean Architecture), and produce the architecture plan.
- PHASE 2 — Design System: Build reusable Tactile Bento UI components, theme provider (Light + Obsidian Dark), inputs, cards, charts, bottom sheets, loading skeletons, empty states, and error states.
- PHASE 3 — Backend Core: Implement all 25 EF Core entities, migrations, seed data (Indian foods + multi-muscle exercises), JWT + refresh-token rotation, Swagger/OpenAPI, and verify dotnet build and dotnet test pass.
- PHASE 4 — Frontend Auth & Navigation: Implement onboarding, auth flows, Expo SecureStore session persistence, and 5-tab navigation.
- PHASE 5 — Core Fitness Features: Implement Workouts, Nutrition, Hydration, Activity, and Body Measurements end-to-end.
- PHASE 6 — AI Features: Implement provider-abstracted AI Personal Trainer, AI Nutritionist, AI Food Scanner, and AI Chat.
- PHASE 7 — Analytics & Health Integrations: Implement interactive analytics charts, Sleep/Recovery, Health Connect/HealthKit integrations, and Notifications.
- PHASE 8 — Offline & Synchronization: Implement Expo SQLite offline cache, sync queue, conflict handling, and sync indicator.
- PHASE 9 — Comprehensive QA & Security Audit: Execute dotnet test, frontend tests, the 16-step end-to-end user flow, unslop-anything, web-design-guidelines, security-review, and reticle on localhost; fix all critical and high-priority bugs.
- PHASE 10 — Release Preparation: Generate Android APK/AAB & iOS build configurations, .env.example, API documentation, and setup README.

EXECUTE NOW WITH PHASE 1, PHASE 2, AND PHASE 3. At the end of Phase 3, report: (1) features completed, (2) files created/modified, (3) dotnet build and dotnet test results, and (4) next steps for Phase 4.
