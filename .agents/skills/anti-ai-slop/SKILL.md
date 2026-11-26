---
name: anti-ai-slop
description: >-
  Strict negative constraints that banish generic AI UI patterns: cliché purple/indigo
  gradients, card-inside-card syndrome, bubbly pill badges, Inter monoculture,
  and decorative gimmicks.
---

# Anti-AI-Slop UI Rulebook

This skill enforces strict negative constraints to prevent coding agents from generating the repetitive, synthetic "AI slop" aesthetic.

## 1. Banished AI Defaults (Negative Constraints)

1. **The Cliché AI Gradient:**
   - NEVER use soft purple-to-indigo linear gradients (`bg-gradient-to-r from-purple-500 to-indigo-600` or violet backdrops).
   - Use intentional dark obsidian tones (`#080b11`) and charcoal surfaces (`#0e131f`).

2. **Card-Inside-Card Syndrome:**
   - NEVER wrap every single stat, number, or field in its own rounded bordered card with drop shadows.
   - Group data using negative space, horizontal divider rules (`border-t border-slate-800`), or subtle background banding.

3. **Bubbly Pill Badges:**
   - NEVER use `rounded-full` pastel bubble pills for technical status tags.
   - Use crisp, rectangular tags with monospace fonts: `rounded font-mono text-[10px] tracking-wider uppercase px-1.5 py-0.5 border`.

4. **Typography Monoculture:**
   - NEVER default blindly to `Inter` for every heading, label, and table cell.
   - Combine crisp display headers with tabular monospace font scales (`font-mono`, `tabular-nums`) for data points.

5. **Predictable SaaS Grid Symmetry:**
   - AVOID the generic centered hero followed by 3 identical equal-width cards.
   - Use asymmetric splits, dense tabular data grids, sidebar-and-canvas compositions, or magazine-style editorial layouts.

6. **Decorative Gimmicks & Filler Copy:**
   - NEVER add arbitrary glowing orbs, decorative pinging badge dots on static words, or fake marketing filler (`"+47% faster"`, `"Enterprise-ready"`).
   - Every visual element must serve information architecture.
