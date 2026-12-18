# REVTOP — AI-Powered Learning Assistant

![REVTOP public landing page with a summary and quiz preview](docs/assets/landing-page.png)

> REVTOP (*Revision of Topics*) turns lecture notes, articles, and PDF/TXT documents into summaries and interactive practice questions. Built for students, evaluated with automated tests, and designed to demonstrate a complete full-stack product.

[Open the live app](https://revtop.onrender.com/) · [Go to the study workspace](https://revtop.onrender.com/app)

[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tests](https://img.shields.io/badge/Tests-Vitest%20%7C%20Node%20Test%20%7C%20Playwright-4C8EDA)](tests/)

## Recruiter Highlights

- **Full-stack ownership:** React/Vite client, Express REST API, PostgreSQL data model, and Prisma migrations.
- **AI integration:** Provider auto-detection and configurable Gemini, OpenAI, Anthropic, Groq, OpenRouter, DeepSeek, Mistral, xAI, and OpenAI-compatible models.
- **Resilient content pipeline:** Accepts pasted text, guarded web URLs, `.txt`, and `.pdf` files.
- **Complete learning workflow:** Generate summaries and six question formats, take interactive quizzes, save work, filter the library, reuse templates, and personalize themes/language.
- **Public product experience:** A responsive, four-language landing page at `/` introduces REVTOP and previews generated summaries and quizzes; `/app` opens the study workspace.
- **Session-aware sign-in:** Sign in from the landing page, see the authenticated username and logout action, and retain the session when returning from the workspace.
- **Consistent navigation:** The workspace wordmark links back to the landing page; both pages provide a back-to-top control for long views.
- **Security-conscious API:** JWT authentication, bcrypt password hashing, Zod validation, Helmet headers, CORS controls, rate limiting, and server-side SSRF protections.
- **Quality coverage:** Server integration tests, React component tests, and Playwright browser/E2E coverage.

## Product Demo

### Video walkthrough

[Watch the REVTOP demo walkthrough](docs/assets/demo.webm)

The recorded walkthrough demonstrates the live desktop UI, content studio, generated-content flow, and quiz navigation.

### Study workspace desktop interface

![REVTOP Generate Studio](docs/assets/studio-desktop.png)

### Filled study workflow

![REVTOP study content entered](docs/assets/studio-filled.png)

### Generated quiz

![Generated quiz questions](docs/assets/generated-quiz.png)

### Quiz grading

![Generated quiz answer grading](docs/assets/generated-quiz-checked.png)

## Key Features

- **Three input modes:** Text, web article URL, or `.txt`/`.pdf` upload.
- **Multiple output formats:** MCQ, fill-in-the-blank, matching, true/false, short-answer, and long-answer.
- **AI summaries:** Short, medium, or detailed topic summaries with configurable providers and models.
- **Interactive quizzes:** Answer selection, explanations, grading, and open-answer evaluation.
- **Saved workspace:** Search, filter, review, and delete saved questions and summaries.
- **Prompt templates:** Built-in defaults and authenticated custom templates.
- **Personalization:** Classic, light, and dark themes; independent website and AI response languages; a theme-aware animated Ferris-wheel background.
- **Long-page navigation:** Responsive layouts and an accessible floating back-to-top button on both the landing page and workspace.
- **Usage analytics:** Generation and saved-item totals for authenticated users.

## Application Routes

| Route | Page | What users can do |
| --- | --- | --- |
| `/` | Public landing page | Explore REVTOP, change the website language, sign in, and open the study workspace. |
| `/app` | Study workspace | Generate summaries and quizzes, review saved content, and manage preferences. |

## Architecture

```mermaid
flowchart LR
    U[Student] --> C[React 19 / Vite SPA<br/>/ landing · /app workspace]
    C -->|REST + JWT| A[Express API]
    A --> V[Zod validation]
    A --> X[Content extractor]
    X -->|Text| G[AI service]
    X -->|URL| S[Cheerio / SSRF guard]
    X -->|PDF or TXT| F[Multer / pdf-parse]
    G --> P[AI providers]
    G --> L[Local fallback]
    A --> R[Prisma ORM]
    R --> DB[(PostgreSQL)]
```

### Request flow

```mermaid
sequenceDiagram
    participant User
    participant React
    participant Express
    participant Extractor
    participant AI
    participant Prisma
    participant PostgreSQL

    User->>React: Submit topic and options
    React->>Express: POST /api/generate
    Express->>Extractor: Normalize text, URL, or document
    Extractor-->>Express: Extracted study content
    Express->>AI: Generate summary/questions
    AI-->>Express: Structured validated result
    Express-->>React: JSON response
    User->>React: Save, quiz, or personalize
    React->>Express: Authenticated REST request
    Express->>Prisma: Scoped user operations
    Prisma->>PostgreSQL: Persist or retrieve data
```

## Tech Stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite 6, CSS custom properties |
| Backend | Node.js, Express 4 |
| Data | PostgreSQL 16, Prisma ORM, JSONB payloads |
| Authentication | JWT, bcryptjs |
| Validation/security | Zod, Helmet, CORS, express-rate-limit |
| Content ingestion | Cheerio, Multer, pdf-parse |
| AI providers | Gemini, OpenAI, Anthropic, Groq, OpenRouter, DeepSeek, Mistral, xAI, OpenAI-compatible APIs |
| Tests | Node test runner, Supertest, Vitest, React Testing Library, Playwright |

## Project Structure

```text
revtop_demo/
├── client/                 # React SPA and browser tests
├── server/
│   ├── routes/             # Authentication, generation, library, templates, analytics
│   ├── services/           # AI, extraction, analytics
│   ├── middleware/         # Auth, validation, error handling
│   └── db/                 # Prisma connection
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── neon.ts                 # Neon branch and service configuration
├── tests/                  # Server, integration, and Playwright suites
├── docs/
│   ├── GUIDE.md
│   └── assets/
├── docker-compose.yml
└── README.md
```

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 16 or Docker with Docker Compose
- Optional AI provider API key

### 1. Configure environment

```bash
cp .env.example .env
```

Set `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `JWT_SECRET`, and optional `AI_*` values. For local PostgreSQL, both database URLs can be the same. With Neon, use the pooled URL for `DATABASE_URL` and direct/unpooled URL for `DATABASE_URL_UNPOOLED`.

### 2. Start PostgreSQL

```bash
docker compose up -d postgres
```

If PostgreSQL is already running, verify the `DATABASE_URL` in `.env` instead.

### 3. Install and prepare

```bash
npm install
npm --prefix client install
npx prisma generate
npx prisma migrate dev
```

### 4. Run development

In separate terminals:

```bash
npm run dev:server
npm run dev:client
```

- Frontend: `http://localhost:5173`
- Landing page: `http://localhost:5173/`
- Study workspace: `http://localhost:5173/app`
- API: `http://localhost:5000`
- Health: `http://localhost:5000/api/health`

### Production-style run

```bash
npm run build
npm start
```

Express serves the built React app and `/api/*` routes on `http://localhost:5000`.

## Free Deployment (Render + Neon)

The app can run as one Render web service, with Neon providing hosted PostgreSQL:

1. Create a free PostgreSQL project at [Neon](https://console.neon.tech/app/projects), preferably in AWS Ohio (`aws-us-east-2`).
2. Copy both Neon connection strings and keep `sslmode=require`: use the **pooled** (`-pooler`) URL for `DATABASE_URL`, and the **direct/unpooled** URL for `DATABASE_URL_UNPOOLED`.
3. In [Render](https://dashboard.render.com), choose **New → Blueprint** and connect this repository's `main` branch.
4. When prompted, set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to their corresponding Neon connection strings. Render generates `JWT_SECRET`; the free deploy uses the built-in local question generator unless an AI provider and API key are configured.
5. Deploy and open the Render service's URL. Check `https://<your-service>.onrender.com/api/health`.

The Blueprint builds the Vite client, applies Prisma migrations on service start, and serves both the app and API from Express. See the [deployment guide](docs/GUIDE.md#11-free-hosted-deployment) for limits and troubleshooting.

## Testing

```bash
npm test             # Server + React component tests
npm run test:e2e     # Playwright browser/E2E suite
npm run build        # Production frontend build
npm run test:server  # Server tests only
npm run test:client  # React tests only
```

## REST API

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | API and PostgreSQL health |
| `POST /api/auth/register` | Public | Create account |
| `POST /api/auth/login` | Public | Issue JWT |
| `GET /api/auth/me` | JWT | Return current profile |
| `GET/PUT /api/preferences` | JWT | Read/update theme, website language, and AI response language |
| `POST /api/generate` | Optional JWT | Generate summaries and questions |
| `GET/POST /api/questions` | JWT | List/save user-owned content |
| `DELETE /api/questions/:id` | JWT | Delete owned content |
| `GET/POST /api/templates` | JWT | Read/create templates |
| `DELETE /api/templates/:id` | JWT | Delete owned template |
| `GET /api/analytics` | JWT | Read usage statistics |

For exact request and response behavior, follow the implementation in [server/routes/](server/routes/) and the full guide below.

## Documentation

- [Full setup and usage guide](docs/GUIDE.md)
- [Implementation phase checklist](PHASES_CHECKLIST.md)
- [Environment template](.env.example)

## Security Notes

- Do not commit real API keys or production JWT secrets.
- Production deployments must use a strong `JWT_SECRET` and managed database credentials.
- AI keys supplied in the UI are sent for the selected generation request; a server-side key can instead be configured with `AI_API_KEY`.
- URL extraction rejects private, loopback, link-local, multicast, and metadata addresses.

## Contributing

1. Create a branch.
2. Keep changes focused and document public behavior changes.
3. Run targeted tests, `npm test`, `npm run build`, and relevant E2E coverage.
4. Open a pull request with screenshots or reproduction evidence for UI changes.
