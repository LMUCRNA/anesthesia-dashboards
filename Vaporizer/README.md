# Virtual Anesthesia Machine — FA/FI Uptake Simulator

A local, offline teaching app that simulates volatile agent uptake (Sevoflurane vs.
Isoflurane) on a virtual circle system, using a real perfusion-limited pharmacokinetic
model rather than a toy exponential curve.

## Running it

No install, no server, no internet connection needed. Just open the file:

```
open index.html
```

(or double-click `index.html` in Finder — it runs entirely in the browser.)

## What it does

- **Fresh gas flow slider** and **independent vaporizer dials** for Sevoflurane and
  Isoflurane (realistic dial ranges: Sevo 0–8%, Iso 0–5%).
- Inspired concentration (FI) is derived from FGF vs. alveolar ventilation — at low
  flows the patient rebreathes exhaled gas, so FI lags the dial (the classic low-flow
  teaching point). At FGF ≥ ventilation, FI ≈ dial almost immediately.
- Alveolar concentration (FA) is computed from a 4-compartment mass-balance model
  (alveolus + vessel-rich group + muscle + fat), using each agent's blood:gas and
  tissue:blood partition coefficients — this is what makes Sevoflurane equilibrate
  faster than Isoflurane.
- Two live charts: **FA/FI vs. time** (the classic normalized equilibration curve) and
  **absolute FI/FA vol%** (which scales with the vaporizer dial).
- A schematic circle system with live numeric readouts, a play/scrub control to step
  through a case, and an "Advanced physiology" panel to adjust minute ventilation and
  cardiac output.
- A **Model & Teaching Notes** panel at the bottom documents every partition
  coefficient, physiologic constant, and simplifying assumption used — read this
  before presenting the numbers to students, and see the caveats (no second-gas
  effect, no V/Q mismatch, fixed CO/VA, etc.).

## Files

- `index.html` — page structure
- `styles.css` — styling
- `app.js` — the pharmacokinetic model (RK4-integrated ODEs), chart rendering, and UI wiring

This is an educational simplification, not a clinical or dosing tool.
