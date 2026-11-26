---
name: frontend-design
description: >-
  Enforces high-craft, human-designed, non-AI UI aesthetics. Prevents generic
  AI slop (cliché purple gradients, card-inside-card syndrome, Inter font
  monoculture, 3-column feature grids) and enforces intentional typographic
  hierarchy, restrained color palettes, high-density layouts, and production-grade craft.
---

# Frontend Design: Anti-AI-Slop & High-Craft UI Engineering

This skill transforms AI coding agents into senior design engineers. It enforces strict negative constraints against generic "AI templates" and provides an actionable blueprint for bespoke, production-grade interfaces.

---

## 1. Banished AI Defaults (Negative Constraints)

Under NO circumstances should the agent produce the following AI hallmarks:

1. **The Cliché AI Gradient:** Never use soft purple-to-blue linear gradients (`bg-gradient-to-r from-purple-500 to-indigo-600` or glowing violet backdrops) as a hero or background crutch.
2. **Card-Inside-Card Syndrome:** Do NOT wrap every single stat, number, label, or form field in its own rounded bordered card with drop shadows. Group elements using typographic scale, negative space, horizontal dividers (`border-t border-slate-800`), or subtle background banding.
3. **The Typography Monoculture:** Never default blindly to `Inter` for every heading, label, and table cell. Pair intentional fonts:
   - For developer tools & dashboards: combine crisp geometric display headers with tabular monospace font scales (`font-mono`, `tabular-nums`) for data points.
   - For editorial or consumer interfaces: pair expressive serif headlines with clean grotesque sans body text.
4. **Predictable SaaS Grid Symmetry:** Avoid the generic centered hero followed by 3 identical equal-width cards. Use asymmetric splits, dense tabular data grids, sidebar-and-canvas compositions, or magazine-style editorial layouts.
5. **Decorative Gimmicks & Filler Copy:** Never add arbitrary glowing orbs, decorative pinging badge dots on static words, or fake marketing filler (`"+47% faster"`, `"Enterprise-ready"`). Every visual element must serve information architecture.

---

## 2. Four Architectural Design Dimensions (Evaluate Before Coding)

Before generating any frontend component, commit to the following:

1. **Purpose:** Who is looking at this screen? What is the single highest-priority task they need to perform in the next 5 seconds?
2. **Aesthetic Tone Commitment:** Commit to a deliberate visual direction:
   - **Industrial / High-Density DevTool:** Monospace tabular density, tight borders, status tags, low-saturation dark mode (Wireshark, Datadog, Bloomberg).
   - **Modern Editorial:** Generous whitespace, high-contrast serif typography, minimal lines.
   - **Tactile Brutalism:** High-contrast monospaced borders, solid shadows, crisp button states.
3. **Restrained Token System:**
   - Background: 1 dominant base tone (e.g. `#080b11` deep obsidian).
   - Surface: 1 elevated tone (e.g. `#0e131f` charcoal slate).
   - Text: 3 strict levels (High-contrast `#ffffff`, Muted `#94a3b8`, Dim `#475569`).
   - Accent: Exactly 1 primary brand accent + semantic status colors (Green for OK, Amber for Warning/Delay, Rose for Error/Drop).
4. **Information Hierarchy & Density:**
   - Elevate live data over decorative chrome.
   - Use `tabular-nums` for all numbers, byte counts, and timestamps to prevent layout jitter during real-time updates.

---

## 3. High-Craft Micro-Interactions

- **Keyboard-First:** Display subtle keyboard shortcut hints (`[Space]`, `[/]`, `[Esc]`).
- **State Transparency:** Clear visual distinction between live, connecting, paused, and disconnected states.
- **Micro-Animations:** Use snappy transitions (`150ms ease-out`), avoiding slow floaty animations.
- **Copy Feedback:** Instant stateful feedback (e.g. "Copied!" for 1.5s) on copyable elements.
