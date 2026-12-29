# Ambulatory & Breast Surgery Simulators (NURS 754)

Six interactive teaching simulators for the LMU Nurse Anesthesia Program's Ambulatory Surgery / Breast Surgery module. Plain HTML, CSS, and JavaScript: no build step, no server, no internet connection, and no student data collected.

## Running them

Open `index.html` in any browser (double-click it), or host the folder on GitHub Pages. Keep the folder together — every page loads `assets/sims.css` and `assets/sims.js`.

## The simulators

| File | What it is |
|---|---|
| `patient-journey.html` | Branching case of the opening-case patient (52-year-old, BMI 38, presumed OSA, semaglutide, sertraline, prior PONV) from preanesthesia clinic to the next-morning call. Decisions carry forward; includes STOP-Bang, Aldrete, and PADSS scoring and an optional isosulfan anaphylaxis event. |
| `cancellation-desk.html` | 16 day-of-surgery charts: proceed, proceed with a change, move later, or postpone. Optional 45-second rush mode. |
| `emergence-vs-delayed-awakening.html` | Six PACU cases: pediatric emergence delirium (Fig. 55.2, with and without IV), adult agitation, residual NMB mimicking delirium, CO₂ narcosis, hypoglycemia. |
| `hypothermia-warming-sandbox.html` | Three-phase core-temperature teaching model (redistribution, linear loss, plateau) with warming interventions and the ASPAN PACU pathway. |
| `breast-positioning-check.html` | Click-the-hazard diagrams: supine mastectomy/expander and "sitting up" for dressings. |
| `office-based-spot-the-gap.html` | Room-by-room office inspection against the AANA minimum elements for office-based anesthesia; two facilities. |

## Sources

Nagelhout, Elisha & Heiner, *Nurse Anesthesia*, 7th ed. (2023), Chs. 42, 50, 55 (with page numbers on each item); Jaffe, Schmiesing & Golianu, *Anesthesiologist's Manual of Surgical Procedures*, 6th ed. (2019), Breast Surgery; AANA Office Based Anesthesia position statement and checklists (2019); ASA fasting guideline (2023); multisociety GLP-1 RA guidance (Kindel et al., 2024); SAMBA OSA consensus (Joshi et al., 2012); Fourth Consensus PONV guidelines (Gan et al., 2020); ASA peripheral neuropathy practice advisory (2018); ASPAN normothermia guideline (Hooper et al., 2010).

## Caveats

Teaching aids only. The hypothermia model is illustrative, not a validated thermal simulation. Doses are for classroom discussion and should be checked against current references before clinical use.
