# LandBid

**A land marketplace with live auctions.** Sellers list plots of land, an admin
approves them, and buyers bid against each other in real time until the
auction closes automatically and the land is marked sold.

Built with **FastAPI**, **PostgreSQL**, **SQLAlchemy 2**, **Alembic**,
**WebSockets** and **React (Vite)**.

### Highlights

- **Correct under concurrency.** Two buyers bidding at the same moment cannot
  both win: each bid locks the auction row with `SELECT … FOR UPDATE`.
- **Live updates.** Every accepted bid and the final result are pushed to all
  viewers over a WebSocket, with automatic reconnects.
- **Secure sessions.** Short-lived JWT access tokens held in memory, plus
  rotating refresh tokens in an `httpOnly` cookie, with reuse detection and
  server-side logout. Passwords are hashed with Argon2.

---

## Features

| Role | Can do |
| --- | --- |
| **Visitor** | Browse approved land and open auctions; watch any auction live |
| **Buyer** | Bid on live auctions (one-click minimum bid or a custom amount) |
| **Seller** | Create listings, see their review status, start an auction on approved land |
| **Admin** | Review pending listings and approve or reject them; close ended auctions |

The life of a listing:

```mermaid
flowchart LR
    A["Seller creates listing"] --> B["pending_review"]
    B -->|"admin approves"| C["active (shown publicly)"]
    B -->|"admin rejects"| R["rejected"]
    C -->|"seller starts auction"| D["under_auction"]
    D -->|"ends with bids"| E["sold"]
    D -->|"ends with no bids"| C
```

## Architecture

```mermaid
flowchart LR
    Browser["React app (Vite, port 5173)"]
    API["FastAPI (port 8000)"]
    DB["PostgreSQL (port 5433)"]
    Job["Background job, every 30 s"]
    Browser -->|"HTTP /api"| API
    Browser -->|"WebSocket: live auction"| API
    API --> DB
    Job -->|"closes ended auctions"| DB
    Job -->|"sends closed message"| API
```

In development the Vite dev server proxies `/api` (including the WebSocket) to
FastAPI, so the browser sees a single origin and no CORS setup is needed.

```
backend/
  app/
    models/      SQLAlchemy tables: users, properties, auctions, bids, refresh_tokens
    schemas/     Pydantic request/response models (validation)
    services/    Business rules: listings, auctions, bidding, tokens
    routes/      FastAPI endpoints (thin: call a service, return the result)
    security/    Argon2 passwords, JWTs, role checks
    live.py      WebSocket rooms per auction
    jobs.py      Background job that closes ended auctions
  migrations/    Alembic migrations
  scripts/       set_password.py (reset an account's password)
frontend/
  src/
    pages/       Listings, auctions, live auction, seller and admin pages
    auth/        Login state, session restore, role-protected routes
    api.js       Fetch wrapper with automatic token refresh
    auction.js   Countdown, auction phases, WebSocket hook
```

## Key design decisions

**Bidding with row locks** —
[`bid_service.py`](backend/app/services/bid_service.py).
Placing a bid reads the auction with `SELECT … FOR UPDATE`, checks that it is
live and that the amount beats `current bid + minimum increment`, then saves the
bid and the new highest bid in one transaction. A second bid arriving at the
same instant waits for the lock and is then checked against the *new* price, so
only one of two equal bids is accepted. Tested by firing two bids concurrently.

**Money as whole paise** — prices are `BIGINT` paise (₹1 = 100 paise), never
floats, so there are no rounding errors. The UI converts to and from rupees.

**Auction closing** — [`jobs.py`](backend/app/jobs.py),
[`auction_service.py`](backend/app/services/auction_service.py).
Whether an auction is *live* is derived from `start_time`/`end_time`, so nothing
has to flip it on time. A background task closes ended auctions every 30 seconds
using `FOR UPDATE SKIP LOCKED`, so it never waits on a row a bidder is holding
and is safe to run in several workers.

**Live updates** — [`live.py`](backend/app/live.py).
Bids are placed over HTTP (one code path with validation and locking); the
WebSocket only *pushes* updates. New viewers get a snapshot first. The rooms
live in process memory, which suits a single server process; scaling out would
add Redis pub/sub or PostgreSQL `LISTEN/NOTIFY` between processes.

**Sessions and tokens** —
[`token_service.py`](backend/app/services/token_service.py),
[`api.js`](frontend/src/api.js).
- Access token: JWT, 15 minutes, kept only in memory (not `localStorage`).
- Refresh token: random 256-bit value in an `httpOnly`, `SameSite=Strict`
  cookie limited to `/api/auth`; the database stores only its SHA-256 hash.
- Every refresh **rotates** the token. Presenting an already-used token revokes
  the whole session (likely theft). Logout revokes it on the server.
- The frontend refreshes silently on a `401` and allows only one refresh at a
  time, within a tab and across tabs (Web Locks API).

**Validation in both places** — the React forms mirror the backend limits for
quick feedback, but the backend (Pydantic schemas, database `CHECK`
constraints and role checks on every endpoint) is the source of truth.

## Running it locally

### Requirements

- Python 3.13
- Node.js 24
- PostgreSQL (the examples use port **5433**)

### 1. Database

Create an empty database, for example in `psql`:

```sql
CREATE DATABASE landbid;
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install --no-cache-dir -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` with your database password and a random `JWT_SECRET`,
then create the tables and start the API:

```powershell
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

The API runs at <http://127.0.0.1:8000>, with interactive docs at
<http://127.0.0.1:8000/docs>.

### 3. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

### 4. Create an admin

Sign-up only offers *buyer* and *seller*. To make an admin, register an account
and change its role in the database:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

To reset any account's password (typed at a hidden prompt):

```powershell
cd backend
.venv\Scripts\python.exe -m scripts.set_password you@example.com
```

## API overview

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | anyone | Create a buyer or seller account |
| POST | `/api/auth/login` | anyone | Access token + refresh cookie |
| POST | `/api/auth/refresh` | cookie | New access token, rotated refresh cookie |
| POST | `/api/auth/logout` | cookie | Revoke the session |
| GET | `/api/auth/me` | logged in | Current user |
| GET | `/api/properties` | anyone | Approved listings |
| GET | `/api/properties/{id}` | anyone | One approved listing |
| POST | `/api/properties` | seller | Create a listing (pending review) |
| GET | `/api/properties/mine` | seller | Own listings with status |
| GET | `/api/admin/properties/pending` | admin | Listings waiting for review |
| PATCH | `/api/admin/properties/{id}/review` | admin | Approve or reject |
| POST | `/api/admin/auctions/{id}/close` | admin | Close an ended auction now |
| POST | `/api/auctions` | seller | Start an auction on approved land |
| GET | `/api/auctions` | anyone | Open auctions, ending soonest first |
| GET | `/api/auctions/{id}` | anyone | One auction with its land |
| POST | `/api/auctions/{id}/bids` | buyer | Place a bid |
| GET | `/api/auctions/{id}/bids` | anyone | Bid history, highest first |
| WS | `/api/auctions/{id}/live` | anyone | Live snapshot, bids and result |

Full request and response schemas are in the Swagger UI at `/docs`.

## What I would add next

- Automated tests (pytest with a test database) and CI on every push
- Image uploads for listings and a map view
- Anti-sniping: extend an auction by a few minutes when a bid lands at the end
- Redis or `LISTEN/NOTIFY` so live updates work across several server processes
- Cleanup of expired refresh tokens
