// rounds/prophecy.js — #2 Round 9, The Prophecy (STORY §3 #2): vote on players, self-votes allowed.
// Most votes +30 (each, if tied); each voter for a most-voted player +7. The chosen are kept in
// store.chosen for #15 (`ctx.peek('prophecy').chosen`).
import { scoreProphecy, listJoin, fill } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, runOf, override, manualOr, playerRow, revealStep, guideSeconds, phoneCue, promptOf } from './_lib.js';

const sc = ctx => ctx.seg.scoring || {};

function result(ctx) {
  const st = ctx.store, r = runOf(ctx);
  const res = scoreProphecy(st.input ? ctx.answers(st.input) : {}, sc(ctx));
  if (r.manual?.length) {   // spoken fallback: the conductor names the chosen (show of hands)
    res.chosen = [...new Set(r.manual.map(m => m.pid))];
  }
  return res;
}

const mod = {
  // v2 (user note 8): the scoring intro (prophecy.tv.points) is on the card and on the question.
  async start(ctx) { await roundCard(ctx, { prompt: [ctx.seg.tv?.prompt, ctx.seg.tv?.points].filter(Boolean).join('\n'), points: ctx.seg.tv?.points }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.vote || {}, secs = guideSeconds(p.seconds);
      const prompt = p.prompt ?? ctx.seg.tv?.prompt ?? 'Who will win tonight?';
      st.input = ctx.ask('vote-players', { prompt, self: p.self ?? true, voice: phoneVoice(ctx, 'vote') }, { seconds: secs });
      st.phase = 'ask';
      counter(ctx);
      await show(ctx, 'question', { prompt: promptOf(p, prompt), points: ctx.seg.tv?.points, input: st.input, onPhone: phoneCue(ctx),
        count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      return;
    }
    if (st.phase === 'ask') return revealStep(ctx, mod);
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input !== ctx.store.input) return;
    ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase !== 'ask' && st.phase !== 'revealed') return false;
    if (st.input) ctx.close(st.input);
    const res = result(ctx);
    st.chosen = res.chosen; st.phase = 'revealed';
    const names = listJoin(res.chosen.map(p => ctx.name(p)));
    const options = Object.entries(res.tally).sort((a, b) => b[1].length - a[1].length).map(([pid, voters]) => ({ label: ctx.name(pid), pid, pids: voters, chosen: res.chosen.includes(pid) }));
    for (const pid of res.chosen) if (!options.some(o => o.pid === pid)) options.push({ label: ctx.name(pid), pid, pids: [], chosen: true });
    await show(ctx, 'question', {
      prompt: ctx.seg.tv?.prompt, options: options.map(o => o.label),
      tally: Object.fromEntries(options.map(o => [o.label, o.pids])),
      bars: options, chosen: res.chosen.map(p => ({ ...playerRow(ctx, p), date: '31 January 2027', days: sc(ctx).chosen ?? 30 })),
      line: res.chosen.length ? fill(ctx.seg.tv?.reveal ?? ctx.seg.host?.reveal?.[0] ?? 'The room has spoken. [Name] starts on the 31st of January.', { Name: names }) : '',
      revealed: true,
    }, { transition: 'eclipse' });
  },
  score(ctx) {
    const res = result(ctx), r = runOf(ctx);
    if (!r.manual?.length) return res.awards;
    // manual chosen: +30 each (or the days given), and the believers still count when there were votes
    const believers = res.chosen.flatMap(c => (res.tally[c] || []).map(pid => ({ pid, days: sc(ctx).believer ?? 7, reason: 'believed in the prophecy' })));
    return [...manualOr(ctx, []), ...believers];
  },
  override(ctx, args) { return override(ctx, args); },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
