# FitForge Execution & Verification Rules

- Follow `gravitas` and `karpathy-guidelines`: read files before editing, keep diffs surgical, and avoid over-abstraction.
- Follow `api-design-principles` and `security-review` for all backend routes, auth, and workout/nutrition schemas.
- After every UI or full-stack change:
  1. Run `unslop-anything` and check against `web-design-guidelines`.
  2. Run `reticle` strictly against `localhost` to verify zero console errors, valid API responses, and clean DOM rendering.