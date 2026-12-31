// js/midnight.js — 00:00 on the phones and on the TV (STORY §3 #14, §5, "For the other session" 13–14).
//
// Host:  hostMidnight({state, content, stage, timeline, now}) → {patch(), tick()}
//   patch()  extra broadcast fields: {midnight: {at, shared}} once Round 0 has sealed its messages.
//   tick()   called every 500 ms; at 00:00 the TV plays: "2027" → the room's truths, one per screen
//            → the shared messages → "Welcome to our moment of shared reality."
// Phone: phoneMidnight({room, pid, root, now, voice}) → {update(pub), tick()}
//   Keeps the shared messages in localStorage as soon as they arrive, so they open at 00:00 by the
//   phone's own clock even when the laptop is off, and after a reload. Opens: "it is 2027. we all
//   agreed." → the phone's kept message → the shared messages, one per tap → the last line.
//
// The clock is Date.now() + window.WAY_CLOCK_OFFSET (ms), so a test can move both sides to 00:00.

export const clock = () => Date.now() + ((typeof window !== 'undefined' && +window.WAY_CLOCK_OFFSET) || 0);
// 00:00 local time on the next 1 January (or this one, from 1 January on).
export function midnightOf(t = clock()) {
  const d = new Date(t);
  return new Date(d.getFullYear() + (d.getMonth() === 11 ? 1 : 0), 0, 1).getTime();
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LAST = 'Welcome to our moment of shared reality.';

// ---------- host ----------
export function hostMidnight({ state, content, stage, now = clock }) {
  const at = () => (state.midnightAt ||= midnightOf(now()));
  const store = () => state.rounds?.midnight || null;
  let playing = false;
  return {
    patch() {
      const st = store();
      if (!st || st.phase !== 'sealed') return {};
      return { midnight: { at: at(), shared: (st.shared || []).map(m => ({ text: m.text })) } };
    },
    async tick() {
      if (playing || state.midnightPlayed || now() < at() || !state.timeline || state.timeline.cursor < 0) return;
      playing = true; state.midnightPlayed = true;
      try {
        const st = store() || {}, truths = st.truths || [], msgs = (st.shared || []).map(m => ({ text: m.text, sigil: m.sigil || null }));
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const show = (data, transition) => stage.show('midnight', { seg: 'midnight', year: '2027', truths: [], messages: [], counter: content?.voice?.['00:00']?.counter || 'slide 16 of 15', ...data }, 'wheel', 0.25, transition);
        await show({ kicker: 'it is 2027. we all agreed.' }, 'eclipse'); await wait(8000);
        for (const t of truths) { await show({ kicker: 'by decision of this room', truths: [t] }, 'none'); await wait(5000); }
        if (msgs.length) { await show({ kicker: 'from all of us', messages: msgs }, 'none'); await wait(4000 + msgs.length * 1500); }
        await show({ kicker: LAST }, 'none');
      } finally { playing = false; }
    },
  };
}

// ---------- phone ----------
export function phoneMidnight({ room, pid, root, now = clock, voice = {} }) {
  const key = `way:midnight:${room}:${pid}`;
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const saveIt = v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
  const kept = () => { try { return JSON.parse(localStorage.getItem(`way:local:${room}:${pid}`) || '{}').midnight?.text || null; } catch { return null; } };
  let shown = false;

  function open() {
    if (shown || !root) return;
    const m = load() || {};
    const pages = [voice.open || 'it is 2027. we all agreed.'];
    const k = kept(); if (k) pages.push({ label: 'your message', text: k });
    for (const s of m.shared || []) pages.push({ label: 'from someone here', text: s.text });
    pages.push(voice.last || LAST.toLowerCase());
    shown = true; let i = 0;
    const draw = () => {
      const p = pages[i], last = i === pages.length - 1;
      root.hidden = false;
      root.innerHTML = `<div class="midnight-open" data-page="${i}">${typeof p === 'string' ? `<p class="voice">${esc(p)}</p>` : `<p class="label">${esc(p.label)}</p><p class="msg">${esc(p.text)}</p>`}${last ? '' : '<button type="button" class="next">next</button>'}</div>`;
      root.querySelector('.next')?.addEventListener('click', () => { i++; draw(); });
    };
    draw();
  }

  return {
    update(pub) {
      const m = pub?.midnight; if (!m) return;
      const cur = load();
      if (!cur || JSON.stringify(cur.shared) !== JSON.stringify(m.shared) || cur.at !== m.at) saveIt({ at: m.at, shared: m.shared || [] });
    },
    tick() {
      const m = load();
      const at = m?.at ?? (kept() ? midnightOf(now()) : null);
      if (at && now() >= at) open();
    },
    get open() { return shown; },
  };
}
