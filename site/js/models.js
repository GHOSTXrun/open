// The models directory: every model with its use, price, GPU and cost, searchable and sortable.
import { shared, refreshState, every, alive, avatar, gain, stateBadge, pageSignal } from './app.js';
import { esc, $, num, compact, usd, score, runway } from './ui.js';

let q = '', status = 'all', kind = 'all', sort = 'chats7d', dir = -1;

const SORTS = {
  name: ['Name', (c) => c.name.toLowerCase()],
  score: ['Exam score', (c) => c.model.best ?? -1],
  gain: ['Most improved', (c) => gain(c.model) ?? -1e9],
  chats7d: ['Messages this week', (c) => c.chats7d * 1e9 + c.chats],
  chats: ['Messages, all time', (c) => c.chats],
  dph: ['GPU price', (c) => c.model.gpu?.dph ?? -1],
  spent: ['GPU cost so far', (c) => c.model.spentUsd],
  fuel: ['Fuel left', (c) => c.model.budgetUsd],
  new: ['Newest', (c) => c.launchedAt || 0],
};
const STATUS = [['all', 'All models', () => true], ['open', 'Answering now', (c) => c.model.awake], ['live', 'On a GPU', (c) => !!c.model.gpu], ['off', 'Asleep', (c) => !c.model.gpu]];
const KIND = [['all', 'All', () => true], ['coin', 'With a coin', (c) => !c.solo], ['solo', 'Without a coin', (c) => c.solo]];

/** Fourteen days of answers as small bars; the last seven are this week. */
function bars(days) {
  const max = Math.max(1, ...days);
  return `<div class="md-bars">${days.map((n, i) => `<i class="${i >= 7 ? 'w' : ''}" style="height:${n ? Math.max(12, (n / max) * 100) : 6}%"></i>`).join('')}</div>`;
}
function row(c, r) {
  const m = c.model, g = m.gpu, gn = gain(m);
  return `<a class="md-r" href="/m/${c.mint}" data-link>
    <div class="md-m">${avatar(c, 40)}<div><div class="md-n"><b>${esc(c.name)}</b>${stateBadge(m)}${m.awake ? '<span class="md-on">ANSWERING</span>' : ''}</div>
      <div class="md-id"><code title="API model id">${esc(c.id || c.symbol)}</code><span>${c.solo ? 'no coin' : `$${esc(c.symbol)}${c.mcUsd ? ` · ${usd(c.mcUsd)} cap` : ''}`}</span><span>gen ${num(m.gen)}${m.level > 1 ? ` · level ${m.level}` : ''}</span></div>
      <p>${esc(c.goal)}</p></div></div>
    <div class="md-c" data-l="Exam"><b>${score(m.best)}</b><span>${gn === null ? 'no exam yet' : `<em class="${gn >= 0 ? 'up' : 'dn'}">${gn >= 0 ? '+' : '−'}${Math.abs(gn).toFixed(1)}</em> gained`}</span></div>
    <div class="md-c" data-l="Messages"><b>${compact(c.chats)}</b><span>${compact(c.chats7d)} this week</span>${bars(c.days || [])}</div>
    <div class="md-c" data-l="Price"><b>$${r.usdPerMessage ?? 0.005}</b><span>a message</span><span>${r.freePerDay ?? 15} free a day</span></div>
    <div class="md-c md-x" data-l="GPU">${g ? `<b class="s">${esc(String(g.name || 'GPU'))}</b><span>$${Number(g.dph || 0).toFixed(3)}/h${g.util === null || g.util === undefined ? '' : ` · ${Math.round(g.util)}% load`}</span>` : `<b class="s z">${m.state === 'waiting' ? 'Not rented yet' : 'Asleep'}</b><span>${m.needUsd > 0 ? `needs ${usd(m.needUsd)} to start` : 'no machine'}</span>`}</div>
    <div class="md-c md-x" data-l="GPU cost"><b>${usd(m.spentUsd)}</b><span>${num(m.gpuHours, m.gpuHours < 10 ? 1 : 0)} h trained</span></div>
    <div class="md-c md-y" data-l="Fuel"><b>${usd(Math.max(0, m.budgetUsd))}</b><span>${g ? (m.keptOn && m.runwayHours < 1 ? 'kept on by rewards' : `${runway(m.runwayHours)} left`) : `${usd(c.usageUsd)} from messages`}</span></div>
  </a>`;
}
function listHTML(st) {
  const r = st.rules || shared.rules || {};
  if (!st.coins.length) return `<div class="empty"><div><b>NO MODELS YET</b><p>${st.open === false ? 'GPU rental is not open yet. Every model launched here will be listed on this page with its use, price and GPU cost.' : 'The first model launched here takes the first row.'}</p><a class="btn" href="/launch" data-link>Launch a model</a></div></div>`;
  const s = q.trim().toLowerCase(), fs = STATUS.find((x) => x[0] === status)[2], fk = KIND.find((x) => x[0] === kind)[2], key = SORTS[sort][1];
  const list = st.coins.filter((c) => fs(c) && fk(c) && (!s || `${c.name} ${c.symbol} ${c.goal} ${c.mint}`.toLowerCase().includes(s)))
    .sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
  $('#md-count').textContent = `${num(list.length)} of ${num(st.coins.length)} model${st.coins.length === 1 ? '' : 's'}`;
  if (!list.length) return '<div class="empty flat"><div><b>NOTHING HERE</b><p>No model matches this search and these filters.</p></div></div>';
  const th = (k, label, cls = '') => `<button class="${cls} ${sort === k ? 'on' : ''}" data-sort="${k}">${label}${sort === k ? `<i>${dir < 0 ? '↓' : '↑'}</i>` : ''}</button>`;
  return `<div class="md-r md-th">${th('name', 'Model')}${th('score', 'Exam')}${th('chats7d', 'Messages')}<span>Price</span>${th('dph', 'GPU', 'md-x')}${th('spent', 'GPU cost', 'md-x')}${th('fuel', 'Fuel', 'md-y')}</div>${list.map((c) => row(c, r)).join('')}`;
}
function sumHTML(st) {
  const s = st.stats || {}, c = st.coins, week = c.reduce((a, x) => a + (x.chats7d || 0), 0), on = c.filter((x) => x.model.gpu);
  const cell = (label, value, sub) => `<div><span>${label}</span><b>${value}</b><i>${sub}</i></div>`;
  return cell('MODELS', num(c.length), `${num(c.filter((x) => x.model.awake).length)} answering now`)
    + cell('MESSAGES', compact(s.messages), `${compact(week)} this week`)
    + cell('ON A GPU', num(on.length), on.length ? `from $${Math.min(...on.map((x) => x.model.gpu.dph || 0)).toFixed(3)}/h` : 'no machine rented')
    + cell('PAID TO GPUS', usd(s.gpuUsd), `${compact(s.gpuHours)} GPU hours`);
}
function sideHTML(st) {
  const group = (title, id, items, cur) => `<h5>${title}</h5><div class="md-opt" id="${id}">${items.map(([k, label, f]) => `<button data-k="${k}" class="${cur === k ? 'on' : ''}"><span>${label}</span><i>${num(st.coins.filter(f).length)}</i></button>`).join('')}</div>`;
  const r = st.rules || {};
  return `${group('STATUS', 'md-status', STATUS, status)}${group('TYPE', 'md-kind', KIND, kind)}
    <h5>PRICE</h5><div class="md-box"><div><span>Per message</span><b>$${r.usdPerMessage ?? 0.005}</b></div><div><span>Free each day</span><b>${r.freePerDay ?? 15} per model</b></div><p>The same on the site and through the API. Paid messages go to that model's GPU budget.</p></div>
    <h5>API</h5><div class="md-box"><p>Every model here answers at <code>/v1/chat/completions</code>. Use the code under its name as the model id.</p><a class="btn ghost wide" href="/docs/api" data-link>API docs</a></div>`;
}

export async function models(view, t) {
  view.innerHTML = `<section class="sec md">
    <div class="md-h"><div><h1>MODELS</h1><p>Every model on the network: how much it is used, what a message costs, the GPU it runs on and what that GPU has cost so far.</p></div>
      <a class="btn" href="/launch" data-link>+ Launch a model</a></div>
    <div class="md-sum" id="md-sum"></div>
    <div class="md-g">
      <aside class="md-f" id="md-side"></aside>
      <div class="md-main">
        <div class="md-bar"><div class="md-q"><input id="md-q" placeholder="Search by name, code, goal or address" autocomplete="off" spellcheck="false" value="${esc(q)}"></div>
          <span class="note" id="md-count"></span><div class="grow"></div>
          <label class="sel">Sort <select id="md-sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label></div>
        <div class="md-t" id="md-t"><div class="empty flat"><div><b>LOADING</b></div></div></div>
      </div>
    </div></section>`;
  const paint = () => {
    const st = shared.state; if (!st) return;
    $('#md-sum').innerHTML = sumHTML(st); $('#md-side').innerHTML = sideHTML(st);
    $('#md-count').textContent = ''; $('#md-t').innerHTML = listHTML(st); $('#md-sort').value = sort;
  };
  const load = async () => { try { await refreshState(); if (alive(t)) paint(); } catch (e) { if (!shared.state && alive(t)) $('#md-t').innerHTML = `<div class="empty flat"><div><b>OFFLINE</b><p>${esc(e.message)}</p></div></div>`; } };
  const sig = { signal: pageSignal() };
  $('#md-q').addEventListener('input', (e) => { q = e.target.value; paint(); }, sig);
  $('#md-sort').addEventListener('change', (e) => { sort = e.target.value; dir = sort === 'name' ? 1 : -1; paint(); }, sig);
  $('#md-side').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    if (b.parentElement.id === 'md-status') status = b.dataset.k; else kind = b.dataset.k;
    paint();
  }, sig);
  $('#md-t').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]'); if (!b) return;
    if (sort === b.dataset.sort) dir = -dir; else { sort = b.dataset.sort; dir = sort === 'name' ? 1 : -1; }
    paint();
  }, sig);
  if (shared.state) paint();
  await load(); every(5000, load);
}
