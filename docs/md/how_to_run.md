# Scintila Execution & Run Guide

Scintila runs as an infrastructure-backed dual service:
- **Databases in Docker**: PostgreSQL (`postgres-stl`) and Redis (`redis-stl`).
- **Application Services in Local Terminals**: Backend and Frontend run directly so you can see live logs and hot-reload code in real-time.

```
Terminal 1 (Backend & Proxy)                     Terminal 2 (Frontend UI)
       :8000 & :8080                                      :3000
             │                                              │
             ▼                                              ▼
┌──────────────────────────┐                   ┌──────────────────────────┐
│  FastAPI Control Plane   │◄────[SSE / API]───│  Next.js Dashboard       │
│  Ingress WS Proxy :8080  │                   │  Live Inspector          │
└────────────┬─────────────┘                   └──────────────────────────┘
             │
             ▼
┌────────────────────────────────────────────────────────┐
│  Docker Infrastructure                                 │
│  - postgres-stl    (PostgreSQL 16 :5432)                    │
│  - redis-stl (Redis 7        :6379)                    │
└────────────────────────────────────────────────────────┘
```

---

## 1. Docker Infrastructure Commands (DB & Redis)

Start PostgreSQL and Redis in the background:
```bash
docker compose up -d
```

Stop PostgreSQL and Redis:
```bash
docker compose down
```

Check running infrastructure:
```bash
docker compose ps
```
Containers started:
- `postgres-stl` -> PostgreSQL 16 on `localhost:5432`
- `redis-stl` -> Redis 7 on `localhost:6379`

---

## 2. Terminal Commands (Run in 2 Separate Terminals)

### Terminal 1: Backend Control Plane & WebSocket Proxy
Runs FastAPI (port `8000`), Ingress WebSocket Proxy (port `8080`), and prints all live connection, handshake, frame ingestion, and chaos logs:

```bash
cd backend && source .venv/bin/activate && uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --timeout-graceful-shutdown 1
```
*(Or from the repository root: `pnpm run dev:backend`)*

- **REST API & Swagger Docs:** `http://localhost:8000/docs`
- **Ingress Proxy Port:** `ws://localhost:8080`
- **Live Logs:** Shows all HTTP queries, RFC 6455 frame parsing, and chaos actions.

---

### Terminal 2: Frontend Next.js Dashboard
Runs the Next.js development server with hot-reload and real-time streaming using `pnpm`:

```bash
pnpm --dir frontend dev
```
*(Or from the repository root: `pnpm dev`)*

- **Dashboard UI:** `http://localhost:3000`
- **Live Stream Inspector:** `http://localhost:3000/inspector`
- **Chaos Injection Studio:** `http://localhost:3000/chaos`
- **Historical Sessions & Replay:** `http://localhost:3000/sessions`
- **Settings:** `http://localhost:3000/settings`

---

## 3. Connecting to Scintila

### Step A: Configure Target Upstream
Open **`http://localhost:3000/settings`** and set **Target Upstream WebSocket URL**:
- For local services on Mac: `ws://localhost:1032/intgr8/subscriptions` (or your backend's WebSocket port).
- Set **Automatic Session Recording** to `ACTIVE`.
- Click **Save Changes** (committed to PostgreSQL and updated in the proxy runtime).

### Step B: Connect a Client to Scintila
Connect your client (or `wscat`) to Scintila's proxy ingress (`:8080`):

```bash
npx wscat -c ws://localhost:8080/intgr8/subscriptions -s graphql-transport-ws
```

Send connection init:
```json
{"type":"connection_init","payload":{}}
```

Subscribe:
```json
{"id":"1","type":"subscribe","payload":{"query":"subscription { listenAllNotifyEvent { eventType data } }"}}
```

---

## 4. Inspecting PostgreSQL & Redis Directly

### PostgreSQL (`postgres-stl`):
```bash
# Query active system settings
docker exec -i postgres-stl psql -U postgres -d scintila -c "SELECT key, value FROM system_settings;"

# Query persisted chaos rules
docker exec -i postgres-stl psql -U postgres -d scintila -c "SELECT id, action, duration_ms, enabled FROM chaos_rules;"

# Query recorded sessions
docker exec -i postgres-stl psql -U postgres -d scintila -c "SELECT id, status, frames_c2s, frames_s2c, bytes_transferred FROM sessions;"

# Open interactive psql shell
docker exec -it postgres-stl psql -U postgres -d scintila
```

### Redis (`redis-stl`):
```bash
# Ping Redis
docker exec -i redis-stl redis-cli ping

# Monitor live Redis commands
docker exec -it redis-stl redis-cli monitor
```

---

## 5. Running Automated Tests

```bash
# Run backend pytest suite (36 tests)
./backend/.venv/bin/pytest backend/tests/ -v

# Frontend type-check & production build
pnpm --dir frontend exec tsc --noEmit
pnpm --dir frontend build
```

---

## Quick Cheatsheet (Copy & Paste)

```bash
# 1. Start databases (PostgreSQL & Redis)
docker compose up -d

# 2. Stop databases
docker compose down

# 3. Terminal 1: Run Backend API & WebSocket Proxy (:8000, :8080)
cd backend && source .venv/bin/activate && uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --timeout-graceful-shutdown 1

# 4. Terminal 2: Run Frontend UI (:3000)
pnpm --dir frontend dev

# 5. Connect test WebSocket subscriber to proxy (zero dependencies)
node scripts/subscribe.mjs
# Or with pnpm shortcut:
# pnpm subscribe

# 6. Check database settings
docker exec -i postgres-stl psql -U postgres -d scintila -c "SELECT key, value FROM system_settings WHERE key = 'target_ws_url';"

# 7. Check redis health
docker exec -i redis-stl redis-cli ping
```
