// rounds/end.js — #1 THE END (STORY §3 #1): the final scoreboard first, every sigil at 31 December 2026 (tonight).
// The lobby with its QR code is the host's (threshold), not this segment. One slide; next ends it.
import { show, resumeView, counter } from './_lib.js';

const mod = {
  async start(ctx) {
    ctx.store.phase = 'results';
    counter(ctx, 'start');
    await show(ctx, 'the-end', { title: ctx.seg.tv?.results?.title ?? ctx.seg.title, players: ctx.players(), date: '31 December 2026' },
      { transition: ctx.seg.transition });
  },
  next() { return 'done'; },
  async onJoin(ctx) { ctx.update({ players: ctx.players() }); },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); ctx.update({ players: ctx.players() }); },
  score() { return []; },
};
export default mod;
