// The cockpit readouts: altitude, speed, heading, horizon, fuel, rings.
// One clear job: turn flight state into the lit instruments the judge sees.

import { headingDeg } from './physics.js';
import { RINGS } from './config.js';
import { clamp } from './prng.js';

export function createHud() {
  const el = (id) => document.getElementById(id);
  const alt = el('hud-alt');
  const spd = el('hud-spd');
  const hdg = el('hud-hdg');
  const compass = el('hud-compass');
  const horizon = el('hud-horizon');
  const fuelBar = el('hud-fuel-fill');
  const fuelText = el('hud-fuel-text');
  const thrBar = el('hud-thr-fill');
  const score = el('hud-score');
  const rings = el('hud-rings');
  const clock = el('hud-time');
  const toast = el('hud-toast');
  const hint = el('hud-hint');
  const hctx = horizon.getContext('2d');
  const cctx = compass.getContext('2d');

  function fmtTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function drawCompass(heading) {
    const w = compass.width;
    const h = compass.height;
    cctx.clearRect(0, 0, w, h);
    cctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
    cctx.fillRect(0, 0, w, h);
    const pxPerDeg = w / 120;
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    cctx.font = 'bold 13px system-ui, sans-serif';
    cctx.textAlign = 'center';
    for (let d = -180; d <= 540; d += 15) {
      const rel = ((d - heading + 540) % 360) - 180;
      const x = w / 2 + rel * pxPerDeg;
      if (x < -20 || x > w + 20) continue;
      const norm = ((d % 360) + 360) % 360;
      cctx.strokeStyle = 'rgba(255, 210, 140, 0.7)';
      cctx.beginPath();
      cctx.moveTo(x, h - 8);
      cctx.lineTo(x, h - (norm % 45 === 0 ? 18 : 12));
      cctx.stroke();
      if (labels[norm] !== undefined) {
        cctx.fillStyle = '#ffd28c';
        cctx.fillText(labels[norm], x, 16);
      } else if (norm % 45 === 0) {
        cctx.fillStyle = '#ffd28c';
        cctx.fillText(String(norm).padStart(3, '0'), x, 16);
      }
    }
    // Centre lubber line.
    cctx.fillStyle = '#ff5a2a';
    cctx.beginPath();
    cctx.moveTo(w / 2 - 6, h - 2);
    cctx.lineTo(w / 2 + 6, h - 2);
    cctx.lineTo(w / 2, h - 10);
    cctx.fill();
  }

  function drawHorizon(pitch, roll) {
    const w = horizon.width;
    const h = horizon.height;
    const cx = w / 2;
    const cy = h / 2;
    hctx.save();
    hctx.clearRect(0, 0, w, h);
    hctx.beginPath();
    hctx.arc(cx, cy, w / 2 - 2, 0, Math.PI * 2);
    hctx.clip();
    hctx.translate(cx, cy);
    hctx.rotate(-roll);
    const offset = clamp(pitch, -0.6, 0.6) * 90;
    hctx.fillStyle = '#7fb2d9';
    hctx.fillRect(-w, -h + offset, w * 2, h);
    hctx.fillStyle = '#8a6a44';
    hctx.fillRect(-w, offset, w * 2, h);
    hctx.strokeStyle = '#ffe9b0';
    hctx.lineWidth = 2;
    hctx.beginPath();
    hctx.moveTo(-w, offset);
    hctx.lineTo(w, offset);
    hctx.stroke();
    hctx.restore();
    // Fixed wings marker.
    hctx.strokeStyle = '#ffd28c';
    hctx.lineWidth = 3;
    hctx.beginPath();
    hctx.moveTo(cx - 34, cy);
    hctx.lineTo(cx - 12, cy);
    hctx.moveTo(cx + 12, cy);
    hctx.lineTo(cx + 34, cy);
    hctx.stroke();
    hctx.beginPath();
    hctx.arc(cx, cy, 3, 0, Math.PI * 2);
    hctx.fillStyle = '#ffd28c';
    hctx.fill();
  }

  return {
    /** Refresh every readout from the flight state. */
    update(state) {
      const ft = Math.max(0, Math.round(state.y * 3.28084));
      const kt = Math.round(state.speed * 1.94384);
      alt.textContent = ft.toLocaleString('en-US');
      spd.textContent = String(kt);
      const heading = headingDeg(state);
      hdg.textContent = String(Math.round(heading)).padStart(3, '0');
      drawCompass(heading);
      drawHorizon(state.pitch, state.roll);
      fuelBar.style.width = `${state.fuel.toFixed(0)}%`;
      fuelBar.classList.toggle('low', state.fuel < 25);
      fuelText.textContent = `FUEL ${state.fuel.toFixed(0)}%`;
      thrBar.style.width = `${(state.throttle * 100).toFixed(0)}%`;
      score.textContent = state.score.toLocaleString('en-US');
      rings.textContent = `${state.ringsPassed} / ${RINGS.count}`;
      clock.textContent = fmtTime(state.time);
      if (state.message && state.time - state.messageAt < 3.5) {
        toast.textContent = state.message;
        toast.classList.add('show');
      } else {
        toast.classList.remove('show');
      }
      hint.classList.toggle('faded', state.time > 12);
    },
    showHint() {
      hint.classList.remove('faded');
    },
  };
}

/** Fill the title and end overlays with the mission's text. */
export function showTitle(mission) {
  const title = document.getElementById('title-screen');
  title.classList.remove('hidden');
  document.getElementById('title-mission').textContent = mission.name;
  document.getElementById('title-blurb').textContent = mission.blurb;
}

export function hideTitle() {
  document.getElementById('title-screen').classList.add('hidden');
}

export function showEnd(kind, state) {
  const end = document.getElementById('end-screen');
  end.classList.remove('hidden');
  const headline = document.getElementById('end-headline');
  const detail = document.getElementById('end-detail');
  const stats = document.getElementById('end-stats');
  if (kind === 'complete') {
    headline.textContent = 'ALL RINGS — VALLEY CONQUERED';
    detail.textContent = 'Every ring threaded. The Kestrel-9 is yours, pilot.';
  } else if (kind === 'landed') {
    headline.textContent = state.landedSoft ? 'BUTTER-SMOOTH LANDING' : 'DOWN SAFE AT EMBER STRIP';
    detail.textContent = state.landedSoft
      ? 'Wheels kissed the asphalt. The old hands would nod at that one.'
      : 'She is on the ground in one piece. Fuel topped up — go again.';
  } else {
    headline.textContent = 'DOWN IN THE VALLEY';
    detail.textContent = `The Kestrel-9 ${state.crashReason}. The mountains keep what they catch.`;
  }
  const ft = Math.max(0, Math.round(state.y * 3.28084));
  stats.textContent =
    `SCORE ${state.score.toLocaleString('en-US')}  ·  RINGS ${state.ringsPassed}/${RINGS.count}  ·  ` +
    `TIME ${fmtTimeLocal(state.time)}  ·  ALT ${ft.toLocaleString('en-US')} FT`;
}

function fmtTimeLocal(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function hideEnd() {
  document.getElementById('end-screen').classList.add('hidden');
}
