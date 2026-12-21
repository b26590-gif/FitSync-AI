# FitSync AI — Phase 9

This is the complete cumulative source of the project, continuing Phase 8. Phase 9 adds the activity reports dashboard, date filters, descriptive journal summaries, downloadable aggregate reports, and performance improvements. All earlier modules remain available.

## Phase 9 features

- **Activity reports:** last 7, 30 or 90 days or a custom inclusive date range of up to 92 days. Review saved completed/skipped workout sessions, meal ideas, calendar events and habit check-ins. The report never creates workout sessions or changes plans. Unmaterialized template dates and planned/in-progress workouts are excluded.
- **Weekly/monthly summaries:** calendar weeks (Monday–Sunday) and calendar months clipped to the selected range, with exact counts and a selectable record-type chart. Counts are descriptions of saved records, not performance scores, comparisons against targets, or recommendations.
- **Workout history:** filter recorded sessions by completed/skipped status; 15 records per page, sorted by date and stable ID. Link to the existing exercise log for details.
- **Optional private summaries:** opt in to view saved journal-day counts, sleep-quality categories, recovery-energy categories and reflection mood categories, only for enabled journals. Journal notes, menstrual data, hydration amounts, sleep times and body metrics are never retrieved for reports. No medical interpretation, scoring or predictions.
- **Downloads:** aggregate CSV (period rows and total) and JSON (period rows, totals and status breakdown). Excludes journal summaries, event and session titles, exercise details, account identifiers, and free-text notes even when private display is enabled. The CSV contains only fixed column labels, dates and integer counts.
- **Performance:** code-split feature routes with a loading fallback; added date/status indexes; database-side grouping of report counts, limited range and server-side history pagination. No new package dependencies, database collections or API keys required.
- **Privacy:** authenticated account-scoped queries, no-store responses, consent checked on every private request. No separate persisted report data; existing account deletion removes the underlying records.

### Phase 9 API endpoints

All require a bearer JWT. Dates use YYYY-MM-DD. Ranges may cover at most 92 calendar days, inclusive. The server permits a one-day UTC buffer to accommodate local dates.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/reports?start=&end=&group=week&include_journals=0 | Account-scoped aggregate summary; optional private journal summary with consent |
| GET | /api/reports/workouts?start=&end=&status=all&page=1 | Paginated completed/skipped session titles/dates/status |
| GET | /api/reports/export?start=&end=&group=month&format=csv | Download aggregate CSV or JSON, always excluding private journal information |

group accepts week or month. status accepts all, completed or skipped. include_journals accepts 0 or 1; enabling it requires the applicable existing wellness_tracking or journal_tracking consent to disclose each summary. The export endpoint ignores the private display option. format accepts csv or json. A report is derived dynamically from existing workout_sessions, meal_plans, calendar_events, habit_logs and (when enabled) hydration_logs, sleep_logs, recovery_logs and mood_logs.

## Phase 8 features

- **Unified fitness calendar:** month, week and day views; category filters; existing workout sessions, weekly plan/rest templates, meal plans, optional habits and reminders. Personal events can be added, edited or deleted with date, optional time range, category and notes. Calendar viewing never creates workout sessions or alters existing plans.
- **Private overlays:** opt in to show generic date markers for enabled cycle, hydration, sleep, recovery and mood journals. Off by default; private note and symptom text is not included. Calendar export excludes these markers, notes, meals, habits and reminders. Account data export remains separate.
- **Calendar export:** download an .ics file and manually import it into your preferred calendar. Personal event titles/date/times are exported; workout and rest-day plans are optional. Event times use local wall-clock time. No automatic sync or external calendar login. Review titles before sharing.
- **Supportive habits:** choose from a small catalog of optional habits, select weekdays, mark a choice as done or skipped, clear a choice, pause/resume, edit schedule or delete with history. There are no streaks, volume targets or penalties.
- **Wellness journal:** explicit opt-in for mood, energy, stress and private reflection, with date navigation, edit/delete and complete data removal even after opting out. No diagnosis, scoring, or copilot access.
- **In-app reminders:** configure local-time repeating reminders, optional quiet hours, pause/edit/delete and dismiss for the day. The header bell refreshes while the app is open and on window focus. Disabled by default. No background worker, browser push, email or operating-system alerts.
- **Positive achievements:** badges reflect existing feature-use records only, including an optional rest check-in. Deleting the underlying data removes its badge. No leaderboard, competitive metrics, body goals or streaks.
- Dashboard shortcuts, mobile full navigation, account-scoped endpoints and account export/deletion for the new record types.

### Phase 8 API endpoints

All require a bearer JWT. Date inputs use YYYY-MM-DD and weekdays are Monday=0 through Sunday=6.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/calendar?start=&end=&include_private=0 | Unified schedule, up to 62 days |
| POST | /api/calendar/events | Add personal event |
| PUT/DELETE | /api/calendar/events/:id | Edit/delete personal event |
| GET | /api/calendar/export?start=&end=&include_workouts=0 | Download .ics |
| GET/POST | /api/lifestyle/habits | Templates, habits, check-in history / add habit |
| PUT/DELETE | /api/lifestyle/habits/:id | Edit schedule, pause/resume / remove habit and logs |
| PUT/DELETE | /api/lifestyle/habits/:id/log/:date | Record or clear a choice |
| GET | /api/lifestyle/journal?start=&end= | Own entries with consent |
| PUT/DELETE | /api/lifestyle/journal/:date | Save/delete entry |
| DELETE | /api/lifestyle/journal/data | Delete all reflections even with consent off |
| GET | /api/lifestyle/achievements | Derived badges |
| GET/POST | /api/reminders | Configuration and rules / create rule |
| PUT | /api/reminders/preferences | Enable/disable and quiet hours |
| PUT/DELETE | /api/reminders/:id | Edit/delete reminder |
| GET | /api/reminders/due?date=&time= | Due reminders for current local date/time |
| POST | /api/reminders/:id/dismiss | Dismiss for local date |

Consent for reflections is managed via PUT /api/auth/me with consents.journal_tracking. Other journal marker visibility requires their existing consents. New data is held in calendar_events, habits, habit_logs, mood_logs, notifications, reminder_preferences and reminder_dismissals. Achievements are derived, not stored. Account export/deletion covers the new collections.

## Phase 7 features

- **Local intent-based copilot:** typed questions and quick prompts, prioritized intent matching plus a lightweight TF-IDF similarity classifier against fixed example questions. Answers come from bounded templates and the user's own records, not a generative model. No external API key, LLM, vector database or provider connection is required.
- **Context retrieval:** review the saved workout session or weekly template for a reference date, past seven calendar days of completed/skipped sessions, planned meal ideas, recipe preferences, and navigation to existing schedule and exercise tools. The copilot does not create, intensify or reschedule workouts by itself.
- **Optional persistent memory:** enable memory, explicitly save workout location and recipe preferences, and optionally check the box to save eligible replies. The preferences personalize the exercise-library guidance and recipe catalog link. Raw free-text questions are not stored. The most recent 100 eligible replies are kept; older ones are removed when the cap is exceeded.
- **Sensitive journal consent:** local sleep/recovery summary fields are read only when BOTH wellness journaling and copilot journal access are enabled in Settings, and only for an explicit supported check-in request. No private notes, menstrual cycle data or clinical judgments are read/generated by the copilot. These sensitive responses are never saved in copilot history.
- **Privacy controls:** turn memory off without deleting, delete saved replies individually, clear history or delete saved replies and preferences together. Deletion is accessible even when memory is disabled. Account export/deletion includes the new data. All new endpoints are authenticated and no-store.
- Responsive chat interface, reference date, source labels, dashboard shortcut and mobile navigation.

The local assistant is intentionally constrained. It cannot answer unrestricted questions, prescribe medical treatment, generate weight or calorie targets, recommend resistance escalation, conduct unrestricted AI conversations, or act without the user's confirmation in the existing app pages. Questions about unsupported subjects return the supported help menu or a scope message. No user records or prompts are transmitted to another service. The label "AI Copilot" matches the app navigation; the underlying implementation is local intent routing/context retrieval rather than an external generative AI model.

## Phase 6 features

- **Nutrition & Meal Planner:** weekly calendar, breakfast/lunch/dinner/snack meal ideas, editable custom meals, 16 recipe ideas including Indian and South Indian dishes, search and categories, favorites, and a combined grocery checklist from saved meals. The checklist is temporary for the current shopping session.
- **Hydration:** optional private water entries with date, time, container and optional recorded amount; recent history and deletion. No required water target, scoring or reminders.
- **Sleep & Recovery:** optional bedtime/wake-time journal, recorded sleep duration (calculated from local wall-clock times), sleep quality, mood, energy, soreness, stress and notes. Overnight bedtime is treated as the preceding day when bedtime is later than wake time. Recovery and sleep records can be saved/deleted independently. Users can review or reschedule their workout, without automatic training changes.
- **Privacy:** opt-in for hydration, sleep and recovery; authenticated user isolation, no-store API responses, data export and deletion; no data sent to an AI service. Users can still delete the journal after opting out.
- **Email UI correction:** registration and password reset now accurately disclose that outbound email is not configured. Local developer tokens still work when enabled. Login remains available for local testing; production email delivery and enforcement are not implemented.
- Dashboard links to all new pages; responsive desktop/mobile layouts.

Meal plans are flexible arrangements of general recipes or user-entered meal names, not an intake log, clinical diet, calorie/macro calculation, or body-weight target. Sleep/recovery/hydration records are descriptive, not medical assessments or performance scores.

## 1. Extract and open the correct folder

Extract this ZIP into a **new folder named `fitsync-phase9`**. The archive is flat so you should see these directly inside the folder (not another nested project folder):

```text
fitsync-phase9/
  backend/
    app/
    tests/
    .env.example
    requirements.txt
    run.py
  frontend/
    src/
    package.json
    package-lock.json
    vite.config.js
  README.md
  .gitignore
```

Open that folder in VS Code. Run `dir` in PowerShell to check it contains `backend` and `frontend`.

## 2. Start the backend (Terminal 1)

From the project root (Windows PowerShell):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

The direct Python path avoids conflicts with other virtual environments in VS Code.

Edit `backend/.env` before running the server. If Phase 8 was already working, reuse your existing private connection settings, database name, and securely configured secrets locally. No existing records will be migrated, reset or deleted by this update. The new collection indexes are initialized on app startup. The default local connection settings are:

```dotenv
MONGO_URI=mongodb://localhost:27017
MONGO_DB=fitsync
USE_MOCK_DB=0
CORS_ORIGINS=http://localhost:5173
DEBUG_RETURN_TOKENS=0
```

Use unique long random values for `SECRET_KEY` and `JWT_SECRET_KEY`. To generate one, run `python -c "import secrets; print(secrets.token_hex(32))"` separately for each. If you previously exposed a database password, rotate it, and never publish your .env file. For your own Atlas database, use your private connection URI and the same database name as Phase 8.

For a quick fictional-data demo without MongoDB, set `USE_MOCK_DB=1`. This in-memory test database resets on restart. If you explicitly want local test verification/reset links, use `DEBUG_RETURN_TOKENS=1` for development only. No real email is sent in either setting.

Start the backend:

```powershell
.\.venv\Scripts\python.exe run.py
```

Check http://127.0.0.1:5000/api/health for `{"status":"ok"}`.

## 3. Start the frontend (Terminal 2)

Open a **new terminal** with the project root as its working directory.

```powershell
cd frontend
dir
npm install
npm run dev
```

You should see package.json and package-lock.json before installing. Use `npm install` rather than `npm ci` if npm reports a missing lockfile. Run the commands separately. Open http://localhost:5173 and keep both terminals running. The Vite development proxy sends API calls to port 5000.

Suggested versions: Python 3.12; Node.js 20 or 22 LTS.

## 4. Test Phase 9

Use fictional records initially.

1. Sign in and open **Reports** from the sidebar, the mobile navigation menu or the Dashboard activity reports shortcut.
2. Select Last 7 days, Last 30 days, Last 90 days or Custom. For custom dates, choose your start and end and click Apply dates. Switch between calendar week and month grouping.
3. Create a fictional personal calendar event and a meal idea in the relevant pages. Open Reports and confirm that they appear only in the correct date range. Change the record type chart and expand View all record counts.
4. Review completed or skipped workout history. If you have more than 15 records, use the page controls. The report does not create new workouts.
5. Under Settings, enable one optional journal, then save a fictional entry in its page. Confirm that the journal summary is hidden by default; enable it temporarily on Reports. Disable journal consent in Settings and confirm that the private summary is no longer available.
6. Download CSV and JSON. Open the CSV in a spreadsheet or text editor; verify the date ranges, row counts and total. Open the JSON in VS Code. Neither file should contain the private reflection or event title.
7. Check prior pages: Fitness Calendar, AI Copilot, Nutrition, Habits, Period Tracker and Settings. Check the mobile menu and light/dark themes.

### Phase 8 regression checks

Use fictional records initially.

1. On **Fitness Calendar**, add a personal event, switch month/week/day views, edit and delete it. Confirm planned and recorded workouts are visible without creating new sessions.
2. Add an optional supportive habit and select a weekday. Record a done/skipped choice, clear it, pause/resume, and review recent check-ins.
3. Enable **Wellness Journal**, save a fictional reflection, and confirm that private calendar markers appear only when you explicitly enable the overlay. Disable journaling and delete the saved record.
4. Enable **Reminders**, choose quiet hours or disable them temporarily for testing, then add a personal reminder for the current weekday and time. Confirm the due item appears in the header bell and can be dismissed for the day.
5. Open **Achievements** and review badges based on records you created. There are no requirements to complete them.
6. Export the calendar as .ics, verify the event titles/date/times, and manually import it if desired. Private journal markers and notes must not appear in the file.
7. Test mobile navigation, previous modules and your account export/deletion with fictional data.

### Phase 7 regression checks

Always use fictional test entries initially.

1. Login with a fictional test account and complete onboarding if required.
2. Open **AI Copilot** from the sidebar, Dashboard or mobile navigation.
3. Click “What's my workout today?” and verify the result and source. The answer uses the reference date shown in the composer.
4. Ask “Show my recent workout summary”, “What meals have I planned today?”, and “How do I reschedule a workout?”. Links open the corresponding existing page. No automatic change is made.
5. Enable **Copilot memory**. Select your preferred workout location and recipe category, then click **Save preferences**. Ask “Browse recipe ideas”; verify the saved preference and the filtered recipe library link.
6. Tick **Save eligible replies to my history**, ask a supported question, then reload the browser. The saved reply should remain, while the unsaved chat clears. Delete a reply or clear history.
7. Ask “Show my sleep journal”. With consent disabled, no journal fields are disclosed. For fictional testing only, enable wellness journals and “Allow local copilot to read sleep & recovery records” in Settings. Create fictional sleep/recovery entries and ask again. Only summary fields are shown, and the response cannot be saved to history.
8. Turn memory off. Preferences and saved replies are no longer read or displayed. Delete all memory even while opted out if desired. Re-enable memory to confirm it is empty.
9. Test previous features: workout history, meal planner and grocery list, hydration, sleep, period tracking, and settings.

## Phase 7 API endpoints

All require an authenticated bearer JWT. The copilot reads stored application data by the authenticated user's ID, never a caller-supplied user ID.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/copilot/state | Current memory setting, preferences and saved replies |
| POST | /api/copilot/ask | Question OR supported intent, reference date, optional save flag |
| PUT | /api/copilot/preferences | Save approved location and meal style choices (requires memory opt-in) |
| DELETE | /api/copilot/history/:id | Delete own saved reply |
| DELETE | /api/copilot/history | Clear own saved replies |
| DELETE | /api/copilot/memory | Clear own preferences and saved replies, even with memory disabled |

Example (fictional token): `POST /api/copilot/ask` with JSON `{"question":"What's my workout today?","date":"2026-12-21","save":false}`. The response includes the matched intent, title, fixed message, facts, internal action links, source, reference date and saved status. Questions must be 1–300 characters. Consent uses the existing `PUT /api/auth/me` with `consents.copilot_memory`, `consents.wellness_tracking` and `consents.ai_sensitive_data` as explicit booleans. MongoDB collections: `copilot_preferences` and existing `ai_conversations`.

This prototype performs no external AI requests and no automated schedule write. Future generative model integration would require a separate safety/privacy review and explicit provider configuration.

## 5. Phase 6 REST API endpoints

All require a bearer JWT and an existing authenticated user account. Hydration, sleep and recovery read/write endpoints require `wellness_tracking` consent. The user can revoke consent in settings, and bulk journal deletion remains available even while disabled.

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/nutrition/recipes | General recipe catalog and own favorites |
| PUT/DELETE | /api/nutrition/recipes/:id/favorite | Add/remove recipe favorite |
| GET | /api/nutrition/plan?start=YYYY-MM-DD&end=YYYY-MM-DD | Own planned meals and deduplicated grocery items |
| PUT/DELETE | /api/nutrition/plan/:date/:slot | Save or remove a meal (recipe_id or custom title/ingredients) |
| DELETE | /api/nutrition/data | Delete own meal plans and favorites |
| GET | /api/wellness/hydration?start=&end= | Own water entries |
| POST | /api/wellness/hydration | Record optional water entry |
| DELETE | /api/wellness/hydration/:id | Delete own water entry |
| GET | /api/wellness/sleep?start=&end= | Own sleep and recovery journals |
| PUT/DELETE | /api/wellness/sleep/:date | Save/delete own sleep entry |
| PUT/DELETE | /api/wellness/recovery/:date | Save/delete own recovery entry |
| DELETE | /api/wellness/data/:kind | Delete own hydration, sleep, recovery or all wellness records |

Consent is managed through `PUT /api/auth/me` with a boolean `consents.wellness_tracking`. MongoDB collections used: meal_plans, recipe_favorites, hydration_logs, sleep_logs and recovery_logs. All are included in the existing account export and deletion utilities. The recipe catalog is deterministic source data in `backend/app/recipes.py`; no external API key is required.

## 6. Automated testing

From the backend directory:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

From the frontend directory:

```powershell
npm run build
```

Testing uses a mock database. Real MongoDB/Atlas connectivity and production deployment must be verified on your machine.

## 7. Important boundaries

This local-development prototype is not designed for medical decision-making or a production health-data deployment. Account-scoped authorization and privacy controls are implemented; application-level field encryption, production email delivery, external notification scheduling, production-grade authentication, and real database deployment testing are not included. Before public deployment, configure HTTPS, secure secrets/database encryption and access controls, verified email delivery, appropriate consent/retention policies, and complete a privacy/security review. Keep sensitive health records out of shared demo accounts.

The period estimate is historical calendar arithmetic, not a clinically validated predictor or contraception/fertility tool. Workout logs retain recorded gym resistance, but this release does not prescribe automatic resistance increases or body-weight targets. Nutrition provides flexible general meal ideas without calorie targets or restrictive diets. Reports are descriptive summaries of saved records, not clinical assessments or fitness targets.

### Verification performed

- Backend test suite: 70 passed (64 earlier regression tests and six new Phase 9 report tests covering date boundaries, grouping, authorization, pagination, consent and private-free exports).
- Frontend production build: verified. Route splitting reduced the main minified JavaScript chunk from approximately 513 KB in Phase 8 to approximately 392 KB; individual feature pages load separately. This is a build-size comparison, not a measured loading-speed claim.
- Production-preview browser tests: passed filters (including custom dates), history pagination, journal opt-in, CSV/JSON download and privacy, mobile navigation, calendar and Copilot lazy routes, and theme switching. No horizontal overflow at 390 px.
- Live MongoDB/Atlas, external calendar synchronization, real email delivery, background/push notifications, external generative AI and public deployment remain untested or unconfigured in this release.
