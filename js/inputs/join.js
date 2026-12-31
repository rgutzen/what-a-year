// join — name, then the sigil pad (DESIGN §4.2, ported from mockup/sigil-join.html).
// Two screens: 1. the name; 2. a round pad where the drawing morphs into a sigil while it is
// drawn. Value: {name, sigil: {name, ink, shapes}}; "skip" sends a sigil generated from the name.
//
// play.js mounts this kind itself with spec {} (it is not an input the host opens), so the
// words have a default here: STORY §3 #1 for the prompt, §4.4 row 1 for the voice. A spec from
// content (prompt, voice: {join, after}) overrides them.

import { frame, h, $, $$, esc, button, voiceOf } from './ui.js';
import { INKS, morphStroke, fitShapes, sigilSVG, genSigil, compact } from './sigil.js';

const PROMPT = 'Your name, as the people in this room know you.';
const VOICE = 'draw a mark that means you. it will not stay the way you draw it. nothing does.';
const AFTER = 'you are here. you were always going to be.';
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export default {
  kind: 'join',
  render(spec, send, ctx) {
    const f = frame('join', spec, ctx, { prompt: '', bar: false });
    const voiceDraw = voiceOf(spec, ['join', 'draw']) || VOICE;
    const voiceName = voiceOf(spec, ['name'], { main: false });
    let name = (ctx.name || '').trim();

    // ---- screen 1: the name ----
    const nameScreen = () => {
      f.el.dataset.step = 'name';
      f.setVoice(voiceName);
      f.setPrompt(spec.prompt || PROMPT);
      const wrap = h(`<label class="field field-name">
        <input aria-label="${esc(spec.prompt || PROMPT)}" name="name" type="text" maxlength="24" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="next" data-join-name>
      </label>`);
      const input = $('input', wrap);
      input.value = name;
      const next = button('next', { cls: 'primary', data: { joinNext: '' } });
      const ok = () => input.value.trim().length > 0;
      const upd = () => { next.disabled = !ok(); };
      input.addEventListener('input', upd); upd();
      const go = () => { if (!ok()) return; name = input.value.trim().replace(/\s+/g, ' '); padScreen(); };
      next.onclick = go;
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      f.body.replaceChildren(wrap);
      f.actions.replaceChildren(next);
    };

    // ---- screen 2: the pad ----
    let strokes = [], cur = null, ink = INKS[0], lastEnd = 0, raf = 0, busyUntil = 0;
    const padScreen = () => {
      f.el.dataset.step = 'draw';
      f.setVoice(voiceDraw);
      f.setPrompt('');
      const box = h(`<div class="pad-wrap">
        <div class="pad-live" aria-hidden="true"></div>
        <svg class="pad" viewBox="0 0 200 200" data-join-pad aria-label="drawing pad"></svg>
      </div>`);
      const pad = $('.pad', box), live = $('.pad-live', box);
      const who = h(`<p class="pad-name"><button type="button" class="link" data-join-rename>${esc(name)}</button></p>`);
      const inks = h('<div class="inks" role="radiogroup" aria-label="ink"></div>');
      INKS.forEach((c, i) => {
        const b = h(`<button type="button" class="ink${i ? '' : ' sel'}" role="radio" aria-checked="${!i}" aria-label="ink ${i + 1}" style="--ink:${c}"></button>`);
        b.onclick = () => { ink = c; $$('.ink', inks).forEach(x => { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', String(x === b)); }); kick(0); };
        inks.append(b);
      });
      const tools = h('<div class="pad-tools"></div>');
      const undo = button('undo', { cls: 'quiet', data: { joinUndo: '' } });
      const clear = button('clear', { cls: 'quiet', data: { joinClear: '' } });
      tools.append(undo, clear);
      const done = button('this is me', { cls: 'primary', data: { joinDone: '' } });
      const skip = button('let the year draw it', { cls: 'link', data: { joinSkip: '' } });
      const updTools = () => { undo.disabled = clear.disabled = !strokes.length; done.disabled = !strokes.length; skip.hidden = !!strokes.length; };
      undo.onclick = () => { strokes.pop(); lastEnd = performance.now() - 2000; updTools(); kick(0); };
      clear.onclick = () => { strokes = []; updTools(); kick(0); };
      $('button', who).onclick = () => { stop(); nameScreen(); };

      const toUnit = e => { const b = pad.getBoundingClientRect(); return [((e.clientX - b.left) / b.width - .5) * 2 / .78, ((e.clientY - b.top) / b.height - .5) * 2 / .78]; };
      pad.addEventListener('pointerdown', e => {
        e.preventDefault();
        try { pad.setPointerCapture(e.pointerId); } catch {}
        if (cur) return;                                   // one finger draws; a second is ignored
        cur = { raw: [toUnit(e)], tEnd: 0, id: e.pointerId }; strokes.push(cur); updTools(); kick(1e9);
      });
      pad.addEventListener('pointermove', e => {
        if (!cur || e.pointerId !== cur.id) return;
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const x of (evs.length ? evs : [e])) cur.raw.push(toUnit(x));
      });
      const up = e => {
        if (!cur || (e && e.pointerId !== cur.id)) return;
        if (cur.raw.length < 2) cur.raw.push([cur.raw[0][0] + .01, cur.raw[0][1] + .01]);   // a tap leaves a dot
        cur.tEnd = lastEnd = performance.now(); cur = null; kick(1800);
      };
      pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
      // iOS: stop the page from scrolling or zooming under the pad.
      pad.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
      pad.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

      const current = now => {
        // A stroke under the finger is already a third of the way to a sigil; once lifted, it
        // finishes the morph over 0.7 s. The figure gathers into the ring only when no finger
        // is down, so nothing moves under the finger.
        const shapes = strokes.map(s => morphStroke(s.raw, s.tEnd ? .35 + .65 * ease((now - s.tEnd) / 700) : .35)).filter(Boolean);
        return fitShapes(shapes, cur ? 0 : ease((now - lastEnd - 200) / 900));
      };
      const paint = now => {
        pad.innerHTML = cur ? `<polyline points="${cur.raw.map(([x, y]) => `${(100 + x * 78).toFixed(1)},${(100 + y * 78).toFixed(1)}`).join(' ')}" fill="none" stroke="#efe4cf" stroke-opacity=".28" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : '';
        live.innerHTML = strokes.length || name
          ? sigilSVG({ name, ink, shapes: current(now) }, { width: 6 })
          : '';
      };
      // Animates only while something moves (a finger, a morph, the gathering); idle otherwise.
      function kick(ms) {
        busyUntil = Math.max(busyUntil, performance.now() + ms);
        if (!raf) raf = requestAnimationFrame(loop);
      }
      function loop(now) {
        paint(now);
        raf = (cur || now < busyUntil) ? requestAnimationFrame(loop) : 0;
      }
      const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
      f.cleanup(stop);

      const finish = sigil => {
        stop();
        const msg = { name, sigil: compact(sigil) };
        const after = voiceOf(spec, ['after'], { main: false }) || AFTER;
        // The finished sigil draws itself once, with the after-line, then the phone sends.
        f.body.replaceChildren(h(`<div class="pad-wrap is-done"><div class="pad-live">${sigilSVG(msg.sigil, { width: 6, drawOn: true })}</div></div>`),
          h(`<p class="pad-name">${esc(name)}</p>`));
        f.actions.replaceChildren();
        f.setVoice(after);
        f.el.dataset.step = 'sent';
        const t = setTimeout(() => send(msg), 1400);
        f.cleanup(() => clearTimeout(t));
      };
      done.onclick = () => { if (strokes.length) finish({ name, ink, shapes: current(performance.now() + 5000) }); };
      skip.onclick = () => finish(genSigil((ctx.pid || '') + ':' + name, name));

      f.body.replaceChildren(who, box, inks, tools);
      f.actions.replaceChildren(done, skip);
      updTools();
      kick(0);
    };

    nameScreen();
    return f.el;
  },
};
