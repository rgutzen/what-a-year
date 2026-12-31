// rounds/sealed.js — #12 Round −1, Sealed (STORY §3 #12): a prediction and a confidence (0–100 %),
// sealed in the time capsule. Nothing is scored tonight. On 2027-12-31 each prediction scores
// round(60 (1 − 2 (c − o)²)) days (scoring.brierDays); the capsule carries the rule and both outcomes.
// The capsule is kept in store.capsule and in localStorage ('way:capsule'); downloadCapsule() saves it
// as a file on the laptop (the reveal tries it once). #15 adds the winner (openedBy).
// Chaos 'ghost-prediction' (H12b): the ghost's "2026 will not end." at 100 %, author "2026".
import { timeCapsule, confidenceOf, fill } from '../scoring.js';
import { ghostName, show, resumeView, roundCard, counter, phoneVoice, manualOr, override, effectOf, ok, no, sigilOf, revealStep, guideSeconds, phoneCue, promptOf } from './_lib.js';

export const CAPSULE_KEY = 'way:capsule';
export const GHOST_PREDICTION = { pid: null, name: '2026', sigil: null, text: '2026 will not end.', confidence: 100 };

export function predictionsOf(ctx) {
  const st = ctx.store;
  const list = Object.entries(st.input ? ctx.answers(st.input) : {}).map(([pid, v]) => ({
    pid, name: ctx.name(pid), sigil: sigilOf(ctx, pid),
    text: String(v?.fields?.prediction ?? '').trim(), confidence: confidenceOf(v?.fields?.confidence) ?? 50,
  })).filter(p => p.text);
  if (st.ghost) list.push({ ...GHOST_PREDICTION, name: ghostName(ctx) });
  return list;
}

export function saveCapsule(capsule, storage = globalThis.localStorage) {
  try { storage?.setItem(CAPSULE_KEY, JSON.stringify(capsule)); return true; } catch { return false; }
}
export function downloadCapsule(capsule) {
  if (typeof document === 'undefined' || !capsule) return false;
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(capsule, null, 1)], { type: 'application/json' }));
    a.download = `what-a-year-time-capsule-${(capsule.sealedAt || '').slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    return true;
  } catch { return false; }
}

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.intro }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.predict || {}, secs = guideSeconds(p.seconds ?? 120);
      const fields = (p.fields || []).map(f => ({ ...f, voice: phoneVoice(ctx, f.key) }));
      st.input = ctx.ask('longtext', { prompt: p.prompt, fields }, { seconds: secs });
      st.phase = 'write';
      counter(ctx);
      await show(ctx, 'question', { prompt: promptOf(p, ctx.seg.tv?.intro), input: st.input, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      return;
    }
    if (st.phase === 'write') return revealStep(ctx, mod);
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input === ctx.store.input) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase !== 'write' && st.phase !== 'sealed') return false;
    if (st.input) ctx.close(st.input);
    const preds = predictionsOf(ctx);
    st.capsule = timeCapsule({ sealedAt: ctx.now(), predictions: preds, scores: ctx.scores() });
    saveCapsule(st.capsule);
    if (st.phase === 'write' && ctx.seg.download !== false) downloadCapsule(st.capsule);
    st.phase = 'sealed';
    const n = preds.filter(p => p.pid).length;
    let line = fill(ctx.seg.tv?.reveal ?? '[n] predictions sealed until 31 December 2027.', { n: preds.length });
    if (st.ghost) line += ' One of them is mine.';
    counter(ctx);
    await show(ctx, 'seal', { count: preds.length, players: ctx.players().filter(p => preds.some(x => x.pid === p.pid)), line, writers: n }, { transition: 'freeze' });
    ctx.save();
  },
  score(ctx) { return manualOr(ctx, []); },   // 0 tonight
  override(ctx, args) { return override(ctx, args); },
  canChaos(ctx, effect) {
    if (effectOf(effect).name !== 'ghost-prediction') return no('sealed has no chaos ' + effectOf(effect).name);
    return ctx.store.capsule ? no('the time capsule is already saved') : ok();
  },
  chaos(ctx, effect) {
    const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
    ctx.store.ghost = true; ctx.save(); return ok();
  },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
