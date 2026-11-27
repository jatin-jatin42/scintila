# Scintila

**The L7 WebSocket & GraphQL Subscription Chaos Proxy & Observability Engine**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Protocol](https://img.shields.io/badge/Protocol-RFC%206455%20(WebSocket)-success)](https://datatracker.ietf.org/doc/html/rfc6455)
[![Stack](https://img.shields.io/badge/Stack-Python%20%7C%20FastAPI%20%7C%20Next.js-informational)](#tech-stack)

<p align="center">
  <img src="docs/img/v4/01-live-inspector.png" alt="Scintila Live Stream Inspector" width="100%" />
</p>

---

## Overview

Modern web applications rely heavily on real-time protocols—WebSockets, GraphQL subscriptions, and real-time event streams. Yet debugging and testing real-time pipelines remains primitive:
- Standard HTTP loggers go completely blind the moment an HTTP `101 Switching Protocols` handshake occurs.
- Browser DevTools only display passive frame lists inside a single browser tab, drop logs on page reloads, and provide zero chaos testing capabilities.
- L4 network proxies like Shopify Toxiproxy operate strictly at the TCP packet layer, remaining unaware of RFC 6455 WebSocket frames, message opcodes, or subscription semantics.

**Scintila** is a local L7 `ws://` sidecar proxy built for WebSocket and GraphQL subscription development workflows. It gives engineers full duplex frame observability, PostgreSQL-backed session recording with historical playback + JSON/CSV export, surgical frame-level chaos injection, and heuristic stream diagnostics to investigate connection breakages and latency drift locally.

> **Scope Note:** Scintila is designed as a **local `ws://` development and debugging tool** operating over plain TCP `asyncio` sockets (without upstream `wss://` TLS termination).

---

## Interface & Observability

<table>
  <tr>
    <td width="50%">
      <strong>Live Stream Inspector</strong><br/>
      <sub>Real-time duplex frame timeline, 30s throughput sparkline, and 16-byte Wireshark-style Hex Dump.</sub><br/><br/>
      <img src="docs/img/v4/01-live-inspector.png" alt="Live Stream Inspector" width="100%" />
    </td>
    <td width="50%">
      <strong>Overview Cockpit</strong><br/>
      <sub>Live throughput metrics, active chaos status, and instant proxy ingress topology.</sub><br/><br/>
      <img src="docs/img/v4/02-overview-cockpit.png" alt="Overview Cockpit" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Sessions & Replay</strong><br/>
      <sub>PostgreSQL-backed session recording, historical playback + JSON/CSV export.</sub><br/><br/>
      <img src="docs/img/v4/03-sessions-replay.png" alt="Sessions and Replay" width="100%" />
    </td>
    <td width="50%">
      <strong>Proxy Engine Configuration</strong><br/>
      <sub>Runtime-applied upstream routing, PII masking, and batch spooler tuning.</sub><br/><br/>
      <img src="docs/img/v4/04-proxy-settings.png" alt="Proxy Engine Configuration" width="100%" />
    </td>
  </tr>
</table>

---

## Competitor Comparison

| Capability | Scintila | Shopify Toxiproxy | mitmproxy | Chrome DevTools | Proxyman / Charles |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Operating Layer** | **L7 (WebSocket / Subprotocol)** | L4 (TCP / UDP) | L7 (HTTP / WS) | L7 (WS Passive) | L7 (HTTP / WS) |
| **Deployment Mode** | **Docker Sidecar / Standalone** | Docker Sidecar | Interactive Desktop CLI/TUI | Browser Tab Only | Desktop GUI App |
| **RFC 6455 Frame Inspection** | **Full (FIN, Opcode, Mask, Ext)** | ❌ Raw bytes only | ✅ Yes | ✅ Basic | ✅ Basic |
| **L7 Chaos Injection** | **Surgical (per frame, opcode, payload)** | ❌ (TCP packet level only) | ⚠️ Requires Python scripts | ❌ No | ⚠️ Breakpoints only |
| **Silent Connection Blackhole** | **✅ Yes (Blackhole simulation)** | ⚠️ TCP reset only | ❌ No | ❌ No | ❌ No |
| **GraphQL Subscription Decoders** | **Native (`graphql-transport-ws`)** | ❌ None | ❌ None | ❌ None | ❌ None |
| **Session Recording & Playback** | **✅ Yes (PostgreSQL + JSON/CSV export)** | ❌ No | ⚠️ Flow dump | ❌ No | ⚠️ Export only |
| **Stream Diagnostics** | **Built-in heuristic scanner** | ❌ None | ❌ None | ❌ None | ❌ None |

### Why Existing Tools Fall Short
1. **L4 Proxies (Toxiproxy):** Toxiproxy can inject latency or drop TCP packets, but it cannot differentiate between a heartbeat `ping`, a GraphQL `subscribe` message, and a critical payload. It cannot execute rules like *"Delay the subscription ACK by 1.5s"* or *"Corrupt the JSON payload of event type `orderUpdated`"*.
2. **mitmproxy:** While powerful for manual HTTP/WS debugging, mitmproxy is an interactive desktop/TUI tool with a heavy footprint. It is not designed to sit as a headless sidecar in automated CI/CD pipelines or local Docker Compose stacks.
3. **Browser DevTools:** DevTools offer zero automated chaos testing, cannot simulate silent connection blackholes, and are blind to backend-to-backend WebSockets.

---

## Key Features

### 1. L7 Frame-Level Observability
- Parses RFC 6455 binary and text frames in real time (client-to-server and server-to-client).
- Tracks payload size, frame direction, masking keys, opcodes (`0x1` Text, `0x2` Binary, `0x8` Close, `0x9` Ping, `0xA` Pong), and continuation fragments (`0x0`).
- Built-in subprotocol decoders for `graphql-transport-ws`, `graphql-ws`, and JSON-RPC.

### 2. Surgical Chaos Injection Engine
Inject real-world network failure conditions dynamically via REST API without restarting services:
- **Jitter & Latency:** Add deterministic delay to matching frames to test client backpressure and timeouts.
- **Silent Connection Blackhole (Zombie Connections):** Blackholes packet forwarding silently without closing sockets or sending WS close frames, exposing whether your client-side heartbeat timeouts recover properly.
- **Frame Corruption:** Mutate JSON payloads or flip bytes to test client-side deserialization error handling.
- **Heartbeat Sabotage:** Intercept and drop `Ping` or `Pong` frames to trigger client/server watchdog timeouts.
- **Frame Fragmentation:** Chops large messages into multiple continuation frames (`0x0`) to verify client buffer assembly.

### 3. Session Recording, Playback & Export
- PostgreSQL-backed session recording with an in-memory ring buffer, historical playback UI, and downloadable JSON/CSV export.
- Stores sanitized frame telemetry, timestamps, inter-frame deltas, and decoded JSON structures for offline inspection.

### 4. Heuristic Stream Diagnostics
- Scans recent frame timelines in PostgreSQL and the ring buffer for:
  - Unmasked client frames (RFC 6455 compliance checks).
  - Heartbeat starvation and silence windows.
  - Abnormal close codes (`1006`, protocol errors) and downstream ACK drift.

---

## Architecture

```mermaid
flowchart TD
    Client(["Client Applications (Browser / Mobile / Microservices)"])
    Target(["Target Upstream Server (GraphQL / WebSocket)"])
    
    subgraph ScintilaEngine["SCINTILA L7 PROXY & OBSERVABILITY ENGINE"]
        subgraph ProxyLayer["1. Low-Level Duplex Proxy (asyncio)"]
            HI["Handshake Interceptor (Strips permessage-deflate)"]
            FR["Frame Reader (Unmask & 64-bit SIMD XOR)"]
            FW["Frame Writer (Fresh Cryptographic Re-mask)"]
        end
        
        subgraph ChaosLayer["2. Surgical Chaos Pipeline"]
            DelayAction["Latency Buffer (ms delay + Jitter)"]
            DropAction["Frame Dropper (Regex & Opcode Match)"]
            CorruptAction["Payload Corrupter (Bit-flip Mutator)"]
            ZombieAction["Silent Blackhole (No Close Frame)"]
            HeartbeatAction["Heartbeat Saboteur (Ping/Pong Drop)"]
        end
        
        subgraph ControlLayer["3. FastAPI Control Plane & Storage"]
            REST["REST API (/api/v1/rules, /sessions)"]
            SSE["Real-Time SSE Broadcaster (/stream/events)"]
            Spooler["Batch Spooler (100-batch / 250ms)"]
            DB[("PostgreSQL 16 (session_frames)")]
        end
    end

    subgraph DashboardPlane["4. Next.js 15 Control Dashboard"]
        UIInspector["Live Duplex Stream Inspector"]
        UIChaos["Chaos Studio (Visual Sliders)"]
        UIDeep["GraphQL L7 Deep Payload Inspector"]
        UISessions["Recorded Session Playback"]
    end

    Client <-->|"ws://localhost:8080 (Ingress)"| HI
    HI <--> FR
    FR --> ChaosLayer
    ChaosLayer --> FW
    FW <-->|"ws://localhost:3000 (Target)"| Target

    FR -.->|"Taps Raw Telemetry"| SSE
    FR -.->|"Spools Recorded Frames"| Spooler
    Spooler --> DB
    DB <--> REST

    SSE ==>|"Live SSE Stream"| UIInspector
    REST <==>|"Rules & Sessions CRUD"| DashboardPlane
```

---

## Tech Stack

- **Proxy Engine:** Python `asyncio` low-level `ws://` TCP socket streaming (raw RFC 6455 byte frame parsing and mask manipulation).
- **Control Plane API:** FastAPI (Uvicorn), Pydantic schemas, Server-Sent Events (SSE), zero-auth workspace isolation.
- **Diagnostics:** Built-in heuristic scanner evaluating protocol violations, close codes, and latency drift.
- **Frontend Dashboard:** Next.js 15 (React 19 / App Router / `pnpm`), Tailwind CSS, `@tanstack/react-virtual` frame grid, and 16-byte Hex Dump.
- **Storage:** In-memory circular ring buffer + PostgreSQL 16 (via SQLAlchemy async batch spooler) for persistent session playback and JSON/CSV export.

---

## Configuration & Environment Variables

Copy the provided example environment template to get started:

```bash
cp .env.example .env
```

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `HOST` | `0.0.0.0` | Bind IP for the FastAPI Control Plane API |
| `PORT` | `8000` | Port for the FastAPI Control Plane API |
| `PROXY_PORT` | `8080` | Port for the L7 RFC 6455 Duplex WebSocket Ingress |
| `TARGET_WS_URL` | `ws://localhost:3000` | Real upstream WebSocket / GraphQL server |
| `DATABASE_URL` | `postgresql+asyncpg://...` | PostgreSQL async connection URI |
| `MAX_FRAME_SIZE` | `16777216` (16 MB) | RFC 6455 max payload limit before 1009 drop |
| `MAX_HANDSHAKE_SIZE`| `65536` (64 KB) | HTTP upgrade header limit before 431 drop |
| `MAX_DELAY_QUEUE_SIZE` | `500` | Watermark for delay buffer before applying TCP backpressure |
| `RECORD_ALL_SESSIONS` | `True` | Persist all sessions and frames to PostgreSQL |
| `SPOOLER_BATCH_SIZE` | `100` | Bulk batch size for frame database commits |
| `SPOOLER_FLUSH_INTERVAL_MS` | `250` | Maximum ms interval before flushing frame queue |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Target backend URL for Next.js control plane |

---

## How to Run

### Step 1: Start Infrastructure in Docker (PostgreSQL & Redis)
```bash
docker compose up -d
```
- PostgreSQL container: `postgres-stl` on `localhost:5432`
- Redis container: `redis-stl` on `localhost:6379`

To stop:
```bash
docker compose down
```

### Step 2: Run Application Services in 2 Separate Terminals

#### Terminal 1: Backend Control Plane + WebSocket Proxy
```bash
cd backend && source .venv/bin/activate && uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --timeout-graceful-shutdown 1
```
- Control Plane API: `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs`)
- Ingress WebSocket Proxy: `ws://localhost:8080`
- Real-time SSE Telemetry: `http://localhost:8000/api/v1/stream/events`

#### Terminal 2: Frontend Next.js Dashboard (`pnpm`)
```bash
pnpm --dir frontend dev
```
- Dashboard UI: `http://localhost:3000`
- Live Stream Inspector: `http://localhost:3000/inspector`
- Chaos Studio: `http://localhost:3000/chaos`
- Sessions & Replay: `http://localhost:3000/sessions`
- Settings: `http://localhost:3000/settings`

---

## How to Test

### 1. Run Backend Automated Test Suite (36 Tests)

The backend features full unit and integration test coverage for duplex proxying, chaos injection, backpressure, and batch spooling:

```bash
./backend/.venv/bin/pytest backend/tests/ -v
```

### 2. Verify Frontend Type-Check & Production Build

```bash
pnpm --dir frontend exec tsc --noEmit
pnpm --dir frontend build
```

### 3. Test Live Ingress Traffic with wscat

Connect an interactive WebSocket client to the proxy:

```bash
npx wscat -c ws://localhost:8080
```
Frames sent through this connection appear instantly in the Live Duplex Stream Inspector dashboard at `http://localhost:3000`.

### 4. Inject a Chaos Rule via API

Delay server responses matching a specific GraphQL subscription:

```bash
curl -X POST http://localhost:8000/api/v1/rules \
  -H "Content-Type: application/json" \
  -d '{
    "id": "delay-rule-1",
    "action": "delay",
    "direction": "both",
    "duration_ms": 1500,
    "enabled": true
  }'
```

Toggle rule off:

```bash
curl -X PATCH http://localhost:8000/api/v1/rules/delay-rule-1 \
  -H "Content-Type: application/json" \
  -d '{ "enabled": false }'
```

---

## Project Structure

```text
scintila/
├── backend/
│   ├── app/
│   │   ├── core/              # Config, security redaction, workspace TTL context
│   │   ├── domain/            # Frame, session, rule, and anomaly domain models
│   │   ├── engine/            # Low-level asyncio RFC 6455 proxy, handshake & framing
│   │   ├── interfaces/        # FastAPI REST routers & workspace-scoped SSE broadcaster
│   │   ├── modules/chaos/     # Chaos rule registry, matchers, and fault-injection actions
│   │   ├── providers/storage/ # In-memory ring buffer & PostgreSQL 16 batch spooler
│   │   └── main.py            # FastAPI lifespan, ProxyServer & 3h workspace cleanup
│   └── tests/                 # Unit & integration tests (36 tests)
├── frontend/                  # Next.js 15 + React 19 + pnpm dashboard
│   ├── app/                   # App Router pages (Overview, Inspector, Sessions, Chaos, Diagnostics, Settings)
│   ├── components/            # ResizableSplitPane, ExportDropdown, AppShell
│   ├── features/              # Virtualized frame table, Hex Dump, Chaos Studio, Diagnostics
│   └── providers/             # Global SSE & workspace state provider
├── docs/
│   ├── img/v4/                # Curated UI screenshots
│   └── md/                    # Execution guide & architecture invariants
├── scripts/                   # Standalone WebSocket test subscriber (subscribe.mjs)
├── docker-compose.yml         # PostgreSQL 16 & Redis 7 infrastructure
└── package.json               # Root convenience scripts
```

---

## License

This project is licensed under the [MIT License](LICENSE).
