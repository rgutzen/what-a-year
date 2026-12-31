// rounds/beginning.js — #15 THE BEGINNING (STORY §3 #15), in steps:
//   1 every sigil at its date · 2 "The prophecy chose [X]. The year chose [Y]." (+ "The prophecy fulfilled
//   itself.") · 3 "[Y] has lived until [date] 2027. …" · 4 the System asks "Restart the year? [Yes]" ·
//   the loop: the opening slide again, every sigil at 31 December 2027, and a countdown to 00:00 ·
//   5 the last line alone: "Welcome to our moment of shared reality."
// Each step after the first emits a timeline 'reveal' mark with {step}. The winner is the player with
// most days (all tied players, if tied); it is written into the time capsule as openedBy.
import { listJoin, fill, dateInScoreYear } from '../scoring.js';
import { SCORE_YEAR } from '../state.js';
import { show, resumeView, counter, playerRow, ghostName } from './_lib.js';
import { saveCapsule } from './sealed.js';

export function standings(ctx) {
  const sc = ctx.scores();
  const rows = ctx.players().map(p => ({ ...playerRow(ctx, p.pid), days: sc[p.pid] ?? 0 }))
    .map(r => ({ ...r, date: dateInScoreYear(r.days).full })).sort((a, b) => b.days - a.days);
  const top = rows.length ? rows[0].days : null;
  return { rows, winners: rows.filter(r => r.days === top) };
}

const STEPS = 6;   // 1, 2, 3, 4, loop, 5

async function step(ctx, i, transition = null) {
  const st = ctx.store, t = ctx.seg.tv?.steps || [];
  const { rows, winners } = standings(ctx);
  const chosen = ctx.peek('prophecy').chosen || [];
  const X = listJoin(chosen.map(p => ctx.name(p))) || '—', Y = listJoin(winners.map(w => w.name)) || '—';
  const fulfilled = chosen.length > 0 && winners.some(w => chosen.includes(w.pid));
  const d = winners[0] ? dateInScoreYear(winners[0].days) : null;
  const base = { rows, prophecy: chosen[0] ? playerRow(ctx, chosen[0]) : null, winner: winners[0] ? { pid: winners[0].pid, name: Y } : null, winners: winners.map(w => w.pid), step: i + 1 };
  st.winner = winners.map(w => w.pid);
  if (i === 0) return show(ctx, 'beginning', { ...base, line: t[0] ?? 'THE BEGINNING' }, { transition: transition ?? ctx.seg.transition ?? 'surface' });
  if (i === 1) return show(ctx, 'beginning', { ...base, line: fill(t[1] ?? 'The prophecy chose [X]. The year chose [Y].', { X, Y }), fulfilled: fulfilled ? (ctx.seg.tv?.fulfilled ?? 'The prophecy fulfilled itself.') : null });
  if (i === 2) {
    // "[date] 2026": a date beyond the score year replaces the whole phrase
    let line = fill(t[2] ?? '[Y] has lived until [date] 2026. [Y] keeps the sealed predictions and opens them on 31 December 2027.', { Y, date: d ? d.short : '—' });
    if (d && d.year !== SCORE_YEAR) line = line.replace(`${d.short} ${SCORE_YEAR}`, d.full);
    return show(ctx, 'beginning', { ...base, line });
  }
  if (i === 3) {
    await show(ctx, 'beginning', { ...base, line: '' });
    // The System's question. 3a's ghost may show H15a here instead; it then sets store.restartShown.
    if (!st.restartShown) {
      const h = (ctx.content?.haunts || ctx.content?.ghost?.haunts || []).find(x => x.id === 'H15a')?.dialog || {};
      st.restartShown = true;
      st.dialog = ctx.dialog?.({ title: ghostName(ctx), text: h.text ?? 'Restart the year?', buttons: h.buttons ?? ['Yes'], place: 'center' }) ?? null;
    }
    return;
  }
  if (i === 4) {
    try { st.dialog?.close?.(); } catch { /* already closed */ }
    st.dialog = null;
    return show(ctx, 'the-end', { players: ctx.players(), date: '31 December 2026', countdown: '00:00', loop: true }, { transition: 'turn' });
  }
  return show(ctx, 'beginning', { ...base, rows: [], line: t[4] ?? 'Welcome to our moment of shared reality.', last: true }, { transition: 'surface' });
}

const mod = {
  async start(ctx) {
    ctx.store.i = 0;
    counter(ctx);
    const { winners } = standings(ctx);
    try {   // the winner opens the time capsule next year
      const cap = ctx.peek('sealed').capsule;
      if (cap) { cap.openedBy = winners.map(w => w.name); saveCapsule(cap); }
    } catch { /* no capsule */ }
    await step(ctx, 0);
    ctx.save();
  },
  async next(ctx) {
    const st = ctx.store;
    st.i = (st.i ?? 0) + 1;
    if (st.i >= STEPS) return 'done';
    await step(ctx, st.i);
    ctx.timeline?.mark?.('reveal', { run: ctx.run, item: null, step: st.i + 1 });
    ctx.save();
  },
  prev(ctx) {
    const st = ctx.store;
    if (!st.i) return 'back';
    st.i -= 1; step(ctx, st.i); ctx.save();
  },
  score() { return []; },
  async resume(ctx) { await step(ctx, ctx.store.i ?? 0); },
};
export default mod;
