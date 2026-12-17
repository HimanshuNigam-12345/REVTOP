# REVTOP – AI-Powered Learning Assistant: Phased Development Checklist

**Stack:** React (Vite), JavaScript, Node.js, Express, PostgreSQL (Prisma ORM), HTML/CSS
**Core Theme & Logic:** Preserve the REVTOP brand identity (`REV` blue `#007bff` + `TOP` red `#ff0000`, split-accent styling, `src/RevLogo.png`) and original workflows (auth, text/URL/document input, AI question & summary generation, saved questions, custom templates, user preferences, usage analytics), refined with modern architecture, security, and testing.

> **Rule:** Start each phase only when explicitly asked. Check off items only after implementation and verification pass.

---

## Phase 1: Project Scaffolding, Express API, React (Vite) Client & PostgreSQL Schema

### Implementation
- [x] Initialize root workspace structure (`server/`, `client/`, `prisma/`, `tests/`) and `.env.example` (+ optional `docker-compose.yml` for PostgreSQL).
- [x] Set up `server/` Express application (`cors`, `helmet`, JSON body parsing, centralized error handler, `GET /api/health` checking PostgreSQL connectivity).
- [x] Define PostgreSQL schema in `prisma/schema.prisma` preserving and refining all 5 core tables:
  - [x] `UserProfile` (unique username, hashed password, first/last name, join date)
  - [x] `GeneratedQuestion` (user relation, `JSONB` payload for structured MCQs/questions/summaries, question type, difficulty, input source, timestamps)
  - [x] `QuestionTemplate` (optional user ownership `UserID`, template name, template text, custom prompt template)
  - [x] `UserPreference` (`UserID`, `theme`, `language`)
  - [x] `UsageAnalytic` (`UserID`, `action`, metadata/timestamp)
- [x] Run initial Prisma migration against PostgreSQL and verify generated client.
- [x] Initialize `client/` with React + Vite, carrying over `src/RevLogo.png` and the REVTOP blue/red header & base styling.

### Testing
- [x] Automated backend test verifying `GET /api/health` returns `200 OK` with live PostgreSQL connectivity confirmed.
- [x] Automated client build/smoke test (`npm run build` / Vitest setup) passes cleanly.

### Done when
- [x] PostgreSQL schema migrates cleanly on a fresh database.
- [x] Express server starts and `GET /api/health` confirms DB connectivity.
- [x] React Vite dev/build pipeline compiles without errors and all Phase 1 tests pass.

---

## Phase 2: Authentication, User Preferences & Analytics Foundation

### Implementation
- [x] Implement `POST /api/auth/register` with `zod` input validation, duplicate username handling (`409`), and `bcryptjs` password hashing.
- [x] Implement `POST /api/auth/login` verifying password hash and issuing a signed JWT.
- [x] Implement JWT auth middleware and `GET /api/auth/me`, ensuring password hashes are never returned in any API response.
- [x] Implement `GET /api/preferences` and `PUT /api/preferences` (`theme`, `language`) persisted in `UserPreference`.
- [x] Implement analytics helper service logging user events (`register`, `login`, `preferences_updated`, etc.) to `UsageAnalytic`.

### Testing
- [x] Integration tests for registration, duplicate username rejection (`409`), and input validation errors (`400`).
- [x] Integration tests for login success/failure (`401`) and protected `/api/auth/me` access (`401` when unauthenticated).
- [x] Integration tests for `GET`/`PUT /api/preferences` persistence and `UsageAnalytic` row creation.

### Done when
- [x] Users can register, log in, authenticate via JWT, and persist/reload preferences in PostgreSQL.
- [x] Unauthorized requests to protected routes consistently return `401`.
- [x] All Phase 2 tests pass.

---

## Phase 3: Content Ingestion & AI-Powered MCQ + Summary Generation

### Implementation
- [x] Implement content extraction processors for all 3 input modes:
  - [x] **Text:** Validated raw study notes/topic text.
  - [x] **URL:** Server-side fetch with SSRF guard (blocking localhost/private/metadata IPs) + clean HTML-to-text extraction.
  - [x] **Document:** Multipart upload (`multer`) supporting `.txt` and `.pdf` (`pdf-parse`) with file-type and size limits.
- [x] Build `server/services/aiService.js` supporting:
  - [x] Structured **MCQs** (`stem`, 4 `options`, `correctIndex`, `explanation`)
  - [x] Original question types (`fill_in_the_blank`, `matching`, `true_false`, `short_answer`, `long_answer`)
  - [x] Structured **Topic Summaries** (`overview`, `keyPoints[]`)
  - [x] Difficulty levels (`easy`, `medium`, `hard`), question count, and optional custom template prompt injection
  - [x] Server `.env` API key with optional user-provided API key override
  - [x] Deterministic local/mock generator fallback for offline testing
  - [x] Strict `zod` validation/parsing of AI JSON outputs
- [x] Expose rate-limited `POST /api/generate` logging generation events to `UsageAnalytic`.

### Testing
- [x] Unit tests for text normalization, URL extraction, SSRF IP/host blocking, `.txt`/`.pdf` parsing, and AI JSON schema validation.
- [x] Integration tests for `POST /api/generate` across `text`, `url`, and `document` inputs, verifying both MCQs and summaries are returned cleanly.

### Done when
- [x] `POST /api/generate` ingests text, URLs, and `.txt`/`.pdf` uploads and returns validated MCQs, selected question types, and summaries.
- [x] Invalid inputs, blocked URLs, oversized files, and upstream AI errors are handled gracefully.
- [x] All Phase 3 unit and integration tests pass.

---

## Phase 4: Structured Content Management (Saved Library, Templates & Analytics)

### Implementation
- [x] Implement `/api/questions` endpoints scoped to the authenticated user:
  - [x] `GET /api/questions` (list with filtering by type, difficulty, and keyword search)
  - [x] `POST /api/questions` (save generated MCQs, questions, or summaries)
  - [x] `DELETE /api/questions/:id` (with ownership verification)
- [x] Implement `/api/templates` endpoints:
  - [x] `GET /api/templates` (default templates + user's custom templates)
  - [x] `POST /api/templates` (create custom template owned by user)
  - [x] `DELETE /api/templates/:id` (with ownership verification)
- [x] Implement `GET /api/analytics` returning user activity stats (total generations, saved items count, recent actions).

### Testing
- [x] Integration tests for full create/read/filter/delete round-trips in PostgreSQL.
- [x] Integration tests for `404` missing resources and cross-user isolation (User A cannot view or delete User B's questions or templates).
- [x] Integration tests verifying `/api/analytics` aggregates accurate counts.

### Done when
- [x] Authenticated users can save, search/filter, and delete their own questions, summaries, and custom templates, and view their usage stats.
- [x] Cross-user access/deletion is blocked and all Phase 4 tests pass.

---

## Phase 5: React Frontend & Interactive Learning Workflows

### Implementation
- [x] Build modular React components preserving the REVTOP blue (`#007bff`) / red (`#ff0000`) theme and `RevLogo.png`:
  - [x] `Navbar` / `AuthPanel` (Register, Login, Logout, persistent JWT session)
  - [x] `ContentStudio` (Text / URL / Document uploader, question-type checkboxes + Summary toggle, difficulty, count, custom template selector, optional API key)
  - [x] `QuizPlayer` (interactive MCQ mode with selectable options, grading, score summary, and explanations + rendering for other question types)
  - [x] `SummaryCard` (formatted overview + key points with copy and save actions)
  - [x] `SavedLibrary` (search/filter saved questions & summaries, review/delete)
  - [x] `TemplateManager` (create, view, select, and delete custom templates)
  - [x] `PreferencesPanel` & `AnalyticsPanel` (theme switching `classic`/`light`/`dark`, language setting, usage stats)
- [x] Ensure responsive layout across desktop and mobile viewports and clear loading/error/empty states.

### Testing
- [x] React component/UI tests (Vitest + React Testing Library) covering auth flow, input mode switching, interactive MCQ quiz scoring, and saved library/template actions.
- [x] End-to-end browser verification against the live Express + PostgreSQL backend.

### Done when
- [x] Every UI workflow connects to live Express/PostgreSQL endpoints with zero console or network errors.
- [x] Interactive MCQ quizzes, summary generation, library CRUD, templates, and theme preferences work cleanly on desktop and mobile.
- [x] All Phase 5 tests pass.

---

## Phase 6: Final Regression Testing, Legacy Cleanup & Documentation

### Implementation
- [x] Configure Express to serve the production React build (`client/dist`) cleanly alongside `/api/*` routes.
- [x] Archive or remove legacy PHP files (`src/*.php`) once full feature parity is verified.
- [x] Replace `Readme.txt` with comprehensive `README.md` (architecture, PostgreSQL + `.env` setup, Prisma migration steps, dev/build/test commands, API overview).

### Testing
- [x] Full backend + frontend automated test suite (`npm test`) passes on a clean PostgreSQL database with zero skipped or relaxed assertions.
- [x] Production build (`vite build` served by Express) end-to-end smoke test passes.

### Done when
- [x] Full regression test suite passes cleanly from a fresh setup.
- [x] Production build runs end-to-end via Express.
- [x] `README.md` and `.env.example` accurately reflect all verified commands and configuration.
