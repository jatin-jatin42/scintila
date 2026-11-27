# Scintila: Project Context, Architecture Invariants & Agent Guidelines

> **Purpose of this Document:**  
> This file acts as the single source of truth for all human contributors and AI agents working on Scintila. It preserves long-term context, operational rules, architectural invariants, roadmap progression, and task execution standards.

---

## 1. Project Vision & Mission

**Scintila** is an L7 WebSocket & GraphQL Subscription Chaos Proxy and Observability Engine.

The primary goal is to provide engineering teams with a tool to:
1. Observe, inspect, and diff duplex RFC 6455 WebSocket frames and GraphQL subscription lifecycles.
2. Inject surgical chaos (latency, dropped frames, bit corruption, continuation fragmentation, and silent connection blackholes).
3. PostgreSQL-backed session recording, historical playback + JSON/CSV export.
4. Run an integrated **LangGraph AI Agent** that ingests real-time stream metrics to diagnose anomalies, reconnection loops, and latency degradation autonomously.

---

## 2. Hard Architectural Invariants (Non-Negotiable Rules)

When generating code, designing components, or refactoring, all agents and contributors **must adhere strictly** to the following principles:

### Invariant 1: Low-Level Frame Processing vs. High-Level Abstraction
* **NEVER** use FastAPI's `@app.websocket` or Starlette's high-level `WebSocket` class for the proxy pipe.
* *Why:* Starlette/Uvicorn automatically abstracts away RFC 6455 frames. It swallows Ping (`0x9`) and Pong (`0xA`) heartbeats, merges continuation frames (`0x0`), and hides raw masking keys and close codes.
* *Rule:* The core proxy engine **must** be implemented via low-level Python `asyncio.start_server` reading raw TCP byte streams and parsing/emitting RFC 6455 frames directly. FastAPI is reserved exclusively for the Control Plane (REST API, SSE stream, configuration, and LangGraph integration).

### Invariant 2: RFC 6455 Masking Compliance
* **Client-to-Server:** Frames sent by clients **must** be masked using a 32-bit (4-byte) random masking key. The proxy must XOR-unmask frames for internal inspection/mutation and re-mask with a fresh key before forwarding to the upstream target.
* **Server-to-Client:** Frames sent by the server **must not** be masked.
* Any violation of this rule causes upstream or downstream WebSocket parsers to reject connections with protocol error code `1002`.

### Invariant 3: Clean Separation of Layers
* `engine/`: Zero dependencies on FastAPI or Next.js. Pure `asyncio` bidirectional byte streaming and RFC 6455 framing.
* `chaos/`: Pluggable middleware pipeline with bounded buffers to prevent memory leaks during artificial latency injection.
* `api/`: FastAPI routers exposing control endpoints (`/api/rules`, `/api/sessions`, `/api/replay`) and SSE streaming (`/api/events`).
* `intelligent/`: LangGraph state machine, nodes, and tools for stream telemetry evaluation.
* `frontend/`: Next.js App Router SPA/dashboard consuming FastAPI endpoints and SSE streams.

### Invariant 4: Code Quality & Repository Rules
* **No buzzwords:** Avoid buzzwords (such as "enterprise-grade") in comments, commit messages, documentation, and PRs.
* **Test Isolation:** All test files must reside strictly inside test folders (e.g., `backend/tests/unit/`, `backend/tests/integration/`, `frontend/__tests__/`). Never scatter test files inside production directories.
* **Direct Tool Calls:** All code modifications must be performed via direct tool edits, not via generated mutating scripts.
* **No Git Push:** Never execute or propose `git push`.
* **Database Commands:** If PostgreSQL is introduced, all queries and migrations must execute via `docker exec -i <container_name> psql`.

---

## 3. Technology Stack Breakdown & Rationale

```
┌─────────────────────────────────────────────────────────────┐
│                       Frontend Layer                        │
│   Next.js 15+ (App Router) · React 19 · Tailwind CSS        │
│   - Virtualized frame timeline (@tanstack/react-virtual)     │
│   - Live SSE connection for incoming frame telemetry        │
│   - Interactive Chaos Studio & LangGraph Insight Console    │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP / SSE / WebSocket
┌──────────────────────────────▼──────────────────────────────┐
│                    Control Plane Layer                      │
│   FastAPI · Uvicorn · Pydantic v2                           │
│   - Rule Management & Dynamic Chaos Pipeline configuration  │
│   - Session persistence (PostgreSQL 16 + In-memory RingBuffer) │
│   - SSE broadcaster for frame telemetry                     │
└──────────────────────────────┬──────────────────────────────┘
                               │ In-memory State / Queue
┌──────────────────────────────▼──────────────────────────────┐
│                  Intelligent Layer (AI)                     │
│   LangGraph · LangChain · Python 3.11+                      │
│   - Stream State Graph (Ingest -> Analyze -> Hypothesize)   │
│   - Reconnect loop & heartbeat drift diagnostics            │
│   - Automated chaos impact assessment reports               │
└──────────────────────────────┬──────────────────────────────┘
                               │ Event Interceptor Hook
┌──────────────────────────────▼──────────────────────────────┐
│                  Core Proxy Engine Layer                    │
│   Python `asyncio` Raw Socket Streaming                     │
│   - RFC 6455 Byte Framing & Mask/Unmask bitwise logic       │
│   - Subprotocol parsers (graphql-transport-ws, JSON-RPC)    │
│   - Low-overhead backpressure buffer management             │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Phased Development Roadmap

### Phase 1: Core Duplex RFC 6455 Proxy Engine
- [ ] Implement `asyncio` TCP server that intercepts HTTP `101 Switching Protocols` handshakes.
- [ ] Implement raw RFC 6455 frame parser:
  - Header decoding: FIN bit, RSVP1-3, Opcode (`0x0` to `0xA`), Mask bit, Payload length (7-bit, 16-bit extended, 64-bit extended).
  - Masking key extraction and XOR payload transformation.
- [ ] Implement zero-corruption transparent bidirectional forwarding.
- [ ] Add unit test suite in `backend/tests/engine/` using a mock WebSocket client and echo server.

### Phase 2: Observability & Control Plane
- [ ] In-memory ring buffer (default: 10,000 frames) with monotonic timestamps, frame size, direction, and opcode indexing.
- [ ] Subprotocol parser for `graphql-transport-ws` (`connection_init`, `subscribe`, `next`, `error`, `complete`).
- [ ] FastAPI REST API for session querying and control:
  - `GET /api/frames`: Paginated frame query with search filters.
  - `GET /api/events`: Server-Sent Events (SSE) live frame stream.
- [x] PostgreSQL session recording, playback, and JSON/CSV export.

### Phase 3: Chaos Injection Pipeline
- [ ] Interception pipeline with rule matching (by direction, opcode, JSONPath filter on payload).
- [ ] **Chaos Action 1 (Latency):** Delay frame transmission with backpressure management.
- [ ] **Chaos Action 2 (Silent TCP Half-Open Drop):** Stop forwarding without sending TCP `FIN` or WS `Close` (`1006`), simulating dead radio/lost connection.
- [ ] **Chaos Action 3 (Frame Dropper):** Silently omit matching frames.
- [ ] **Chaos Action 4 (Frame Corrupter):** Invalidate JSON payload structure or flip bytes to test client deserialization error handling.
- [ ] **Chaos Action 5 (Heartbeat Saboteur):** Drop Ping (`0x9`) or Pong (`0xA`) frames to trigger watchdog timeouts.
- [ ] **Chaos Action 6 (Continuation Splitter):** Fragment a single text message into multiple continuation (`0x0`) frames.

### Phase 4: Next.js Frontend Dashboard (`pnpm`)
- [x] Real-time duplex frame timeline with virtualized scrolling (`@tanstack/react-virtual`) & lockstep CSS Grid alignment.
- [x] Resizable VS Code-style split panes (`ResizableSplitPane`), live throughput sparkline, and Wireshark-style 16-byte Hex Dump.
- [x] Zero-auth multi-tenant Workspaces (`workspaces` table, 18h sliding inactivity TTL, 3h background cleanup).
- [x] Configurable DB-backed Client Presets (`/api/v1/presets`), Top-7 Input History (`/api/v1/history`), and JSON/CSV export (`/api/v1/sessions/{id}/export`).
- [x] Chaos Studio, Diagnostics, and Settings with interactive sub-tabs and dropdowns.

### Phase 5: LangGraph Stream Intelligence Agent
- [ ] Define stream diagnostics state graph (`StreamState`: frame window, error metrics, latency trends).
- [ ] Anomaly detection nodes:
  - Detecting abnormal reconnection spikes (client thrashing).
  - Detecting heartbeat acknowledgment drift (> 2x baseline).
  - Detecting unhandled GraphQL subscription errors.
- [ ] Interactive chat/analysis panel inside Next.js dashboard providing actionable root-cause recommendations.

---

## 5. Testing & Verification Standards

To guarantee stability, all features must be verified with automated tests located in `backend/tests/`:

1. **RFC 6455 Compliance Tests:**
   * Test handling of all opcodes (`0x0` through `0xA`).
   * Test extended payloads (126-byte and 65535-byte boundaries).
   * Test client masking and server unmasked frame enforcement.
2. **Chaos Injection Tests:**
   * Test that latency injection respects bounded queues and does not block the event loop for un-delayed frames.
   * Test that silent half-open drop does not send TCP `RST`/`FIN` packets.
3. **Subprotocol Parsing Tests:**
   * Validate correct identification and decoding of `graphql-transport-ws` lifecycle frames.

---

## 6. How Agents Should Update This File

When milestones are completed or architectural decisions are finalized:
1. Update the checklist in **Section 4 (Phased Development Roadmap)**.
2. Document any newly adopted design patterns or schema changes in **Section 2 (Architectural Invariants)**.
3. Keep this file lean, structured, and free of marketing fluff.
