"use strict";

/* =========================================================================
   VIRTUAL ANESTHESIA MACHINE — FA/FI UPTAKE SIMULATOR
   -------------------------------------------------------------------------
   Physiology: perfusion-limited, 4-compartment mass-balance model
     (alveolus + vessel-rich group + muscle + fat), driven by a circle-
     system rebreathing equation for inspired concentration (FI).

   State vector per agent: [FA, P_vrg, P_muscle, P_fat]   (all as fractional
   partial pressures, e.g. 0.02 = 2%)

   dFA/dt      = [VA*(FI-FA) - CO*lambda_bg*(FA - Pv_mixed)] / FRC
   dP_tissue/dt = Q_tissue / (V_tissue * lambda_tissue) * (FA - P_tissue)
   Pv_mixed    = sum(Q_i * P_i) / CO

   FI (inspired fraction at the patient's mouth):
     if FGF >= VA:  FI = F_dial                      (no rebreathing)
     else:          FI = (FGF*F_dial + (VA-FGF)*FA) / VA   (diluted by
                    rebreathed exhaled gas, approximated as FA)
   ========================================================================= */

// ---- Agent reference data (typical adult, literature-approximate) ----
const AGENTS = {
  sevo: {
    key: "sevo", name: "Sevoflurane", color: "#c9a400",
    lambda_bg: 0.65,
    tissue: { vrg: 1.7, muscle: 3.1, fat: 48 },
    mac: 1.8, // vol% at ~40y
  },
  iso: {
    key: "iso", name: "Isoflurane", color: "#7a3fa0",
    lambda_bg: 1.4,
    tissue: { vrg: 1.6, muscle: 2.9, fat: 45 },
    mac: 1.15,
  },
};

// ---- Fixed body-compartment volumes (typical 70 kg adult), liters ----
const TISSUE_VOLUME = { vrg: 6, muscle: 33, fat: 14 };
// Fractional distribution of cardiac output at rest
const TISSUE_CO_FRACTION = { vrg: 0.70, muscle: 0.24, fat: 0.06 };
const FRC = 3.0; // liters, alveolar/functional residual capacity

// ---- Derivative function for one agent ----
function derivatives(y, p) {
  const [FA, Pvrg, Pmus, Pfat] = y;

  let FI;
  if (p.FGF >= p.VA) {
    FI = p.Fdial;
  } else {
    FI = (p.FGF * p.Fdial + (p.VA - p.FGF) * FA) / p.VA;
  }

  const Pv = (p.Qvrg * Pvrg + p.Qmus * Pmus + p.Qfat * Pfat) / p.CO;

  const dFA = (p.VA * (FI - FA) - p.CO * p.lambda_bg * (FA - Pv)) / FRC;
  const dPvrg = (p.Qvrg / (TISSUE_VOLUME.vrg * p.lambda_vrg)) * (FA - Pvrg);
  const dPmus = (p.Qmus / (TISSUE_VOLUME.muscle * p.lambda_mus)) * (FA - Pmus);
  const dPfat = (p.Qfat / (TISSUE_VOLUME.fat * p.lambda_fat)) * (FA - Pfat);

  return [dFA, dPvrg, dPmus, dPfat];
}

function rk4Step(y, p, dt) {
  const k1 = derivatives(y, p);
  const y2 = y.map((v, i) => v + (dt / 2) * k1[i]);
  const k2 = derivatives(y2, p);
  const y3 = y.map((v, i) => v + (dt / 2) * k2[i]);
  const k3 = derivatives(y3, p);
  const y4 = y.map((v, i) => v + dt * k3[i]);
  const k4 = derivatives(y4, p);
  return y.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

// Simulate one agent across [0, tMax] minutes, returns arrays.
function simulateAgent(agent, settings, tMax) {
  const dt = 0.01; // minutes
  const steps = Math.round(tMax / dt);

  const p = {
    FGF: settings.FGF,
    Fdial: settings.dial / 100,
    VA: settings.VA,
    CO: settings.CO,
    Qvrg: settings.CO * TISSUE_CO_FRACTION.vrg,
    Qmus: settings.CO * TISSUE_CO_FRACTION.muscle,
    Qfat: settings.CO * TISSUE_CO_FRACTION.fat,
    lambda_bg: agent.lambda_bg,
    lambda_vrg: agent.tissue.vrg,
    lambda_mus: agent.tissue.muscle,
    lambda_fat: agent.tissue.fat,
  };

  let y = [0, 0, 0, 0];
  const time = new Float64Array(steps + 1);
  const FA = new Float64Array(steps + 1);
  const FI = new Float64Array(steps + 1);
  const ratio = new Float64Array(steps + 1);

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    time[i] = t;
    FA[i] = y[0];
    const fi = p.FGF >= p.VA ? p.Fdial : (p.FGF * p.Fdial + (p.VA - p.FGF) * y[0]) / p.VA;
    FI[i] = fi;
    ratio[i] = p.Fdial > 0 ? y[0] / p.Fdial : 0;
    if (i < steps) y = rk4Step(y, p, dt);
  }

  return { time, FA, FI, ratio, dial: settings.dial };
}

function findTimeToRatio(sim, target) {
  for (let i = 0; i < sim.ratio.length; i++) {
    if (sim.ratio[i] >= target) return sim.time[i];
  }
  return null;
}

// ============================= UI WIRING =================================

const el = (id) => document.getElementById(id);

const controls = {
  fgf: el("fgf"),
  sevoDial: el("sevo-dial"),
  isoDial: el("iso-dial"),
  va: el("va"),
  co: el("co"),
  windowSel: el("window"),
  scrubber: el("scrubber"),
  playBtn: el("play-btn"),
  resetBtn: el("reset-btn"),
};

const DEFAULTS = { fgf: 3.0, sevoDial: 1.8, isoDial: 1.15, va: 4.0, co: 5.0, windowMin: 20 };

let simSevo = null;
let simIso = null;
let playing = false;
let playRAF = null;
let lastFrameTime = null;

function currentSettings() {
  return {
    FGF: parseFloat(controls.fgf.value),
    VA: parseFloat(controls.va.value),
    CO: parseFloat(controls.co.value),
    sevoDial: parseFloat(controls.sevoDial.value),
    isoDial: parseFloat(controls.isoDial.value),
    windowMin: parseFloat(controls.windowSel.value),
  };
}

function fgfHint(fgf, va) {
  if (fgf >= va) return `Fresh gas flow (${fgf.toFixed(1)} L/min) meets or exceeds ventilation — negligible rebreathing; FI tracks the dial almost immediately.`;
  const pct = Math.round((fgf / va) * 100);
  return `Fresh gas flow is only ${pct}% of alveolar ventilation — the patient rebreathes exhaled gas, so FI lags behind the dial setting (classic low-flow behavior).`;
}

function recompute() {
  const s = currentSettings();
  simSevo = simulateAgent(AGENTS.sevo, { FGF: s.FGF, dial: s.sevoDial, VA: s.VA, CO: s.CO }, s.windowMin);
  simIso = simulateAgent(AGENTS.iso, { FGF: s.FGF, dial: s.isoDial, VA: s.VA, CO: s.CO }, s.windowMin);

  controls.scrubber.max = s.windowMin;
  if (parseFloat(controls.scrubber.value) > s.windowMin) controls.scrubber.value = s.windowMin;

  el("fgf-value").textContent = `${s.FGF.toFixed(1)} L/min`;
  el("sevo-dial-value").textContent = `${s.sevoDial.toFixed(1)} %`;
  el("iso-dial-value").textContent = `${s.isoDial.toFixed(2)} %`;
  el("va-value").textContent = `${s.VA.toFixed(1)} L/min`;
  el("co-value").textContent = `${s.CO.toFixed(1)} L/min`;
  el("fgf-hint").textContent = fgfHint(s.FGF, s.VA);

  drawRatioChart();
  drawAbsChart();
  drawStats();
  updateAtScrub();
}

// ------------------------- Canvas chart drawing ---------------------------

function niceCeil(v) {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  let f;
  if (n <= 1) f = 1; else if (n <= 2) f = 2; else if (n <= 5) f = 5; else f = 10;
  return f * mag;
}

function drawChart(canvas, series, opts) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const padL = 52, padR = 18, padT = 16, padB = 40;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  ctx.clearRect(0, 0, W, H);
  ctx.font = "12px -apple-system, sans-serif";

  const xMax = opts.xMax;
  const yMax = opts.yMax;

  const xToPx = (x) => padL + (x / xMax) * plotW;
  const yToPx = (y) => padT + plotH - (y / yMax) * plotH;

  // gridlines
  ctx.strokeStyle = "#e6ebee";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#5b6b76";
  const yTicks = 5;
  for (let i = 0; i <= yTicks; i++) {
    const yv = (yMax / yTicks) * i;
    const py = yToPx(yv);
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(W - padR, py);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.yFmt ? opts.yFmt(yv) : yv.toFixed(2), padL - 8, py);
  }
  const xTicks = Math.min(10, xMax);
  for (let i = 0; i <= xTicks; i++) {
    const xv = (xMax / xTicks) * i;
    const px = xToPx(xv);
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, H - padB);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(xv.toFixed(0), px, H - padB + 8);
  }

  // axes
  ctx.strokeStyle = "#9aa9b2";
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, H - padB);
  ctx.lineTo(W - padR, H - padB);
  ctx.stroke();

  // axis labels
  ctx.fillStyle = "#16232c";
  ctx.textAlign = "center";
  ctx.fillText(opts.xLabel, padL + plotW / 2, H - 6);
  ctx.save();
  ctx.translate(14, padT + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillText(opts.yLabel, 0, 0);
  ctx.restore();

  // series
  for (const s of series) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const step = Math.max(1, Math.floor(s.x.length / 900));
    for (let i = 0; i < s.x.length; i += step) {
      const px = xToPx(s.x[i]);
      const py = yToPx(Math.min(s.y[i], yMax));
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // legend
  let lx = padL + 10, ly = padT + 12;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const s of series) {
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, ly - 5, 10, 10);
    ctx.fillStyle = "#16232c";
    ctx.fillText(s.label, lx + 16, ly);
    lx += ctx.measureText(s.label).width + 46;
  }

  // cursor
  if (opts.cursorX != null) {
    const px = xToPx(opts.cursorX);
    ctx.strokeStyle = "#16232c";
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, H - padB);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { xToPx, yToPx, padL, padT, plotW, plotH };
}

function drawRatioChart() {
  const canvas = el("ratio-chart");
  const s = currentSettings();
  const scrubT = parseFloat(controls.scrubber.value);
  drawChart(canvas, [
    { x: simSevo.time, y: simSevo.ratio, color: AGENTS.sevo.color, label: "Sevoflurane FA/FI" },
    { x: simIso.time, y: simIso.ratio, color: AGENTS.iso.color, label: "Isoflurane FA/FI" },
  ], {
    xMax: s.windowMin, yMax: 1.0,
    xLabel: "Time (minutes)", yLabel: "FA / FI",
    yFmt: (v) => v.toFixed(1),
    cursorX: scrubT,
  });
}

function drawAbsChart() {
  const canvas = el("abs-chart");
  const s = currentSettings();
  const scrubT = parseFloat(controls.scrubber.value);
  const maxDial = Math.max(s.sevoDial, s.isoDial, 0.5);
  const yMax = niceCeil(maxDial * 1.15);
  drawChart(canvas, [
    { x: simSevo.time, y: Array.from(simSevo.FI, (v) => v * 100), color: shade(AGENTS.sevo.color, 0.55), label: "Sevo FI" },
    { x: simSevo.time, y: Array.from(simSevo.FA, (v) => v * 100), color: AGENTS.sevo.color, label: "Sevo FA" },
    { x: simIso.time, y: Array.from(simIso.FI, (v) => v * 100), color: shade(AGENTS.iso.color, 0.55), label: "Iso FI" },
    { x: simIso.time, y: Array.from(simIso.FA, (v) => v * 100), color: AGENTS.iso.color, label: "Iso FA" },
  ], {
    xMax: s.windowMin, yMax,
    xLabel: "Time (minutes)", yLabel: "Volume %",
    yFmt: (v) => v.toFixed(1) + "%",
    cursorX: scrubT,
  });
}

function shade(hex, lighten) {
  const c = hex.replace("#", "");
  const r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
  const mix = (ch) => Math.round(ch + (255 - ch) * lighten);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

function drawStats() {
  const t50Sevo = findTimeToRatio(simSevo, 0.5);
  const t90Sevo = findTimeToRatio(simSevo, 0.9);
  const t50Iso = findTimeToRatio(simIso, 0.5);
  const t90Iso = findTimeToRatio(simIso, 0.9);

  const fmt = (t) => (t == null ? `> ${controls.windowSel.value} min` : `${t.toFixed(1)} min`);

  el("ratio-stats").innerHTML = `
    <div class="stat-card sevo">Sevoflurane time to FA/FI = 0.5<b>${fmt(t50Sevo)}</b></div>
    <div class="stat-card sevo">Sevoflurane time to FA/FI = 0.9<b>${fmt(t90Sevo)}</b></div>
    <div class="stat-card iso">Isoflurane time to FA/FI = 0.5<b>${fmt(t50Iso)}</b></div>
    <div class="stat-card iso">Isoflurane time to FA/FI = 0.9<b>${fmt(t90Iso)}</b></div>
  `;
}

function sampleAt(sim, t) {
  const dt = sim.time[1] - sim.time[0];
  let idx = Math.round(t / dt);
  idx = Math.max(0, Math.min(sim.time.length - 1, idx));
  return { FA: sim.FA[idx], FI: sim.FI[idx], ratio: sim.ratio[idx] };
}

function updateAtScrub() {
  const t = parseFloat(controls.scrubber.value);
  el("scrubber-value").textContent = `${t.toFixed(1)} min`;

  const sSevo = sampleAt(simSevo, t);
  const sIso = sampleAt(simIso, t);

  el("sevo-fi-read").textContent = `FI ${(sSevo.FI * 100).toFixed(2)}%`;
  el("sevo-fa-read").textContent = `FA ${(sSevo.FA * 100).toFixed(2)}%`;
  el("sevo-ratio-read").textContent = `FA/FI ${sSevo.ratio.toFixed(2)}`;
  el("sevo-mac-read").textContent = `${(sSevo.FA * 100 / AGENTS.sevo.mac).toFixed(2)} MAC`;

  el("iso-fi-read").textContent = `FI ${(sIso.FI * 100).toFixed(2)}%`;
  el("iso-fa-read").textContent = `FA ${(sIso.FA * 100).toFixed(2)}%`;
  el("iso-ratio-read").textContent = `FA/FI ${sIso.ratio.toFixed(2)}`;
  el("iso-mac-read").textContent = `${(sIso.FA * 100 / AGENTS.iso.mac).toFixed(2)} MAC`;

  updateSchematic(sSevo, sIso);

  // redraw cursor position on charts
  drawRatioChart();
  drawAbsChart();
}

// ------------------------------ Schematic ----------------------------------

function buildSchematic() {
  el("schematic-holder").innerHTML = `
  <svg viewBox="0 0 420 240" xmlns="http://www.w3.org/2000/svg">
    <!-- flowmeter -->
    <rect x="10" y="20" width="46" height="150" rx="6" fill="#eef3f5" stroke="#9aa9b2"/>
    <text x="33" y="14" font-size="10" text-anchor="middle" fill="#5b6b76">FGF</text>
    <rect id="fgf-ball" x="18" y="150" width="30" height="10" rx="4" fill="#0d7377"/>
    <text x="33" y="185" font-size="9" text-anchor="middle" fill="#5b6b76">O₂/Air</text>

    <!-- vaporizers -->
    <g>
      <rect x="72" y="30" width="70" height="46" rx="6" fill="#fff8e0" stroke="${AGENTS.sevo.color}"/>
      <text x="107" y="46" font-size="10" text-anchor="middle" fill="#7a6300" font-weight="700">SEVO</text>
      <text id="sevo-dial-read" x="107" y="62" font-size="12" text-anchor="middle" fill="#7a6300" font-weight="700">1.8%</text>
    </g>
    <g>
      <rect x="72" y="86" width="70" height="46" rx="6" fill="#f5eefb" stroke="${AGENTS.iso.color}"/>
      <text x="107" y="102" font-size="10" text-anchor="middle" fill="#502a6b" font-weight="700">ISO</text>
      <text id="iso-dial-read" x="107" y="118" font-size="12" text-anchor="middle" fill="#502a6b" font-weight="700">1.15%</text>
    </g>

    <!-- inspiratory limb -->
    <path d="M142 53 H 190" stroke="#9aa9b2" stroke-width="3" fill="none" marker-end="url(#arrow)"/>
    <path d="M142 109 H 190" stroke="#9aa9b2" stroke-width="3" fill="none" marker-end="url(#arrow)"/>

    <!-- CO2 absorber / circuit -->
    <rect x="190" y="24" width="90" height="150" rx="8" fill="#eef3f5" stroke="#9aa9b2"/>
    <text x="235" y="44" font-size="10" text-anchor="middle" fill="#5b6b76">Circle</text>
    <text x="235" y="58" font-size="10" text-anchor="middle" fill="#5b6b76">system</text>
    <circle cx="235" cy="90" r="22" fill="#fff" stroke="#9aa9b2"/>
    <text x="235" y="88" font-size="8" text-anchor="middle" fill="#5b6b76">CO₂</text>
    <text x="235" y="98" font-size="8" text-anchor="middle" fill="#5b6b76">absorber</text>
    <path id="rebreathe-arrow" d="M280 150 C 300 150, 300 40, 280 40" stroke="#b23b3b" stroke-width="2" fill="none" marker-end="url(#arrowred)" opacity="0.6"/>
    <text x="330" y="30" font-size="8" fill="#b23b3b" text-anchor="middle">rebreathed</text>

    <!-- bag -->
    <ellipse cx="235" cy="150" rx="26" ry="16" fill="#dfe9ec" stroke="#9aa9b2"/>

    <!-- patient -->
    <path d="M280 97 H 320" stroke="#9aa9b2" stroke-width="3" fill="none" marker-end="url(#arrow)"/>
    <g>
      <ellipse cx="360" cy="80" rx="26" ry="20" fill="#ffe3e3" stroke="#c98787"/>
      <ellipse cx="385" cy="90" rx="22" ry="17" fill="#ffe3e3" stroke="#c98787"/>
      <text x="365" y="130" font-size="10" text-anchor="middle" fill="#5b6b76">Patient</text>
      <text x="365" y="142" font-size="10" text-anchor="middle" fill="#5b6b76">alveoli (FA)</text>
    </g>

    <defs>
      <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
        <path d="M0,0 L8,4 L0,8 Z" fill="#9aa9b2"/>
      </marker>
      <marker id="arrowred" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
        <path d="M0,0 L8,4 L0,8 Z" fill="#b23b3b"/>
      </marker>
    </defs>
  </svg>`;
}

function updateSchematic(sSevo, sIso) {
  const s = currentSettings();
  el("sevo-dial-read").textContent = `${s.sevoDial.toFixed(1)}%`;
  el("iso-dial-read").textContent = `${s.isoDial.toFixed(2)}%`;

  const ball = el("fgf-ball");
  if (ball) {
    // higher FGF -> ball rises (lower y)
    const frac = Math.min(1, s.FGF / 10);
    const y = 150 - frac * 120;
    ball.setAttribute("y", y.toFixed(1));
  }
  const rebreath = el("rebreathe-arrow");
  if (rebreath) {
    const rebreathing = s.FGF < s.VA;
    rebreath.setAttribute("opacity", rebreathing ? String(0.3 + 0.5 * (1 - s.FGF / s.VA)) : "0");
  }
}

// ------------------------------ Play/pause ----------------------------------

function togglePlay() {
  playing = !playing;
  controls.playBtn.textContent = playing ? "⏸ Pause" : "▶ Play case";
  controls.playBtn.classList.toggle("playing", playing);
  if (playing) {
    lastFrameTime = null;
    playRAF = requestAnimationFrame(playStep);
  } else if (playRAF) {
    cancelAnimationFrame(playRAF);
  }
}

function playStep(ts) {
  if (!playing) return;
  if (lastFrameTime == null) lastFrameTime = ts;
  const dtSec = (ts - lastFrameTime) / 1000;
  lastFrameTime = ts;

  const simSpeed = parseFloat(controls.windowSel.value) / 12; // minutes of sim-time per real second (~12s playback)
  let t = parseFloat(controls.scrubber.value) + dtSec * simSpeed;
  const max = parseFloat(controls.scrubber.max);
  if (t >= max) {
    t = max;
    playing = false;
    controls.playBtn.textContent = "▶ Play case";
    controls.playBtn.classList.remove("playing");
  }
  controls.scrubber.value = t;
  updateAtScrub();
  if (playing) playRAF = requestAnimationFrame(playStep);
}

// ------------------------------ Event wiring ---------------------------------

[controls.fgf, controls.sevoDial, controls.isoDial, controls.va, controls.co, controls.windowSel]
  .forEach((c) => c.addEventListener("input", recompute));

controls.scrubber.addEventListener("input", updateAtScrub);

controls.playBtn.addEventListener("click", togglePlay);

controls.resetBtn.addEventListener("click", () => {
  controls.fgf.value = DEFAULTS.fgf;
  controls.sevoDial.value = DEFAULTS.sevoDial;
  controls.isoDial.value = DEFAULTS.isoDial;
  controls.va.value = DEFAULTS.va;
  controls.co.value = DEFAULTS.co;
  controls.windowSel.value = DEFAULTS.windowMin;
  controls.scrubber.value = 0;
  playing = false;
  controls.playBtn.textContent = "▶ Play case";
  controls.playBtn.classList.remove("playing");
  recompute();
});

// ------------------------------ Init ---------------------------------

buildSchematic();
recompute();
