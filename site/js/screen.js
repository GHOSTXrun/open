// The "screen share" of a model's GPU: a small monitor built from what the trainer reports
// (its last log lines, its GPU load over the last minutes), and the pixel wall in the hero.
import { esc, runway } from './ui.js';

const AMBER = [255, 176, 46];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Recent GPU load as columns of pixels: each column is one reading, lit from the bottom. */
export function drawLoad(canvas, util, { rows = 10, cols = 40, on = true } = {}) {
  const cell = 4, gap = 1, step = cell + gap;
  canvas.width = cols * step - gap; canvas.height = rows * step - gap;
  const ctx = canvas.getContext('2d');
  const data = util.slice(-cols), pad = cols - data.length;
  for (let x = 0; x < cols; x++) {
    const v = x < pad ? 0 : data[x - pad] || 0, lit = Math.round(v / 100 * rows);
    for (let y = 0; y < rows; y++) {
      const fromBottom = rows - 1 - y, isLit = on && fromBottom < lit;
      ctx.fillStyle = isLit ? rgba(AMBER, fromBottom === lit - 1 ? 1 : 0.38 + Math.random() * 0.4) : 'rgba(255,255,255,0.045)';
      ctx.fillRect(x * step, y * step, cell, cell);
    }
  }
}
/** Dim static for a screen with no machine behind it. */
export function drawStatic(canvas, { rows = 10, cols = 40 } = {}) {
  const cell = 4, gap = 1, step = cell + gap;
  canvas.width = cols * step - gap; canvas.height = rows * step - gap;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() < 0.08 ? 0.14 : 0.04})`; ctx.fillRect(x * step, y * step, cell, cell); }
}

const PHASE = { loading: 'LOADING MODELS', curriculum: 'PLANNING', exam: 'WRITING EXAM', baseline: 'BASELINE EXAM', practice: 'TEACHER WRITING', attempt: 'STUDENT TRYING', training: 'TRAINING', testing: 'SITTING EXAM', saving: 'SAVING', booting: 'BOOTING', stopping: 'SAVING', asleep: 'ASLEEP', waiting: 'WAITING FOR FUEL' };
export const phaseLabel = (m) => PHASE[m.phase] || String(m.phase || '').toUpperCase();
const gpuShort = (g) => `${esc(String(g.name || 'GPU').replace(/^NVIDIA |GeForce /g, ''))}${g.vramGb ? ` · ${g.vramGb}GB` : ''}`;

/** The small monitor on a model card (and the frame of the big one). m = the model's row from the API. */
export function screenHTML(m, { big = false } = {}) {
  const g = m.gpu, live = m.state === 'training', cls = live ? 'on' : g ? 'boot' : 'off';
  const top = g
    ? `<span class="rec">${live ? 'LIVE' : 'BOOT'}</span><span class="scr-gpu">${gpuShort(g)}</span><span class="scr-r">${g.util === null || g.util === undefined ? '' : `${Math.round(g.util)}%`}${g.temp ? ` · ${Math.round(g.temp)}°C` : ''}</span>`
    : `<span class="rec">OFF</span><span class="scr-gpu">NO MACHINE</span><span class="scr-r"></span>`;
  let body;
  if (g) {
    const lines = (m.screen?.lines || []).slice(big ? -8 : -4);
    body = `<canvas class="px" data-load></canvas><div class="scr-log">${lines.length ? lines.map((l) => `<p>${esc(l)}</p>`).join('') : `<p>${esc(m.note || 'Waiting for the machine to report…')}</p>`}<p class="cur">▌</p></div>`;
  } else {
    body = `<canvas class="px" data-static></canvas><div class="nosig"><b>NO SIGNAL</b><span>${m.state === 'waiting' ? 'no machine yet' : 'asleep'}${m.needUsd > 0 ? ` · needs $${m.needUsd.toFixed(2)} to wake` : ' · looking for a machine'}</span></div>`;
  }
  const bot = g ? `<span>GEN ${m.gen || 0} · ${esc(phaseLabel(m))}</span><span>$${Number(g.dph || 0).toFixed(3)}/h · ${m.keptOn && m.runwayHours < 1 ? 'kept on' : `${runway(m.runwayHours)} left`}</span>` : `<span>GEN ${m.gen || 0} · ${esc(phaseLabel(m))}</span><span>checkpoint kept</span>`;
  return `<div class="scr ${cls}${big ? ' big' : ''}"><div class="scr-top">${top}</div><div class="scr-body">${body}</div><div class="scr-bot">${bot}</div></div>`;
}
/** Paints the pixel canvases inside rendered screens. utilOf(el) gives the load series for a screen. */
export function paintScreens(root, utilOf) {
  for (const c of root.querySelectorAll('canvas[data-load]')) drawLoad(c, utilOf(c) || [], { cols: c.closest('.big') ? 72 : 40, rows: c.closest('.big') ? 12 : 10 });
  for (const c of root.querySelectorAll('canvas[data-static]')) drawStatic(c, { cols: c.closest('.big') ? 72 : 40, rows: c.closest('.big') ? 12 : 10 });
}

/** The hero's background: a field of cells, more of them lit amber the harder the rented machines are working (load 0..1). */
export function drawField(canvas, load = 0) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d'), step = 9, cell = 6, lit = 0.03 + Math.min(1, load) * 0.34;
  ctx.clearRect(0, 0, w, h);
  for (let x = (w % step) / 2; x < w; x += step) for (let y = (h % step) / 2; y < h; y += step) {
    const r = Math.random();
    ctx.fillStyle = r < lit ? rgba(AMBER, 0.25 + Math.random() * 0.75) : rgba([255, 255, 255], r < lit + 0.06 ? 0.11 : 0.04);
    ctx.fillRect(x, y, cell, cell);
  }
}

/**
 * The hero's pixel wall: every machine training right now is a block of cells lit by its real load;
 * the rest of the wall idles. machines = [{ symbol, util }].
 */
export function drawWall(canvas, machines) {
  const cell = 5, gap = 2, step = cell + gap, cols = 84, rows = 22;
  canvas.width = cols * step - gap; canvas.height = rows * step - gap;
  const ctx = canvas.getContext('2d');
  const per = machines.length ? Math.max(4, Math.min(14, Math.floor(cols / machines.length))) : 0;
  for (let x = 0; x < cols; x++) {
    const mi = per ? Math.floor(x / per) : -1, mch = mi >= 0 && mi < machines.length && x % per !== per - 1 ? machines[mi] : null;
    for (let y = 0; y < rows; y++) {
      let a = 0.04, c = [255, 255, 255];
      if (mch) {
        const lit = Math.random() * 100 < (mch.util ?? 50);
        if (lit) { c = AMBER; a = 0.3 + Math.random() * 0.7; } else a = 0.07;
      } else if (Math.random() < 0.012) a = 0.16;
      ctx.fillStyle = rgba(c, a);
      ctx.fillRect(x * step, y * step, cell, cell);
    }
  }
  return per ? machines.slice(0, Math.floor(cols / per)).map((m, i) => ({ symbol: m.symbol, left: (i * per * step) / canvas.width * 100, width: ((per - 1) * step) / canvas.width * 100 })) : [];
}
