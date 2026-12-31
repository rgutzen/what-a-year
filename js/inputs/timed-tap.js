// timed-tap — How Long Is a Minute? A full-screen START, then a full-screen STOP. The phone
// measures the interval itself and sends only the duration (STORY "For the other session" 5).
// spec: {prompt, start, stop, voice}; voice: a string, or {before, after} with [x] = seconds.
// Value: {ms}.
//
// No clock and no deadline bar are shown: guessing the minute is the round. The screen is kept
// awake (Wake Lock) while the minute runs; if the phone sleeps anyway and its monotonic clock
// pauses, the wall-clock interval is used instead.

import { frame, h, esc, voiceOf, afterLine, fill, wakeLock } from './ui.js';

export default {
  kind: 'timed-tap',
  render(spec, send, ctx) {
    const f = frame('timed-tap', spec, ctx, { voice: voiceOf(spec, ['before', 'input']), bar: false });
    const btn = h(`<button type="button" class="tap-btn" data-tap>${esc(spec.start || 'START')}</button>`);
    let t0 = null, d0 = null, lock = null, sent = false;
    f.cleanup(() => { try { lock?.release(); } catch {} });
    btn.addEventListener('pointerdown', async e => {
      e.preventDefault();
      if (sent) return;
      if (t0 == null) {
        t0 = performance.now(); d0 = Date.now();
        btn.textContent = spec.stop || 'STOP';
        f.el.classList.add('is-running');
        f.setPrompt(''); f.setVoice(voiceOf(spec, ['running'], { main: false }));
        lock = await wakeLock();
        return;
      }
      const mono = performance.now() - t0, wall = Date.now() - d0;
      if (performance.now() - t0 < 400) return;              // a bounce of the START tap, not a STOP
      sent = true;
      const ms = Math.round(Math.abs(wall - mono) > 1000 ? wall : mono);
      try { lock?.release(); } catch {}
      f.el.classList.remove('is-running');
      const after = voiceOf(spec, ['after', 'received'], { main: false });
      afterLine(f, fill(after, { x: (ms / 1000).toFixed(1) }), () => send({ ms }), 2400);
    });
    btn.addEventListener('click', e => e.preventDefault());
    btn.addEventListener('contextmenu', e => e.preventDefault());
    f.body.append(btn);
    return f.el;
  },
};
