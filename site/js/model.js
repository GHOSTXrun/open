// A model's page: its GPU screen live, a chat with the model, how it improved, its fuel, burning for messages,
// trading, and what it learns from.
import { get, post } from './api.js';
import * as wallet from './wallet.js';
import { esc, $, short, num, compact, usd, solAmt, score, runway, ago, clock, countdown, toast } from './ui.js';
import { drawLoad, drawStatic, phaseLabel } from './screen.js';
import { mountChat } from './chat.js';
import { shared, every, alive, avatar, gain, stateBadge, requireWallet, act, nav, pageSignal, openTopup, loadAccount } from './app.js';

const STEPS = [['practice', 'TEACHER WRITES', 'new exercises on the weakest topics'], ['attempt', 'STUDENT TRIES', 'the teacher marks every answer'], ['training', 'TRAINING', 'mistakes twice, plus a replay'], ['testing', 'EXAM DECIDES', 'keep it only if it is not worse']];
const SETUP = { loading: 'Downloading the models onto the GPU', curriculum: 'The teacher is planning what to teach', exam: 'The teacher is writing the exam', baseline: 'The untrained model sits the exam', booting: 'The machine is starting', saving: 'Saving a checkpoint' };
const segs = (pct, n = 24) => `<div class="segs">${Array.from({ length: n }, (_, i) => `<i class="${i < Math.round((pct || 0) / 100 * n) ? 'on' : ''}"></i>`).join('')}</div>`;
const gpuName = (g) => esc(String(g?.name || 'GPU').replace(/^NVIDIA |GeForce /g, ''));

function chart(hist, base) {
  if (hist.length < 2) return '<div class="chart-empty">The curve appears after the first generations.</div>';
  const W = 900, H = 240, P = 8, vals = hist.flatMap((h) => [h.s, h.b]).concat(base ?? []).filter((v) => v !== null && v !== undefined);
  const lo = Math.max(0, Math.min(...vals) - 6), hi = Math.min(100, Math.max(...vals) + 6), n = hist.length - 1;
  const x = (i) => (i / n * (W - 2 * P) + P).toFixed(1), y = (v) => (H - P - (v - lo) / (hi - lo || 1) * (H - 2 * P)).toFixed(1);
  const best = hist.map((h, i) => `${i ? 'L' : 'M'}${x(i)} ${y(h.b ?? h.s)}`).join(' ');
  const dots = hist.map((h, i) => `<rect x="${x(i) - 2.5}" y="${y(h.s) - 2.5}" width="5" height="5" class="${h.k ? 'kept' : 'drop'}"><title>generation ${h.g}: exam ${h.s}${h.k ? '' : ' (thrown away)'}</title></rect>`).join('');
  const levels = hist.map((h, i) => (i && h.v !== hist[i - 1].v ? `<path d="M${x(i)} 0V${H}" class="lvl"/><text x="${Number(x(i)) + 6}" y="14" class="lvl-t">LEVEL ${h.v} · HARDER EXAM</text>` : '')).join('');
  const grid = [0.25, 0.5, 0.75].map((f) => `<path d="M0 ${(H * f).toFixed(0)}H${W}" class="grid"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart">${grid}${base !== null && base !== undefined ? `<path d="M0 ${y(base)}H${W}" class="base"/>` : ''}<path d="${best} L${x(n)} ${H} L${x(0)} ${H}Z" class="area"/><path d="${best}" class="line"/>${dots}${levels}</svg>
    <div class="chart-k"><span><i class="k1"></i>best version</span><span><i class="k2"></i>each generation's exam</span><span><i class="k3"></i>thrown away</span>${base !== null && base !== undefined ? `<span><i class="k4"></i>untrained base model (${score(base)})</span>` : ''}</div>`;
}

function monitor(c) {
  const m = c.model, g = m.gpu;
  if (!g) {
    return `<div class="mon off"><div class="mon-top"><span class="rec">OFF</span><b>NO MACHINE</b><span class="grow"></span><span>GEN ${num(m.gen)}</span></div>
      <div class="mon-off"><canvas class="px" id="mon-static"></canvas><div class="nosig"><b>NO SIGNAL</b><span>${m.state === 'waiting' ? 'This model has never had a GPU yet.' : c.solo ? 'The GPU budget ran out. The last checkpoint is kept, training resumes from it.' : 'The coin stopped paying rewards and the budget ran out. The last checkpoint is kept: the next reward or any fuel wakes it.'}</span>
      <span>${m.needUsd > 0 ? `Needs <em>$${m.needUsd.toFixed(2)}</em> more to rent a machine.` : esc(m.poolNote || 'Looking for a machine…')}</span><button class="btn" data-go="fuel">Add GPU fuel</button></div></div></div>`;
  }
  const step = STEPS.findIndex((s) => s[0] === m.phase);
  return `<div class="mon ${m.state === 'training' ? 'on' : 'boot'}"><div class="mon-top"><span class="rec" id="mon-rec">${m.state === 'training' ? 'LIVE' : 'BOOT'}</span><b>${gpuName(g)} · ${g.vramGb} GB</b><span>${esc(g.geo || '')} · $${g.dph.toFixed(3)}/h · up ${runway((Date.now() - g.since) / 3600000)}</span><span class="grow"></span><span id="mon-gen">GEN ${num(m.gen)} · ${esc(phaseLabel(m))}</span></div>
    <div class="gauges" id="gauges"></div>
    <canvas class="px load" id="mon-load"></canvas>
    <div class="steps" id="steps">${step < 0 ? `<div class="setup">${esc(m.boot || SETUP[m.phase] || m.note || 'Starting…')}</div>` : STEPS.map((s, i) => `<div class="${i < step ? 'done' : i === step ? 'on' : ''}"><b>${i + 1} ${s[1]}</b><span>${s[2]}</span></div>`).join('')}</div>
    <div class="term" id="term"><p class="dim">Connecting to the machine…</p></div></div>`;
}
function gaugesHTML(g) {
  const cell = (label, value, unit, pct) => `<div><span>${label}</span><b>${value}<small>${unit}</small></b>${segs(pct)}</div>`;
  if (!g) return cell('LOAD', '—', '', 0) + cell('MEMORY', '—', '', 0) + cell('TEMPERATURE', '—', '', 0) + cell('POWER', '—', '', 0);
  return cell('LOAD', g.util === null ? '—' : Math.round(g.util), '%', g.util) + cell('MEMORY', g.mem ? (g.mem / 1024).toFixed(1) : '—', g.memTotal ? ` / ${(g.memTotal / 1024).toFixed(0)} GB` : '', g.memTotal ? g.mem / g.memTotal * 100 : 0)
    + cell('TEMPERATURE', g.temp === null ? '—' : Math.round(g.temp), '°C', g.temp) + cell('POWER', g.power === null ? '—' : Math.round(g.power), ' W', g.power ? Math.min(100, g.power / 4.5) : 0);
}
const lineClass = (s) => (/new best|restored|Level \d|Curriculum ready/.test(s) ? 'ok' : /thrown away|error|failed|out of memory|released|used up/i.test(s) ? 'bad' : /exam \d/.test(s) ? 'hi' : '');

export async function modelPage(view, mint, t) {
  view.innerHTML = '<section class="sec"><div class="empty"><div><b>LOADING</b></div></div></section>';
  let data;
  const load = () => get('coin', { mint, session: wallet.sessionToken(), wallet: wallet.address() });
  data = await load();
  if (!alive(t)) return;
  if (!data.coin) return pending(view, data, mint, t);
  let c = data.coin, cursor = 0, histN = c.hist.length, tab = 'buy';
  shared.solUsd = data.solUsd || shared.solUsd;

  const head = () => `
    <div class="mh-l">${avatar(c, 64)}<div><h1>${esc(c.name)} <span class="tick">${c.solo ? '' : '$'}${esc(c.symbol)}</span> ${c.solo ? '<span class="badge">NO COIN</span> ' : ''}<span id="badge">${stateBadge(c.model)}</span></h1><p class="goal"><b>GOAL</b> ${esc(c.goal)}</p>
      <div class="mh-links"><button class="lnk" data-copy="${c.mint}">${c.solo ? 'model id ' : ''}${short(c.mint)} ⧉</button>${c.solo ? '' : `<a class="lnk" href="https://pump.fun/coin/${c.mint}" target="_blank" rel="noopener">pump.fun ↗</a>`}${c.links.twitter ? `<a class="lnk" href="${esc(c.links.twitter)}" target="_blank" rel="noopener">X ↗</a>` : ''}${c.links.telegram ? `<a class="lnk" href="${esc(c.links.telegram)}" target="_blank" rel="noopener">Telegram ↗</a>` : ''}${c.links.website ? `<a class="lnk" href="${esc(c.links.website)}" target="_blank" rel="noopener">Website ↗</a>` : ''}<span class="dim">launched ${ago(c.launchedAt)} by ${short(c.launcher)}</span></div>
      <div class="mh-act"><a class="btn" href="/chat/${esc(c.mint)}" data-link>Chat with it</a>${c.solo ? '' : '<button class="btn ghost" data-go="trade">Trade</button>'}<button class="btn ghost" data-go="fuel">Add GPU fuel</button><button class="btn ghost" data-go="know">What it learns from</button><button class="btn ghost" data-copy="${esc(c.id)}" title="Copy this model's API id">API id · ${esc(c.id)} ⧉</button></div></div></div>
    ${c.solo ? `<div class="mh-r"><div><span>FUNDED</span><b>${usd(c.money.balanceUsd)}</b></div><div><span>SPENT ON GPU</span><b>${usd(c.model.spentUsd)}</b></div><div><span>MESSAGES</span><b>${compact(c.chats)}</b></div><div><span>PAID BY</span><b>BALANCE</b></div></div>` : `<div class="mh-r"><div><span>MKT CAP</span><b>${c.mcUsd ? usd(c.mcUsd) : '—'}</b></div><div><span>24H VOL</span><b>${usd(c.vol24Usd)}</b></div><div><span>24H</span><b class="${c.chg24 >= 0 ? 'up' : 'dn'}">${c.chg24 ? `${c.chg24 >= 0 ? '+' : ''}${c.chg24.toFixed(1)}%` : '—'}</b></div><div><span>${c.phase === 'curve' ? 'BONDING CURVE' : 'BONDED'}</span><b>${c.phase === 'curve' ? `${c.progressPct.toFixed(0)}%` : '✓'}</b></div></div>`}`;

  const improve = () => {
    const m = c.model, g = gain(m);
    return `<div class="pan-h"><h3>IMPROVEMENT</h3><span class="dim">${m.exam ? `exam of ${m.exam} questions it never trains on` : 'the exam is written when its GPU first starts'}${m.level > 1 ? ` · level ${m.level}` : ''}</span></div>
      <div class="imp"><div class="imp-s"><span>BEST EXAM SCORE</span><b>${score(m.best)}</b><i>${g === null ? 'no exam yet' : `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)} since untrained (${score(m.base)})`}</i></div>
        <div class="imp-f"><div><span>GENERATIONS</span><b>${num(m.gen)}</b></div><div><span>KEPT / THROWN AWAY</span><b>${num(m.kept)} / ${num(m.rejected)}</b></div><div><span>EXERCISES TRAINED</span><b>${compact(m.examples)}</b></div><div><span>LAST EXAM</span><b>${score(m.score)}</b></div></div></div>
      ${chart(c.hist, m.base)}
      <div class="pan-h sub"><h3>SAME QUESTION, BEFORE AND AFTER</h3><span class="dim">real exam answers, marked by the teacher</span></div>
      <div class="cmp">${c.samples.length ? c.samples.map((s) => `<div class="cmp-i"><p class="cmp-q">“${esc(s.q)}”</p><div class="cmp-2"><div><h5><span>UNTRAINED</span><em class="${(s.sb ?? 0) >= 6 ? 'up' : 'dn'}">${s.sb ?? '—'}/10</em></h5><p>${esc(s.base) || '<i class="dim">(no answer)</i>'}</p></div><div class="now"><h5><span>GENERATION ${num(s.g)}</span><em class="${(s.sn ?? 0) >= 6 ? 'up' : 'dn'}">${s.sn ?? '—'}/10</em></h5><p>${esc(s.now) || '<i class="dim">(no answer)</i>'}</p></div></div></div>`).join('') : '<p class="dim pad">Appears after the model has sat its first exam.</p>'}</div>`;
  };

  // The growth ladder: which size of model it is now, and what the next size is waiting for.
  const growth = () => {
    const m = c.model, gr = m.growth, nx = gr.next, tick = (ok) => `<em class="${ok ? 'up' : 'dim'}">${ok ? '✓' : '·'}</em>`;
    const cells = gr.stages.map((s) => `<div class="${s.n === gr.stage ? 'on' : s.n < gr.stage ? 'done' : ''}"><span>STAGE ${s.n}${s.n === gr.stage ? ' · NOW' : s.n < gr.stage ? ' · PASSED' : ''}</span><b>${esc(s.size)}</b><i>${s.n === 1 ? 'every model starts here' : `needs $${s.needUsd} of GPU budget${s.big ? ' · bigger machine' : ''}`}</i></div>`).join('');
    const body = gr.growing ? `<p class="fine top"><b class="up">UPGRADE IN PROGRESS.</b> A ${esc(nx?.size || '')} model is studying everything this one learned from. This one keeps answering until the bigger one beats it on the same exam. If it does not, nothing changes.</p>`
      : !nx ? '<p class="fine top">This model is at the largest stage there is today.</p>'
        : `<div class="rows grow-r"><div><span>${tick(nx.gens >= nx.gensNeed)} Trained for at least ${num(nx.gensNeed)} generations</span><b>${num(nx.gens)}</b></div>
          <div><span>${tick(nx.stale >= nx.staleNeed)} Stopped improving at this size (${num(nx.staleNeed)} generations with no new best)</span><b>${num(Math.min(nx.stale, nx.staleNeed))} / ${num(nx.staleNeed)}</b></div>
          <div><span>${tick(m.budgetUsd >= nx.needUsd)} GPU budget covers the upgrade</span><b>${usd(Math.max(0, m.budgetUsd))} / $${nx.needUsd}</b></div></div>
          <p class="fine">${nx.retryAt ? `The last attempt did not beat the current model, so it stayed. Next attempt in about ${(() => { const h = Math.max(1, Math.round((nx.retryAt - Date.now()) / 3600000)); return h >= 36 ? `${Math.round(h / 24)} days` : `${h} hour${h === 1 ? '' : 's'}`; })()}. ` : ''}When all three are true it grows to stage ${nx.n} by itself. The bigger model studies every stored exercise and takes over only if it scores higher on the same exam, so nothing learned is lost. <a href="/docs/growth" data-link>How growth works</a></p>`;
    return `<div class="pan-h"><h3>GROWTH</h3><span class="dim">stage ${gr.stage} of ${gr.stages.length} · ${esc(gr.size)} model${gr.reachedAt ? ` · reached ${ago(gr.reachedAt)}` : ''}</span></div><div class="pad"><div class="stg">${cells}</div>${body}</div>`;
  };

  const fuel = () => {
    const m = c.model, $$ = c.money;
    return `<div class="pan-h"><h3>GPU FUEL</h3><span class="dim" id="next-claim"></span></div>
      <div class="pad"><div class="big-n"><span>${m.gpu ? 'RUNWAY' : 'BUDGET'}</span><b>${m.gpu ? (m.keptOn && m.runwayHours < 1 ? 'KEPT ON' : runway(m.runwayHours)) : usd(Math.max(0, m.budgetUsd))}</b><i>${m.gpu ? (m.keptOn ? `${usd(Math.max(0, m.budgetUsd))} budget · stays on while the coin pays rewards` : `${usd(Math.max(0, m.budgetUsd))} left at $${(m.gpu.dph).toFixed(3)}/h`) : m.needUsd > 0 ? `needs $${m.needUsd.toFixed(2)} more to wake` : 'enough to wake: looking for a machine'}</i></div>
      ${segs(Math.min(100, Math.max(0, m.budgetUsd) / Math.max(shared.rules?.startUsd || 1.5, m.spentUsd / 20 || 1) * 10), 30)}
      <div class="rows">${c.solo ? '' : `<div><span>Creator rewards collected</span><b>${solAmt($$.rewardsSol)}</b></div><div><span>Waiting to be collected</span><b>${solAmt($$.unclaimedSol)}</b></div><div><span>SOL added by people</span><b>${solAmt($$.fuelSol)}</b></div>`}<div><span>Moved in from account balances</span><b>${usd($$.balanceUsd)}</b></div><div><span>Earned from paid messages</span><b>${usd($$.usageUsd)}</b></div><div><span>Spent on GPU so far</span><b>${usd(m.spentUsd)} · ${num(m.gpuHours, 1)} h</b></div></div>
      ${c.solo ? '' : '<div class="inrow"><input id="fuel-sol" inputmode="decimal" placeholder="0.1" value="0.1"><span>SOL</span><button class="btn" id="fuel-go">Add GPU fuel</button></div>'}
      <div class="inrow"><input id="fb-usd" inputmode="decimal" placeholder="5" value="5"><span>USD</span><button class="btn ${c.solo ? '' : 'ghost'}" id="fb-go">Fund from balance</button></div>
      <p class="fine">Goes straight into this model's GPU budget (after the ${shared.rules?.platformPct ?? 10}% platform cut). It cannot be taken back out.${c.solo ? ' This model has no coin: it runs only on what is moved in from account balances and on its paid messages.' : ''}</p>
      ${$$.fuels.length ? `<div class="mini">${$$.fuels.slice(0, 5).map((f) => `<div><span>${esc(f.wallet)}</span><b>${f.usd ? usd(f.usd) : solAmt(f.lamports / 1e9)}</b><time>${ago(f.t)}</time></div>`).join('')}</div>` : ''}</div>`;
  };
  const balRow = () => `<div><span>Your account balance</span><b>${wallet.sessionToken() ? `${usd(c.me.balanceUsd || 0)} · ${num(Math.floor((c.me.balanceUsd || 0) / (shared.rules?.usdPerMessage ?? 0.005)))} messages` : '<button class="lnk" id="signin">sign in to see</button>'}</b></div>`;
  const burn = () => (c.solo ? `<div class="pan-h"><h3>MORE MESSAGES</h3><span class="dim">$${(shared.rules?.usdPerMessage ?? 0.005).toFixed(3)} a message after the free ones</span></div>
      <div class="pad"><div class="rows"><div><span>Free messages left today</span><b>${num(c.me.freeLeft)} / ${shared.rules?.freePerDay ?? 15}</b></div>${balRow()}</div>
      <button class="btn wide" id="bal-add">Add balance</button>
      <p class="fine">Paid messages come out of your account balance and go into this model's GPU budget. The same balance works through the API.</p></div>`
    : `<div class="pan-h"><h3>MORE MESSAGES</h3><span class="dim">${num(c.burn.tokens)} ${esc(c.symbol)} burned so far</span></div>
      <div class="pad"><div class="rows"><div><span>Free messages left today</span><b>${num(c.me.freeLeft)} / ${shared.rules?.freePerDay ?? 15}</b></div><div><span>Messages from burned ${esc(c.symbol)}</span><b>${wallet.sessionToken() ? num(c.me.credits) : '—'}</b></div>${balRow()}</div>
      <button class="btn ghost wide" id="bal-add">Add balance</button>
      <p class="fine">Two ways to pay after the free messages: your account balance ($${(shared.rules?.usdPerMessage ?? 0.005).toFixed(3)} a message, used first after burned-token messages run out), or burn ${esc(c.symbol)} below.</p>
      <div class="inrow"><input id="burn-n" inputmode="numeric" placeholder="100000"><span>${esc(c.symbol)}</span><button class="btn" id="burn-go">Burn</button></div>
      <p class="fine" id="burn-q">Burned tokens are destroyed for good. One message costs $${(shared.rules?.usdPerMessage ?? 0.005).toFixed(3)} of ${esc(c.symbol)} at the price of the moment${c.tokenUsd ? ` (about ${num(Math.ceil((shared.rules?.usdPerMessage ?? 0.005) / c.tokenUsd))} tokens)` : ''}.</p>
      <div class="inrow"><input id="bb-sol" inputmode="decimal" placeholder="0.05"><span>SOL</span><button class="btn ghost" id="bb-go">Buy &amp; burn</button></div>
      <p class="fine">No tokens? Pay in SOL: your wallet buys ${esc(c.symbol)} and burns it right away (two signatures).</p></div>`);
  const trade = () => `<div class="pan-h"><h3>TRADE</h3><span class="dim">${wallet.address() ? `you hold ${compact(Number(data.walletTokens) / 1e6)} ${esc(c.symbol)} · ${(data.walletLamports / 1e9).toFixed(3)} SOL` : 'every trade feeds the GPU'}</span></div>
      <div class="pad"><div class="seg wide" id="tr-tab"><button data-t="buy" class="${tab === 'buy' ? 'on' : ''}">Buy</button><button data-t="sell" class="${tab === 'sell' ? 'on' : ''}">Sell</button></div>
      ${tab === 'buy' ? `<div class="quick" id="tr-q">${[0.1, 0.5, 1, 2].map((v) => `<button data-v="${v}">${v} SOL</button>`).join('')}</div><div class="inrow"><input id="tr-a" inputmode="decimal" placeholder="0.1" value="0.1"><span>SOL</span><button class="btn" id="tr-go">Buy ${esc(c.symbol)}</button></div>`
    : `<div class="quick" id="tr-q">${[25, 50, 75, 100].map((v) => `<button data-v="${v}">${v}%</button>`).join('')}</div><div class="inrow"><input id="tr-a" inputmode="numeric" placeholder="50" value="50"><span>% of your bag</span><button class="btn" id="tr-go">Sell</button></div>`}
      <p class="fine">Signed in your own wallet and traded on pump.fun. The coin's creator rewards from every trade are what pay for this GPU.</p></div>`;
  // Everything the model learns from, in one place: what it found by itself, and what its creator gave it.
  const srcRow = (s, own) => `<div><span>${own ? '🔎' : s.kind === 'url' ? '🔗' : '📄'} ${s.url ? `<a class="lnk" href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.name)}</a>` : esc(s.name)}</span><b>${own ? 'found by itself' : 'from its creator'}</b><time>${ago(s.t)}</time></div>`;
  const knowledge = () => {
    const rows = [...c.sources.map((s) => ({ s, own: false })), ...c.found.map((s) => ({ s, own: true }))].sort((a, b) => b.s.t - a.s.t);
    return `<div class="pan-h"><h3>WHAT IT LEARNS FROM</h3><span class="dim">${num(c.foundTotal)} page${c.foundTotal === 1 ? '' : 's'} found by itself · ${c.sources.length} from its creator</span></div>
      <div class="pad"><div class="know"><div><b>1</b><span>It writes its own exercises and exams from its goal, all day, with nobody helping.</span></div><div><b>2</b><span>Every few generations it looks up its weakest topics online and keeps the pages that pass a check.</span></div><div><b>3</b><span>In chat it reads any link or Solana token address you paste, live, before it answers.</span></div><div><b>4</b><span>A 👍 or 👎 on an answer becomes a lesson. ${num(c.lessons.used)} used so far${c.lessons.queued ? `, ${num(c.lessons.queued)} waiting` : ''}.</span></div></div>
      ${rows.length ? `<div class="mini know-l">${rows.slice(0, 14).map((r) => srcRow(r.s, r.own)).join('')}</div>` : '<p class="fine top">Nothing in its library yet. The first pages appear after its first generation.</p>'}
      ${c.me.isLauncher ? `<div class="know-add"><h5>ADD TO ITS KNOWLEDGE</h5><input id="s-url" placeholder="https:// link to a page it should know (docs, article, FAQ)"><textarea id="s-text" rows="3" placeholder="…or paste text here"></textarea><div class="know-btns"><label class="btn ghost" for="s-file">Load a text file</label><input type="file" id="s-file" accept=".txt,.md,.csv,.json,.html,text/*" hidden><button class="btn" id="s-go">Add</button></div><p class="fine">It is read at once, used in its answers straight away, and trained on from the next generation.</p></div>` : `<p class="fine">Its creator can add links and text here. Everyone else teaches it with 👍 and 👎 in the chat.</p>`}</div>`;
  };
  const facts = () => { const m = c.model; return `<div class="pan-h"><h3>UNDER THE HOOD</h3></div><div class="pad"><div class="rows">
      <div><span>Model being trained</span><b>${esc(m.student)}</b></div><div><span>Teacher model</span><b>${esc(m.teacher)}</b></div><div><span>Topics in the curriculum</span><b>${num(m.topics)}</b></div><div><span>Exercises it keeps for replay</span><b>${num(m.dataset)}</b></div><div><span>Training steps</span><b>${num(m.step)}</b></div>
      <div><span>Last checkpoint</span><b>${m.checkpoint ? `gen ${num(m.checkpoint.gen)} · ${m.checkpoint.mb.toFixed(0)} MB · ${ago(m.checkpoint.at)}` : 'none yet'}</b></div><div><span>Machines rented so far</span><b>${num(m.wakes)}</b></div><div><span>Messages answered</span><b>${num(c.chats)}</b></div>
      ${c.solo ? '<div><span>Coin</span><b>none · paid from balances</b></div>' : `<div><span>Creator wallet (held by the platform)</span><b><a class="lnk" href="https://solscan.io/account/${c.creatorWallet}" target="_blank" rel="noopener">${short(c.creatorWallet)} ↗</a></b></div>`}<div><span>API model id</span><b><button class="lnk" data-copy="${esc(c.id)}">${esc(c.id)} ⧉</button></b></div></div>
      <pre class="code api-x">curl ${esc(shared.rules?.siteUrl || location.origin)}/v1/chat/completions \\
  -H "Authorization: Bearer YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${esc(c.id)}","messages":[{"role":"user","content":"Hello"}]}'</pre>
      <p class="fine"><a href="/docs/api" data-link>API docs</a> · keys are made on the <a href="/account" data-link>account page</a>.</p>
      <div class="dl"><h5>THE MODEL'S FILES</h5>${c.me.isLauncher ? (m.checkpoint ? `<button class="btn ghost wide" id="dl-go">Download generation ${num(m.checkpoint.gen)} · ${m.checkpoint.mb.toFixed(0)} MB</button><p class="fine">You created this model, so its files are yours to take: the trained weights, every exercise it learned from, its exam, and a <code>chat.py</code> that runs it on any computer (<code>pip install torch transformers peft</code>, then <code>python chat.py</code>). <a href="/docs/download" data-link>Running it yourself</a></p>` : '<p class="fine">You can download the model\'s files here once its first version is saved, right after the first generation.</p>') : '<p class="fine">The wallet that created this model can download its files (trained weights, data, a script to run it) and run it anywhere.</p>'}</div>
      <p class="fine">The teacher marks the exam, so the model climbs toward the teacher's level and then slows down. Harder exam levels keep it moving, but no model improves without limit.</p></div>`; };

  view.innerHTML = `<section class="mhead" id="mhead">${head()}</section>
    <section class="mgrid"><div class="col">
        <div class="pan" id="p-mon">${monitor(c)}</div>
        <div class="pan" id="p-imp">${improve()}</div>
        <div class="pan" id="p-grow">${growth()}</div>
        <div class="pan" id="p-know">${knowledge()}</div>
        <div class="pan" id="p-facts">${facts()}</div>
      </div><div class="col">
        <div class="pan chat" id="p-chat"><div class="pan-h"><h3>CHAT</h3><span class="dim" id="chat-q"></span><span class="grow"></span><button class="lnk" id="chat-new">clear</button><a class="lnk" href="/chat/${esc(mint)}" data-link>full screen ⤢</a></div><div class="chat-b" id="chat-b"></div><form class="chat-f" id="chat-f"><input id="chat-i" maxlength="2000" autocomplete="off" placeholder="Ask it something about its goal…"><button class="btn" id="chat-s">Send</button></form></div>
        <div class="pan" id="p-fuel">${fuel()}</div>
        <div class="pan" id="p-burn">${burn()}</div>
        ${c.solo ? '' : `<div class="pan" id="p-trade">${trade()}</div>`}
      </div></section>`;

  // ---- the live screen ----
  const term = () => $('#term');
  const paintMon = (live) => {
    const m = live.model;
    if (!!m.gpu !== !!c.model.gpu || (m.gpu && c.model.state !== m.state && (m.state === 'training' || c.model.state === 'training'))) { c.model = { ...c.model, ...m }; $('#p-mon').innerHTML = monitor(c); cursor = 0; }
    c.model = { ...c.model, ...m };
    $('#badge').innerHTML = stateBadge(m);
    if (!m.gpu) { const cv = $('#mon-static'); if (cv) drawStatic(cv, { cols: 96, rows: 30 }); return; }
    $('#gauges').innerHTML = gaugesHTML(live.gpuNow);
    drawLoad($('#mon-load'), live.series.map((x) => x.u ?? 0), { cols: 120, rows: 9, on: true });
    $('#mon-gen').textContent = `GEN ${num(m.gen)} · ${phaseLabel(m)}`;
    const step = STEPS.findIndex((s) => s[0] === m.phase);
    $('#steps').innerHTML = step < 0 ? `<div class="setup">${esc(SETUP[m.phase] || m.note || 'Starting…')}</div>` : STEPS.map((s, i) => `<div class="${i < step ? 'done' : i === step ? 'on' : ''}"><b>${i + 1} ${s[1]}</b><span>${i === step && m.note ? esc(m.note) : s[2]}</span></div>`).join('');
    if (live.logs.length) {
      const el = term(), stick = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      if (!cursor) el.innerHTML = '';
      el.insertAdjacentHTML('beforeend', live.logs.map((l) => `<p class="${lineClass(l.s)}"><time>${clock(l.t)}</time>${esc(l.s)}</p>`).join(''));
      while (el.children.length > 300) el.firstChild.remove();
      cursor = live.logs[live.logs.length - 1].i;
      if (stick) el.scrollTop = el.scrollHeight;
    } else if (!cursor) term().innerHTML = '<p class="dim">The machine has not reported yet…</p>';
  };
  const tickLive = async () => {
    try {
      const live = await get('live', { mint, after: cursor });
      if (!alive(t)) return;
      paintMon(live);
      if (live.hist !== histN) { histN = live.hist; await reload(['p-imp', 'p-grow', 'p-fuel', 'p-facts']); }
    } catch { /* next tick */ }
  };
  const reload = async (ids = ['p-imp', 'p-grow', 'p-fuel', 'p-burn', 'p-trade', 'p-know', 'p-facts']) => {
    try { data = await load(); } catch { return; }
    if (!alive(t) || !data.coin) return;
    const keep = c.model; c = data.coin; c.model = { ...c.model, screen: keep.screen };
    const parts = { 'p-imp': improve, 'p-grow': growth, 'p-fuel': fuel, 'p-burn': burn, 'p-trade': trade, 'p-know': knowledge, 'p-facts': facts };
    for (const id of ids) { const el = $(`#${id}`); if (el && !el.contains(document.activeElement)) el.innerHTML = parts[id](); }
    $('#mhead').innerHTML = head();
    quota();
  };
  const quota = () => { $('#chat-q').textContent = `${c.me.freeLeft} free${c.me.credits ? ` · ${num(c.me.credits)} from burns` : ''}${c.me.balanceUsd ? ` · ${usd(c.me.balanceUsd)} balance` : ''}`; };
  quota();
  await tickLive();
  every(2000, tickLive);
  every(20000, () => reload(['p-imp', 'p-grow', 'p-fuel', 'p-facts']));
  every(90000, () => reload(['p-know']));
  every(1000, () => { const el = $('#next-claim'); if (el && c.money.nextClaimAt) el.textContent = `next reward pickup ${countdown(c.money.nextClaimAt)}`; });

  // ---- chat ----
  const chat = mountChat({
    box: $('#chat-b'), form: $('#chat-f'), input: $('#chat-i'), mint, alive: () => alive(t),
    empty: () => `<div class="chat-0"><b>${c.model.awake ? 'IT IS AWAKE' : c.model.gpu ? 'LOADING ON ITS GPU' : 'IT IS ASLEEP'}</b><p>${c.model.awake ? `You are talking to the best version so far (generation ${num(c.model.gen)}). It answers from the same GPU that is training it.` : c.model.gpu ? 'The model answers as soon as it is loaded. Usually a few minutes after the machine starts.' : c.solo ? 'The model can only answer while its GPU is running. Fund it from an account balance to wake it.' : 'The model can only answer while its GPU is running. Add GPU fuel or trade the coin to wake it.'}</p>${c.model.awake ? '<p class="dim">Paste a link or a Solana token address and it reads it live before answering.</p>' : ''}</div>`,
    onQuota: (out) => { c.me.freeLeft = out.freeLeft; c.me.credits = out.credits; c.me.balanceUsd = wallet.sessionToken() ? out.balanceUsd : 0; quota(); },
    onPay: () => $('#p-burn').scrollIntoView({ behavior: 'smooth', block: 'center' }),
  });
  $('#chat-new').addEventListener('click', () => chat.clear());
  view.addEventListener('change', async (e) => {
    if (e.target.id !== 's-file' || !e.target.files[0]) return;
    const f = e.target.files[0];
    if (f.size > 400_000) return toast('That file is too large (400 KB at most)', 'error');
    $('#s-text').value = await f.text(); toast(`Loaded ${f.name}. Press Add.`);
  }, { signal: pageSignal() });

  // ---- actions (one listener for the page: panels are re-rendered) ----
  const buy = async (wal, solAmount) => { const { tx } = await post('trade', { mint, wallet: wal, side: 'buy', amount: solAmount, slippage: 15 }); return post('tradesend', { mint, wallet: wal, tx: await wallet.signTransaction(tx) }); };
  const doBurn = async (wal, tokens) => { const p = await post('burn', { mint, wallet: wal, tokens }); return post('burnsend', { mint, wallet: wal, tx: await wallet.signTransaction(p.tx) }); };
  view.addEventListener('click', (e) => {
    const el = e.target.closest('button'); if (!el) return;
    if (el.dataset.copy) { navigator.clipboard?.writeText(el.dataset.copy); return toast('Copied'); }
    if (el.dataset.go) return $(`#p-${el.dataset.go}`)?.scrollIntoView({ behavior: 'smooth', block: el.dataset.go === 'know' ? 'start' : 'center' });
    if (el.dataset.t && el.closest('#tr-tab')) { tab = el.dataset.t; $('#p-trade').innerHTML = trade(); return; }
    if (el.dataset.v && el.closest('#tr-q')) { $('#tr-a').value = el.dataset.v; return; }
    if (el.id === 'signin') return act(el, async () => { await requireWallet(); await wallet.signIn(); await loadAccount(); await reload(); });
    if (el.id === 'bal-add') return openTopup().then(() => reload(['p-burn'])).catch((er) => toast(er.message, 'error'));
    if (el.id === 'fb-go') return act(el, async (say) => {
      await requireWallet(); const session = await wallet.signIn();
      say('Moving…'); const out = await post('fundbal', { mint, session, usd: Number($('#fb-usd').value) });
      toast(`Added $${out.addedUsd.toFixed(2)} of GPU time. Balance left: $${out.balanceUsd.toFixed(2)}`); await loadAccount(); await reload();
    });
    if (el.id === 'fuel-go') return act(el, async (say) => {
      const wal = await requireWallet(), p = await post('fuel', { mint, wallet: wal, sol: Number($('#fuel-sol').value) });
      say('Sign in your wallet…'); const signed = await wallet.signTransaction(p.tx);
      say('Sending…'); const out = await post('fuelsend', { id: p.id, tx: signed });
      toast(`Added $${out.addedUsd.toFixed(2)} of GPU time`); await reload();
    });
    if (el.id === 'burn-go') return act(el, async (say) => {
      const wal = await requireWallet(), n = Math.floor(Number(String($('#burn-n').value).replace(/[, ]/g, '')));
      if (!(n >= 1)) throw new Error('Enter how many tokens to burn');
      say('Sign in your wallet…'); const out = await doBurn(wal, n);
      toast(`Burned. ${num(out.messages)} messages added.`); await wallet.signIn().catch(() => {}); await reload();
    });
    if (el.id === 'bb-go') return act(el, async (say) => {
      const wal = await requireWallet(), amount = Number($('#bb-sol').value);
      if (!(amount >= 0.001)) throw new Error('Enter an amount in SOL');
      const before = BigInt((await load()).walletTokens || '0');
      say('1/2 Sign the buy…'); await buy(wal, amount);
      say('Waiting for your tokens…');
      let got = 0n;
      for (let i = 0; i < 15 && got <= 0n; i++) { await new Promise((r) => setTimeout(r, 1500)); got = BigInt((await load()).walletTokens || '0') - before; }
      if (got <= 0n) throw new Error('The buy went through but the tokens are not visible yet. Burn them from the box above in a moment.');
      say('2/2 Sign the burn…'); const out = await doBurn(wal, Number(got / 1_000_000n));
      toast(`Bought and burned. ${num(out.messages)} messages added.`); await wallet.signIn().catch(() => {}); await reload();
    });
    if (el.id === 'tr-go') return act(el, async (say) => {
      const wal = await requireWallet(), side = tab, amount = Number($('#tr-a').value);
      const { tx } = await post('trade', { mint, wallet: wal, side, amount, slippage: 15 });
      say('Sign in your wallet…'); const signed = await wallet.signTransaction(tx);
      say('Sending…'); const out = await post('tradesend', { mint, wallet: wal, tx: signed });
      toast(out.confirmed ? (side === 'buy' ? `Bought ${c.symbol}` : `Sold ${c.symbol}`) : 'Sent. It should land in a few seconds.'); await reload();
    });
    if (el.id === 'dl-go') return act(el, async (say) => {
      await requireWallet(); const session = await wallet.signIn();
      say('Preparing…'); const out = await post('modellink', { mint, session });
      const a = document.createElement('a'); a.href = `/api/modelfile?t=${encodeURIComponent(out.token)}`; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      toast(`Downloading generation ${num(out.gen)} (${out.mb.toFixed(0)} MB). Unpack it and run chat.py.`);
    });
    if (el.id === 's-go') return act(el, async (say) => {
      await requireWallet(); const session = await wallet.signIn();
      const url = $('#s-url').value.trim();
      say(url ? 'Reading the page…' : 'Adding…');
      await post('source', { mint, session, url: url || undefined, text: $('#s-text').value });
      toast('Added. It can use it in answers now and trains on it from the next generation.'); await reload(['p-know']);
    });
  }, { signal: pageSignal() });
}

/** A launch that is not live yet: waiting for its payment, being created, or failed. */
function pending(view, data, mint, t) {
  const l = data.launch;
  const msg = { awaiting_payment: ['WAITING FOR PAYMENT', 'This launch has not been paid yet. Only the wallet that started it can pay.'], launching: ['LAUNCHING', 'The coin is being created on pump.fun. This takes a few seconds.'], failed: ['LAUNCH FAILED', 'The coin could not be created. The SOL that was paid is sent back to the launcher\'s wallet automatically.'] }[l.status] || ['UNKNOWN', ''];
  view.innerHTML = `<section class="sec"><div class="empty"><div><b>${msg[0]}</b><p><strong>${esc(l.meta.name)}</strong> ($${esc(l.meta.symbol)}) · ${esc(msg[1])}${l.error ? `<br><span class="dn">${esc(l.error)}</span>` : ''}</p>${l.status === 'awaiting_payment' && wallet.address() === l.owner ? `<button class="btn" id="repay">Pay ${(l.requiredLamports / 1e9).toFixed(3)} SOL and launch</button>` : ''}</div></div></section>`;
  $('#repay')?.addEventListener('click', (e) => act(e.currentTarget, async (say) => {
    const { tx } = await post('renew', { mint });
    say('Sign in your wallet…'); const signed = await wallet.signTransaction(tx);
    say('Launching…'); await post('pay', { mint, tx: signed });
    nav(`/m/${mint}`);
  }));
  if (l.status !== 'failed') every(4000, async () => { const d = await get('coin', { mint }).catch(() => null); if (d?.coin && alive(t)) nav(`/m/${mint}`); });
}
