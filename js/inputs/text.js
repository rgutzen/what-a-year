// text — one line, 80 characters by default (The Descendants). spec: {prompt, max, hint, voice}.
// Value: {text}.

import { frame, button, voiceOf, textField } from './ui.js';

export function lineInput(kind, spec, send, ctx, { multiline = false, max = 80, voiceKeys = ['input', 'write'] } = {}) {
  const f = frame(kind, spec, ctx, { voice: voiceOf(spec, voiceKeys) });
  const { wrap, field } = textField({ multiline, max: spec.max || max, hint: spec.hint || spec.note || '', name: 'text' });
  const go = button('send', { cls: 'primary', data: { send: '' } });
  const ok = () => field.value.trim().length > 0;
  const upd = () => { go.disabled = !ok(); };
  field.addEventListener('input', upd); upd();
  const submit = () => { if (ok()) send({ text: field.value.trim() }); };
  go.onclick = submit;
  field.addEventListener('keydown', e => { if (e.key === 'Enter' && (!multiline || !e.shiftKey)) { e.preventDefault(); submit(); } });
  f.body.append(wrap);
  f.actions.append(go);
  return f;
}

export default {
  kind: 'text',
  render(spec, send, ctx) { return lineInput('text', spec, send, ctx, { max: 80 }).el; },
};
