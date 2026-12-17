# REVTOP Full Guide

This guide covers setup, use, architecture, testing, deployment considerations, and troubleshooting.

## 1. What REVTOP Does

REVTOP is a study-content generator:

1. A student provides text, a web URL, or a `.txt`/`.pdf` document.
2. The backend extracts and validates the source content.
3. The AI service generates a structured summary and selected question types.
4. The React client renders the summary and interactive quiz.
5. Authenticated users can save results, create templates, personalize preferences, and review analytics.

## 2. Prerequisites

| Requirement | Version/check |
| --- | --- |
| Node.js | 18 or newer |
| PostgreSQL | 16 recommended, or Docker Compose |
| Browser | Chrome or Edge recommended for E2E |
| Optional AI key | Gemini, OpenAI, Anthropic, Groq, OpenRouter, DeepSeek, Mistral, xAI, or compatible provider |

## 3. Environment Setup

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Common variables:

| Variable | Purpose |
| --- | --- |
| `PORT` | Express port, default `5000` |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | JWT signing secret; replace in production |
| `CLIENT_ORIGIN` | Allowed frontend origin |
| `AI_PROVIDER` | Provider name or `auto` |
| `AI_API_KEY` | Server-side provider key |
| `AI_MODEL` | Default model override |
| `GEMINI_MODEL` | Gemini-specific model override |
| `AI_CUSTOM_BASE_URL` | OpenAI-compatible provider base URL |

## 4. Database Setup

With Docker:

```bash
docker compose up -d postgres
npx prisma generate
npx prisma migrate dev
```

For an existing PostgreSQL instance, create a database/user, update `DATABASE_URL`, and run the same Prisma commands.

Useful Prisma commands:

```bash
npx prisma migrate status
npx prisma db push
npx prisma studio
```

## 5. Running the App

Development:

```bash
npm run dev:server
npm run dev:client
```

Production-style:

```bash
npm run build
npm start
```

Open `http://localhost:5173` in development or `http://localhost:5000` for the production build.

## 6. Using the Interface

### Generate study content

1. Open **Generate Studio**.
2. Choose text, URL, or document input.
3. Enter at least 20 characters of text, a valid URL, or select `.txt`/`.pdf`.
4. Select one or more question formats.
5. Choose summary length, difficulty, and question count.
6. Optionally choose an AI provider, API key, model, or custom base URL.
7. Select **Generate Questions**.

### Quiz

Open **Practice Quiz** to answer generated MCQs or other supported question types. The quiz shows explanations and a score summary.

### Library

Authenticated users can save generated items, search/filter by keyword, concept, source, difficulty, input type, or question type, and delete owned items.

### Templates

Create and reuse custom prompt templates under **Templates**. Built-in defaults remain available to all users.

### Preferences

Use **Preferences & Stats** to preview themes, change language, toggle the animated background, and review usage analytics.

## 7. Supported AI Providers

The UI supports provider selection and server configuration. Blank API-key settings use the configured server provider or the built-in local fallback where applicable.

| Provider | Typical key/model example |
| --- | --- |
| Gemini | `AIza...`, `gemini-2.5-flash` |
| OpenAI | `sk-...`, `gpt-4o-mini` |
| Anthropic | `sk-ant-...`, Claude model name |
| Groq | `gsk_...`, Llama model name |
| OpenRouter | `sk-or-...`, routed model name |
| DeepSeek | `deepseek-chat` |
| Mistral | `mistral-small-latest` |
| xAI | `xai-...`, Grok model name |
| Custom | OpenAI-compatible base URL and model name |

Keep keys in environment variables or enter them only as transient UI overrides. Never commit a real key.

## 8. Data Model

```mermaid
erDiagram
    USER_PROFILE ||--o| USER_PREFERENCE : has
    USER_PROFILE ||--o{ GENERATED_QUESTION : saves
    USER_PROFILE ||--o{ QUESTION_TEMPLATE : owns
    USER_PROFILE ||--o{ USAGE_ANALYTIC : creates

    USER_PROFILE {
        int id PK
        string username UK
        string password
        string firstName
        string lastName
        datetime joinDate
    }
    USER_PREFERENCE {
        int userId PK
        string theme
        string language
        int ferrisDivisions
    }
    GENERATED_QUESTION {
        int id PK
        int userId FK
        string questionType
        string difficulty
        string inputType
        jsonb payload
    }
    QUESTION_TEMPLATE {
        int id PK
        int userId FK
        string templateName
        text templateText
    }
    USAGE_ANALYTIC {
        int id PK
        int userId FK
        string action
        jsonb metadata
    }
```

## 9. Testing

| Command | Covers |
| --- | --- |
| `npm run test:server` | Server unit/integration behavior |
| `npm run test:client` | React components and interactions |
| `npm test` | Server and React suites |
| `npm run test:e2e` | Live Express, Vite, PostgreSQL, and Chromium workflows |
| `npm run build` | Production Vite build |

For UI work, include at least the targeted component test and a desktop/mobile browser check.

## 10. Troubleshooting

### API reports unreachable or disconnected

- Confirm `npm run dev:server` or `npm start` is running.
- Check `DATABASE_URL`.
- Confirm PostgreSQL is listening on port 5432.
- Open `/api/health`.

### PostgreSQL port is already allocated

An existing container or local PostgreSQL service may already own port 5432. Inspect the existing service and reuse it if it is configured with REVTOP's database credentials.

### AI generation fails

- Confirm the provider and API key match.
- Verify the model name.
- For custom providers, confirm the base URL is OpenAI-compatible.
- Inspect the server terminal for provider or validation errors.
- If no provider key is configured, verify whether the expected local fallback behavior applies.

### Client cannot reach API

- Verify Vite's `/api` proxy configuration.
- Confirm `CLIENT_ORIGIN` and CORS settings.
- In development, use `http://localhost:5173`.

### Migrations fail

Run:

```bash
npx prisma migrate status
npx prisma generate
```

Resolve database connectivity or migration drift before retrying.
