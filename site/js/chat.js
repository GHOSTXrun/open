// One conversation with a model. Used by the chat panel on a model's page and by the full-screen chat.
// The conversation is kept in this browser (per model), so a refresh or opening it full screen carries on where it was.
import { get, post } from './api.js';
import * as wallet from './wallet.js';
import { esc, toast } from './ui.js';

const key = (mint) => `oc-chat-${mint}`;
function stored(mint) {
  try { const a = JSON.parse(localStorage.getItem(key(mint)) || '[]'); return Array.isArray(a) ? a.filter((m) => m && (m.role === 'user' || m.role === 'assistant')).slice(-80) : []; } catch { return []; }
}
const KIND = { token: 'live on-chain data', link: 'read', library: 'its library' };
const usedHTML = (used) => (used?.length ? `<div class="used"><span>USED</span>${used.map((u) => (u.url ? `<a href="${esc(u.url)}" target="_blank" rel="noopener nofollow">${esc(KIND[u.kind] || '')}${u.kind === 'token' ? '' : ` · ${esc(u.label)}`} ↗</a>` : `<i>${esc(KIND[u.kind] || '')} · ${esc(u.label)}</i>`)).join('')}</div>` : '');

// What the platform's own checks found for a token in the question: worked out by code from live data, not written by the model.
const checkHTML = (used) => (used || []).filter((u) => u.kind === 'token' && u.risks).map((u) => `<div class="chk"><h6>LIVE CHECK · ${u.risks.length} risk sign${u.risks.length === 1 ? '' : 's'} · ${(u.goods || []).length} good</h6>${u.risks.map((r) => `<p class="bad">▲ ${esc(r)}</p>`).join('')}${(u.goods || []).map((g) => `<p class="good">✓ ${esc(g)}</p>`).join('')}<p class="dim">Worked out from live chain and market data. It cannot prove a token is safe.</p></div>`).join('');
// Answers use a little formatting: bold, inline code, headings. Everything is escaped first.
const rich = (text) => esc(text).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/^#{1,4} +(.+)$/gm, '<b>$1</b>');

/**
 * box: the scrolling message list · form/input: the composer · empty(): HTML shown before the first message
 * onQuota(out): what is left after a message was accepted · onPay(): the free messages ran out
 * → { clear(), size() }
 */
export function mountChat({ box, form, input, mint, alive, empty, onQuota, onPay }) {
  let log = stored(mint), busy = false;
  const keep = () => { try { localStorage.setItem(key(mint), JSON.stringify(log.slice(-80).map((m) => ({ role: m.role, text: (m.text || '').slice(0, 12000), id: m.id, done: m.done, error: m.error, rated: m.rated, used: m.used })))); } catch { /* storage full or blocked: the chat still works */ } };
  const draw = () => {
    box.innerHTML = log.length ? log.map((m, i) => `<div class="msg ${m.role}${m.error ? ' err' : ''}">${m.role === 'assistant' && !m.text && !m.error ? `<span class="typing">${m.checking ? 'checking live data and links' : 'thinking'}<i>▌</i></span>` : m.role === 'assistant' && !m.error ? checkHTML(m.used) + rich(m.text) : esc(m.error || m.text)}${m.role === 'assistant' && !m.error ? usedHTML(m.used) : ''}${m.role === 'assistant' && m.id && m.done && !m.error ? `<div class="rate">${m.rated ? `<span class="dim">${m.rated === 'up' ? 'It will learn from this answer.' : 'The teacher will write the right answer for it.'}</span>` : `<button type="button" data-r="up" data-i="${i}">👍 good, learn this</button><button type="button" data-r="down" data-i="${i}">👎 wrong</button>`}</div>` : ''}</div>`).join('') : empty();
    box.scrollTop = box.scrollHeight;
  };
  const follow = async (reply) => {
    for (;;) {
      await new Promise((r) => setTimeout(r, 450));
      if (!alive()) return;
      const a = await get('answer', { mint, id: reply.id });
      reply.text = a.text; reply.checking = a.checking; if (a.used?.length) reply.used = a.used;
      if (a.done) { reply.done = true; if (a.error) reply.error = a.error; keep(); draw(); return; }
      draw();
    }
  };
  // An answer that was still being written when the page was left: pick it up again, or say it is gone.
  for (const m of log) if (m.role === 'assistant' && !m.done) { if (m.id) { busy = true; follow(m).catch(() => { m.done = true; if (!m.text) m.error = 'This answer was lost when the page was reloaded. Ask again.'; keep(); draw(); }).finally(() => { busy = false; }); } else { m.done = true; m.error = 'This message was not sent. Ask again.'; } }
  draw();

  const send = async () => {
    const text = input.value.trim();
    if (!text || busy) return;
    busy = true; input.value = ''; input.style.height = '';
    log.push({ role: 'user', text });
    const reply = { role: 'assistant', text: '', done: false };
    log.push(reply); draw();
    try {
      const out = await post('chat', { mint, session: wallet.sessionToken(), messages: log.filter((m) => !m.error && (m.role === 'user' || m.text)).slice(-8).map((m) => ({ role: m.role, content: m.text })) });
      reply.id = out.id; keep(); onQuota?.(out);
      await follow(reply);
    } catch (er) { reply.error = er.message; reply.done = true; keep(); draw(); if (er.status === 402) onPay?.(); }
    busy = false;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
  if (input.tagName === 'TEXTAREA') {
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    input.addEventListener('input', () => { input.style.height = ''; input.style.height = `${Math.min(180, input.scrollHeight)}px`; });
  }
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    const m = log[Number(b.dataset.i)];
    try { await post('rate', { mint, id: m.id, up: b.dataset.r === 'up' }); m.rated = b.dataset.r; keep(); draw(); } catch (er) { toast(er.message, 'error'); }
  });
  return {
    clear() { if (busy) return toast('Wait for the answer first', 'error'); log = []; try { localStorage.removeItem(key(mint)); } catch { /* nothing kept */ } draw(); },
    size: () => log.length,
    ask(text) { input.value = text; input.focus(); },
  };
}
