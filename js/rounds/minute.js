// rounds/minute.js — #5 Round 6 (run 1) and #13 Round 6, again (run 2), STORY §3 #5 and #13.
// The phone measures START→STOP itself and sends {ms}. Closest to 60.0 s: +30 / +14 / +7.
// Run 1 reveals one row of dots, the median, the shortest and the longest. Run 2 reads run 1 through
// ctx.peek(seg.from) and shows both rows with both medians and names the steadiest player (no points).
// Chaos 'plus-second' (H13b): this run is scored against 61.0 s, and the reveal says so.
import { scoreMinute, steadiest, seconds, fill } from '../scoring.js';
import { ghostName, show, resumeView, roundCard, counter, phoneVoice, runOf, override, manualOr, effectOf, ok, no, clockOf, clockTokens, revealStep, phoneCue, promptOf } from './_lib.js';

// v2 (user note 6): no countdown and no running time, on the TV or the phone: the input has no deadline
// (until: null) and the slide no `until`. It stays open until the conductor's next (or 'close answers').
const isAgain = ctx => (ctx.seg.run ?? (ctx.seg.from ? 2 : 1)) === 2;
const targetOf = ctx => runOf(ctx).target ?? ctx.seg.scoring?.target ?? 60000;

function result(ctx) {
  const st = ctx.store;
  return scoreMinute(st.input ? ctx.answers(st.input) : {}, { target: targetOf(ctx), ranks: ctx.seg.scoring?.ranks });
}
const row = (label, res) => ({ label, values: Object.entries(res.values).map(([pid, ms]) => ({ pid, ms })), median: res.median });

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.prompt }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.tap || {};
      st.input = ctx.ask('timed-tap', { prompt: p.prompt, start: p.start ?? 'START', stop: p.stop ?? 'STOP', voice: phoneVoice(ctx, 'before') }, { clock: false });
      st.openedAt = ctx.now(); st.phase = 'ask';
      counter(ctx);
      await show(ctx, 'question', { prompt: promptOf(p, ctx.seg.tv?.prompt), input: st.input, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length });
      return;
    }
    if (st.phase === 'ask') return revealStep(ctx, mod);
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input === ctx.store.input) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store, r = runOf(ctx);
    if (st.phase !== 'ask' && st.phase !== 'revealed') return false;
    if (st.input) ctx.close(st.input);
    st.phase = 'revealed';
    const res = result(ctx);
    st.values = res.values; st.median = res.median;
    const closest = res.rows.filter(x => x.days > 0).map(x => ({ pid: x.pid, name: ctx.name(x.pid), value: x.value, days: x.days, rank: x.rank }));
    const extra = r.plusSecond ? fill(ctx.seg.tv?.plusSecond ?? 'This minute had 61 seconds, at the request of [Name].', { Name: r.chaosBy ? ctx.name(r.chaosBy) : ghostName(ctx) }) : null;
    if (!isAgain(ctx)) {
      const line = fill(ctx.seg.tv?.reveal ?? ctx.seg.host?.reveal?.[0] ?? 'In this room, a minute lasts [median] seconds. [Shortest] lives fast. [Longest] has all the time in the world.',
        { median: seconds(res.median), Shortest: res.shortest ? ctx.name(res.shortest) : '—', Longest: res.longest ? ctx.name(res.longest) : '—' });
      await show(ctx, 'echo', { rows: [row(clockOf(ctx, ctx.id) ?? 'now', res)], closest, target: res.target, median: res.median,
        medianLabel: seconds(res.median), shortest: res.shortest, longest: res.longest, line, extra }, { transition: 'eclipse' });
      return;
    }
    const from = ctx.peek(ctx.seg.from || 'minute');
    const v1 = from.values || {}, m1 = from.median ?? null;
    const t5 = clockTokens(ctx).t5 ?? clockOf(ctx, ctx.seg.from || 'minute') ?? 'then';
    const s = steadiest(v1, res.values);
    const line = fill(ctx.seg.tv?.reveal ?? 'At [t5] a minute lasted [m1] seconds. Now it lasts [m2].', { t5, m1: seconds(m1), m2: seconds(res.median) });
    await show(ctx, 'echo', {
      rows: [{ label: t5, values: Object.entries(v1).map(([pid, ms]) => ({ pid, ms })), median: m1 }, row('now', res)],
      steadiest: s ? { pid: s.pid, name: ctx.name(s.pid), change: s.d } : null, closest, target: res.target, line, extra,
    }, { transition: 'eclipse' });
  },
  score(ctx) { return manualOr(ctx, result(ctx).awards); },
  // count n: the target in seconds (a correction); winner: the spoken fallback.
  override(ctx, args) { return override(ctx, args, (r, n) => { r.target = n > 1000 ? n : n * 1000; }); },
  canChaos(ctx, effect) {
    const { name } = effectOf(effect);
    if (name !== 'plus-second') return no(`minute has no chaos ${name}`);
    return ctx.store.phase === 'revealed' ? no('already revealed') : ok();
  },
  chaos(ctx, effect) {
    const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
    const r = runOf(ctx); r.target = 61000; r.plusSecond = true; r.chaosBy = effectOf(effect).by ?? null; ctx.save();
    return ok();
  },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
