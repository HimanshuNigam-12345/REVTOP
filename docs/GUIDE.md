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
| `DATABASE_URL` | PostgreSQL application connection; use Neon pooled URL for hosted runtime |
| `DATABASE_URL_UNPOOLED` | Direct PostgreSQL URL used by Prisma migrations; for local PostgreSQL this can match `DATABASE_URL` |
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

For an existing PostgreSQL instance, create a database/user, update both database URLs, and run the same Prisma commands. For Neon, the app uses the pooled `DATABASE_URL`; Prisma migration commands use the direct `DATABASE_URL_UNPOOLED`.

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

Open `http://localhost:5173/` in development or `http://localhost:5000/` for the production build to view the public landing page. The study workspace is available at `/app` on either host.

## 6. Using the Interface

The standalone landing page at `/` introduces REVTOP. Select **Start studying** to open the study workspace at `/app`. The workspace opens directly in **Generate Studio**.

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

Use **Preferences & Stats** to preview themes, change the website language independently from the language used for generated summaries and questions, toggle the animated background, and review usage analytics. For existing accounts, response language starts with the current website language and can then be changed separately.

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
        string responseLanguage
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

## 11. Free Hosted Deployment

The repository includes a Render Blueprint in `render.yaml`. It runs the Express API and built React client as one Node web service, with Neon as the hosted PostgreSQL database.

### Why Render + Neon

- **Render Free web service:** Simple GitHub-connected deployment and automatic HTTPS. Free services spin down after 15 minutes without inbound traffic and can take about a minute to wake up. The free instance also has 512 MB RAM and a monthly workspace allowance of 750 free instance hours. This is suitable for a portfolio/demo, not production uptime.
- **Neon Free database:** Permanent free tier with no credit card required, 100 CU-hours per project/month, 1 GB storage per project, and scale-to-zero after 5 minutes idle. Check the [current Neon plan limits](https://neon.com/docs/introduction/plans) before deploying.
- **No paid AI dependency:** The Blueprint sets `AI_PROVIDER=local`, so quiz generation works without spending on an AI API. Configure an AI provider and key in Render if desired.

These are free tiers with limits that providers may change. The Render free web service is not suitable for production workloads; review [Render's free-instance limits](https://render.com/docs/free) before sharing the app widely.

### Deploy

1. Sign up for [Neon](https://console.neon.tech/app/projects) and create a free PostgreSQL project. Pick AWS Ohio (`aws-us-east-2`) to keep it near the Render service.
2. From the Neon dashboard, copy both connection strings for the default database/user. Set `DATABASE_URL` to the **pooled** URL (hostname includes `-pooler`) for the app. Set `DATABASE_URL_UNPOOLED` to the direct URL for Prisma migrations. Keep `sslmode=require` in both; do not paste them into source files or commit them.
3. Sign in to [Render](https://dashboard.render.com), select **New → Blueprint**, and connect the `HimanshuNigam-12345/REVTOP` GitHub repository on the `main` branch.
4. Render reads `render.yaml`. When prompted, provide both Neon connection strings for `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Keep the generated `JWT_SECRET` value private.
5. Start the deployment. The build installs dependencies, generates Prisma Client, and builds the Vite app. On service start, `prisma migrate deploy` applies the checked-in migrations before Express starts.
6. Open the Render service URL and visit `/api/health`. A healthy deployment reports `"status":"ok"` and `"database":"connected"`.

### Configure an AI provider (optional)

The default Blueprint uses the local generator, so deployed generation works without an API key. To use a hosted AI provider, add `AI_PROVIDER` and `AI_API_KEY` as Render environment variables. Keep credentials in Render's environment settings only. Supported providers and options are listed in `.env.example`.

### Limitations and maintenance

- The first request after inactivity may take around a minute while Render wakes the service. Neon may also need to resume its database compute after inactivity.
- Free Render web services have ephemeral filesystems; REVTOP stores user data in PostgreSQL, not local disk.
- Monitor Render's included monthly instance hours and bandwidth, and Neon's compute, storage, and data-transfer limits.
- Free tiers are for demos and hobby usage. Back up important data and move to paid plans for production needs and reliability.

### Troubleshooting deployment

- **Build fails at Prisma:** Check that the Render build log completed `npx prisma generate`; the Blueprint explicitly installs dev dependencies because Prisma CLI is a development dependency.
- **Migrations or health check fail:** Verify `DATABASE_URL` is the Neon pooled URL and `DATABASE_URL_UNPOOLED` is the direct URL; both should include `sslmode=require` and point at the intended database.
- **Requests take a long time initially:** This is expected after a free Render service spins down or Neon suspends idle compute.
- **Frontend loads but API is unavailable:** Check Render logs and the `/api/health` response before changing CORS settings; the deployed frontend and API are served from the same origin.
