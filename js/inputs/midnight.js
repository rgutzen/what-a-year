// midnight — a message for 00:00, in two modes (STORY §3 #14 and "For the other session" 13).
// spec: {prompt, max?, keep: {label, note}, share: {label, note}, voice}
// voice: a string, or {input|writing, after}.
// Keep: the text stays on this phone (ctx.local 'midnight' = {text, t}); the host gets
//       {share: false} and no text. Share: the host gets {text, share: true}.

import { frame, h, $, esc, voiceOf, afterLine, textField } from './ui.js';

export default {
  kind: 'midnight',
  render(spec, send, ctx) {
    const f = frame('midnight', spec, ctx, { voice: voiceOf(spec, ['input', 'writing', 'write']) });
    const { wrap, field } = textField({ multiline: true, max: spec.max || 400, name: 'text' });
    field.rows = 5;
    f.body.append(wrap);
    const keep = spec.keep || { label: 'Keep it for me' }, share = spec.share || { label: 'Share it with everyone at midnight' };
    const opt = (o, mode, cls) => h(`<button type="button" class="mode ${cls}" data-mode="${mode}"><span class="mode-label">${esc(o.label)}</span>${o.note ? `<span class="mode-note">${esc(o.note)}</span>` : ''}</button>`);
    const bKeep = opt(keep, 'keep', 'secondary'), bShare = opt(share, 'share', 'primary');
    const ok = () => field.value.trim().length > 0;
    const upd = () => { bKeep.disabled = bShare.disabled = !ok(); };
    field.addEventListener('input', upd); upd();
    const after = voiceOf(spec, ['after', 'sealed'], { main: false });
    let gone = false;
    const go = mode => {
      if (!ok() || gone) return;
      gone = true;
      const text = field.value.trim();
      if (mode === 'keep') { try { ctx.local?.set('midnight', { text, t: Date.now() }); } catch {} }
      afterLine(f, after, () => send(mode === 'keep' ? { share: false } : { text, share: true }), 1800);
    };
    bKeep.onclick = () => go('keep');
    bShare.onclick = () => go('share');
    f.actions.append(bShare, bKeep);
    return f.el;
  },
};
