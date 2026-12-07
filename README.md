# Northstar — AI Equity Research

A responsive stock research dashboard with a 300-symbol US large-cap universe, a FastAPI data and portfolio service, PostgreSQL-compatible persistence, authenticated user endpoints, and an auditable backtest API.

> **Market-data notice:** The dashboard starts with clearly labeled illustrative demo values. The API can refresh data from Yahoo Finance through the unofficial `yfinance` library; it is neither an official Yahoo Finance API nor a guaranteed real-time feed. Verify Yahoo Finance terms and availability before deployment. This app is educational software, not investment advice.

## What is included

- **Next.js / React / TypeScript dashboard:** responsive market overview, a server-side Yahoo Finance chart proxy for daily quote snapshots, ranked-stock filters and search, saved-watchlist controls, portfolio risk-profile controls, interactive portfolio/benchmark chart, account screens, and research routes for stocks, news, alerts, and the calendar.
- **FastAPI backend:** stock universe and details, factor rankings, portfolio generation, backtest metrics/equity curve, user registration and bearer-token login, saved watchlists/portfolios, and alert APIs.
- **300-symbol universe:** company metadata and current prices are populated from Yahoo Finance during refresh; missing fields are returned as unavailable and listed in `estimated_fields`, never fabricated.
- **Factor ranking:** normalized revenue/earnings growth, margins, cash flow, ROE, debt, valuation, momentum, moving-average/RSI technical signals, analyst ratings, beta, and a volatility-normalized historical-return factor. Missing factors use a neutral score and are explicitly enumerated as estimated.
- **Backtests:** adjusted daily prices, equally weighted buy-and-hold portfolio, S&P 500 (`SPY`), Nasdaq (`QQQ`) or Dow (`DIA`) proxy, CAGR, total return, drawdown, annualized volatility, Sharpe ratio, yearly returns and an equity curve.
- **Relational schema:** `backend/app/models.py` is the SQLAlchemy schema; `backend/schema.sql` is a PostgreSQL reference schema.

## Run locally

### Frontend

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without an API configured the dashboard runs in illustrative demo mode.

### API

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
uvicorn app.main:app --app-dir backend --reload --port 8000
```

Interactive API documentation is available at [http://localhost:8000/docs](http://localhost:8000/docs). The default database is a local SQLite file; set `DATABASE_URL` to a PostgreSQL URL for deployment. On first startup, the service creates the tables and seeds the 300 supported symbols.

Run the focused checks from the repository root with:

```bash
npm run typecheck
npm run lint
npm run build
PYTHONPATH=backend python -m unittest discover -s backend/tests -v
```

Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` before starting Next.js if you want to show refreshed rankings in the dashboard. Configure `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, `CORS_ORIGINS`, and a separate `YAHOO_REFRESH_KEY` in the backend environment. Do not use the example secrets in production.

## API endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | Health check |
| `GET` | `/api/v1/stocks` | Search/filter the 300-symbol universe |
| `GET` | `/api/v1/stocks/{symbol}` | Yahoo Finance detail, daily prices and factor breakdown |
| `GET` | `/api/v1/rankings?limit=25` | Latest persisted multi-factor rankings |
| `GET` | `/api/v1/news` | Yahoo Finance market or symbol news |
| `POST` | `/api/v1/admin/refresh` | Refresh the universe; requires `X-Refresh-Key` |
| `POST` | `/api/v1/portfolios/generate` | Risk-profile portfolio from refreshed rankings |
| `POST` | `/api/v1/backtests/run` | Backtest custom symbols or generated profile |
| `GET` | `/api/v1/backtests` | Read saved backtests for the authenticated account |
| `POST` | `/api/v1/auth/register` | Register account |
| `POST` | `/api/v1/auth/token` | Exchange email/password for bearer token |
| `GET` | `/api/v1/auth/me` | Current authenticated account |
| `GET`, `POST` | `/api/v1/watchlists` | Read or save a watchlist |
| `GET`, `POST` | `/api/v1/portfolios` | Read or save a portfolio |
| `GET`, `POST` | `/api/v1/alerts` | Read or create a price/rank threshold alert |

Protected endpoints expect `Authorization: Bearer <access_token>`. Passwords are hashed with Argon2. `POST /api/v1/auth/token` accepts JSON (`{"email":"...","password":"..."}`). The browser keeps the access token in memory only; a page reload requires signing in again.

### Daily data refresh

Create a long random `YAHOO_REFRESH_KEY` and call this endpoint from a trusted scheduler (Railway cron, GitHub Actions with protected secrets, or equivalent):

```bash
curl -X POST http://localhost:8000/api/v1/admin/refresh \
  -H "X-Refresh-Key: $YAHOO_REFRESH_KEY"
```

The refresh is a batch of provider requests and can be rate-limited or take several minutes. Its response reports updated symbols and failures; an unsuccessful quote remains unavailable/stale rather than being replaced with a made-up value. Set `REDIS_URL` to enable the shared 15-minute quote cache; when unset or unavailable, the service uses a process-local cache.

## Deploy for a persistent public URL

The simplest full setup is **Vercel (website) + Railway (API and PostgreSQL)**. The URL only becomes public after you push this code to GitHub and connect the services to your hosting accounts.

### 1. Push the app to GitHub

From the repository folder, commit and push the new files to the GitHub repository:

```bash
git add .
git commit -m "Build Northstar stock research platform"
git push origin main
```

### 2. Deploy the API and database on Railway

1. In Railway, create a project from the GitHub repository and add a **PostgreSQL** service.
2. In the API service settings, set its **Root Directory** to `/backend` and its **Start Command** to:

   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```

3. Add these environment variables to the API service:

   ```text
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   JWT_SECRET=<a random secret with at least 32 characters>
   JWT_EXPIRY_MINUTES=60
   CORS_ORIGINS=http://localhost:3000
   YAHOO_REFRESH_KEY=<a separate random secret>
   ```

   In the Railway variable reference, use the actual name of your PostgreSQL service in place of `Postgres`. You can generate secrets locally with `openssl rand -hex 32`. The API accepts Railway's `postgres://`/`postgresql://` URL schemes.

4. Generate a Railway public domain for the API, then test `https://YOUR-API-DOMAIN/api/v1/health`. Its interactive docs are at `/docs`.

### 3. Deploy the website on Vercel

1. Import the same GitHub repository into Vercel. Keep the **Root Directory** at the repository root.
2. Add this environment variable in Vercel's project settings:

   ```text
   NEXT_PUBLIC_API_BASE_URL=https://YOUR-API-DOMAIN/api/v1
   ```

3. Deploy the project. Vercel will give you a persistent `https://YOUR-PROJECT.vercel.app` address.
4. Copy that Vercel URL into Railway's `CORS_ORIGINS`, replacing the localhost value, then redeploy the API.

### 4. Populate market data

After deployment, call the refresh endpoint from a trusted terminal, substituting your API domain and the `YAHOO_REFRESH_KEY` you configured:

```bash
curl -X POST https://YOUR-API-DOMAIN/api/v1/admin/refresh \
  -H "X-Refresh-Key: YOUR-YAHOO-REFRESH-KEY"
```

The batch can take several minutes or be rate-limited by Yahoo Finance. Check the response's `updated` and `failed` counts. Schedule a daily call with Railway cron or another trusted scheduler, and keep the refresh key secret. The service can use an optional Redis service through `REDIS_URL`.

The **website URL is persistent**, but live data depends on the API being deployed, refresh succeeding, and Yahoo Finance continuing to allow requests. Some dashboard cards (index quotes, portfolio history, news/calendar examples) remain labeled illustrative; the research/API pages have the provider-backed data integrations.

### Before public launch

Use reviewed, versioned database migrations before upgrading a live database. `create_all()` is only for first-run/local setup, not schema evolution. Schedule refreshes conservatively, monitor provider failures and API latency, and rotate secrets. Refresh coordination is process-local; add shared coordination before running multiple refresh workers. This baseline does not provide password recovery, email verification, rate limiting, alert evaluation/delivery, or a licensed economic calendar. Review provider licensing and application security before relying on or commercializing the service.

## Limitations

The dashboard's initial rankings, portfolio curve, news, calendar, and example company data are illustrative. With the quote proxy available, supported quote cards can show Yahoo Finance daily snapshots. The visible controls do not place orders or send real alerts. Alert rules are stored but no evaluator or delivery channel is included. Connect a configured API and add a licensed economic-calendar feed before treating these views as live. The API's estimated factor values are neutral placeholders and are returned with the factor names in `estimated_factors`; they are not estimates of company fundamentals. Historical backtests are not forecasts and currently exclude fees, taxes, slippage and rebalancing.

The Next.js quote route `/api/market/quotes?symbols=AAPL,MSFT` provides cached Yahoo Finance daily quote snapshots without the FastAPI service; it is capped at 30 symbols per request (5 for a one-year chart). Yahoo Finance can rate-limit this unofficial provider endpoint. Company fundamentals, multi-factor scores, 300-stock coverage, persistent account storage, portfolio generation and backtesting still require the FastAPI service and its database.