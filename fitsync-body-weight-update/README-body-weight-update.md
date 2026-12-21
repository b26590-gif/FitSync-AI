# FitSync AI — Phase 9 body-weight record update

This small update is based on the previously delivered complete Phase 9 source. It is an overlay, not a separate runnable project. It does not add Phase 10 email or admin features.

## Install on your existing Git project

1. Back up any uncommitted source changes. Extract the update ZIP directly into the root of your existing FitSync-AI Git repository (the folder already containing backend, frontend, README.md and .git). Accept replacement of the existing listed source files. If you edited those files after Phase 9, compare and merge the changes instead of overwriting them.
2. Keep your existing .env files, .git folder, package lockfile, frontend/vercel.json and deployment settings. These are not in this update; no new dependencies are required.
3. Run the backend and frontend as before. The backend creates one new MongoDB collection and its unique user ID index at startup. Previous records are preserved.
4. Test using fictional records only. This project is not ready for actual health-data collection on a public deployment.

## Find the feature

Go to Settings → Private health record → Manage private health record. There is also a discreet link from My Progress. The optional feature is off by default.

After enabling it you can store an existing body-weight measurement from a health visit, date and recorded unit (kg or lb). You must confirm the source. Only the latest saved record is retained; replacing it removes the previous value. Values are hidden until you choose to reveal them on this page. This is not a weigh-in routine: there are no schedules, reminders, charts, comparisons, weight goals, BMI, diet calculations or training recommendations. It is never read by the AI Copilot, calendar, achievement system, workout schedules, nutrition features or activity reports.

Disable the feature to hide the saved record, or delete the record permanently (works even while disabled). The private record is included in the existing account data export and account deletion. Account-scoped authorization and no-store responses are implemented. Field-level encryption and production medical-data security review are not implemented. Mock database records disappear on every restart; do not use real information in the public demo.

## Backend API

- GET /api/health-record — retrieve the current user's one record, or null; consent required.
- PUT /api/health-record — store or replace date (YYYY-MM-DD), measurement (decimal string), unit (kg/lb), from_health_visit (true); consent required. No history or goals accepted.
- DELETE /api/health-record — delete the user's record, even when disabled.
- PUT /api/auth/me — use the existing boolean consent, consents.health_record_tracking.

## Update GitHub

Run these commands from the existing repository root after copying the files and testing locally.

```powershell
git status
git add backend/app/__init__.py backend/app/auth.py backend/app/health_record.py backend/tests/test_health_record.py frontend/src/App.jsx frontend/src/pages/HealthRecord.jsx frontend/src/pages/Settings.jsx frontend/src/pages/Progress.jsx README-body-weight-update.md
git commit -m "Add optional private health record"
git push origin main
```

Do not upload .env, real medical records or credentials. If you use a different branch, push that branch instead. Render and Vercel will build the new commit if automatic deployment is enabled. Verify both deployments; the update requires both backend and frontend. Existing CORS, API URL and email configuration are unchanged. Live deployments and real MongoDB are not tested from this workspace.

## Verification

- 74 backend tests passed (70 prior tests and four new tests).
- Vite production build passed.
- Browser tests with fictional data passed: opt-in, save, optional reveal, replacement, reload, mobile, disable, delete.
