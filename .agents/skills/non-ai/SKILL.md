---
name: non-ai
description: >-
  Enforces handcrafted, human-designed UI engineering principles: high-density
  layouts, deliberate typography hierarchy, restrained token systems, and
  keyboard-first ergonomics.
---

# Non-AI Handcrafted UI Engineering

This skill provides the positive architectural blueprint for creating human-crafted, production-grade interfaces that look like they were built by a staff design engineer at Linear, Datadog, or Stripe.

## 1. Four Architectural Dimensions (Evaluate Before Coding)

1. **Purpose:**
   - Who is looking at this screen? What is the single highest-priority task they need to perform in the next 5 seconds?
2. **Aesthetic Tone Commitment:**
   - For developer tools (like Scintila): commit to an **Industrial / High-Density DevTool** tone (monospace tabular density, tight borders, status tags, low-saturation dark mode).
3. **Restrained Token System:**
   - Base Background: 1 dominant tone (`#080b11` deep obsidian).
   - Elevated Surface: 1 tone (`#0e131f` charcoal slate).
   - Text Hierarchy: 3 strict levels (High-contrast `#ffffff`, Muted `#94a3b8`, Dim `#475569`).
   - Accents: Exactly 1 primary brand accent + semantic status colors (Emerald for OK, Amber for Warning/Delay, Rose for Error/Drop, Cyan for Ingress).
4. **Information Hierarchy & Density:**
   - Elevate live data over decorative chrome.
   - Use `tabular-nums` for all numbers, byte counts, and timestamps to eliminate layout jitter.

## 2. High-Craft Micro-Interactions

- **Keyboard-First:** Display subtle keyboard shortcut hints (`[Space]`, `[/]`, `[Esc]`).
- **State Transparency:** Clear visual distinction between live, connecting, paused, and disconnected states.
- **Micro-Animations:** Use snappy transitions (`150ms ease-out`), avoiding slow floaty animations.
- **Copy Feedback:** Instant stateful feedback ("Copied!" for 1.5s) on copyable elements.
