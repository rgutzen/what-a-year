// longtext — several fields, one per screen (Then / Now, Sealed), with an optional "Only for me".
// spec: {prompt?, fields: [{key, prompt, hint, max, type?: 'number', min, max, voice?}],
//        private?: {label, note?}, voice}
// The voice per field comes from field.voice, else spec.voice[field.key], else spec.voice[i]
// (an array), else, for the first field, a plain-string spec.voice.
// A number field (Sealed's confidence) is a slider with the value in large type.
// Value: {fields: {key: value}, private?: bool}.

import { frame, h, $, esc, button, textField } from './ui.js';

function fieldVoice(spec, x, i) {
  if (x.voice) return x.voice;
  const v = spec.voice;
  if (typeof v === 'string') return i === 0 ? v : '';
  if (Array.isArray(v)) return v[i] || '';
  if (v && typeof v === 'object') return v[x.key] || (i === 0 ? (v.input || v.first || '') : (v.second || '')) || '';
  return '';
}

export default {
  kind: 'longtext',
  render(spec, send, ctx) {
    const fields = spec.fields?.length ? spec.fields : [{ key: 'text', prompt: spec.prompt || '', max: 400 }];
    const f = frame('longtext', spec, ctx, {});
    const values = {};
    let priv = false, step = 0;
    const steps = h(`<p class="steps" aria-hidden="true">${fields.length > 1 ? fields.map(() => '<i></i>').join('') : ''}</p>`);
    f.el.insertBefore(steps, f.voice);

    const show = () => {
      const x = fields[step], last = step === fields.length - 1;
      f.el.dataset.step = String(step);
      [...steps.children].forEach((d, i) => d.classList.toggle('on', i <= step));
      f.setVoice(fieldVoice(spec, x, step));
      f.setPrompt(x.prompt || (step === 0 ? spec.prompt : '') || '');
      let ok;
      if (x.type === 'number') {
        const lo = x.min ?? 0, hi = x.max ?? 100;
        if (values[x.key] == null) values[x.key] = Math.round((lo + hi) / 2);
        const box = h(`<div class="slider">
          <output class="slider-value" data-field-value="${esc(x.key)}">${values[x.key]}${hi === 100 && lo === 0 ? '<small> %</small>' : ''}</output>
          <input type="range" min="${lo}" max="${hi}" step="1" value="${values[x.key]}" data-field="${esc(x.key)}" aria-label="${esc(x.prompt || x.key)}">
          <span class="slider-ends"><span>${lo}</span><span>${hi}</span></span>
        </div>`);
        const r = $('input', box), out = $('output', box);
        r.addEventListener('input', () => { values[x.key] = +r.value; out.firstChild.textContent = r.value; });
        f.body.replaceChildren(box);
        ok = () => true;
      } else {
        const { wrap, field, upd } = textField({ multiline: true, max: x.max || 400, hint: x.hint || '', name: x.key });
        field.dataset.field = x.key;
        field.value = values[x.key] || '';
        upd();
        field.addEventListener('input', () => { values[x.key] = field.value; });
        f.body.replaceChildren(wrap);
        ok = () => (values[x.key] || '').trim().length > 0;
      }
      if (last && spec.private) {
        const t = h(`<label class="toggle">
          <input type="checkbox" data-private ${priv ? 'checked' : ''}>
          <span class="toggle-track" aria-hidden="true"><i></i></span>
          <span class="toggle-text">${esc(spec.private.label || 'Only for me')}${spec.private.note ? `<small>${esc(spec.private.note)}</small>` : ''}</span>
        </label>`);
        $('input', t).addEventListener('change', e => { priv = e.target.checked; });
        f.body.append(t);
      }
      const go = button(last ? 'send' : 'next', { cls: 'primary', data: last ? { send: '' } : { next: '' } });
      const upd = () => { go.disabled = !ok(); };
      f.body.oninput = upd;
      upd();
      go.onclick = () => {
        if (!ok()) return;
        if (!last) { step++; show(); return; }
        const out = { fields: Object.fromEntries(fields.map(y => [y.key, y.type === 'number' ? +values[y.key] : String(values[y.key] || '').trim()])) };
        if (spec.private) out.private = priv;
        send(out);
      };
      f.actions.replaceChildren(go);
      if (step > 0) { const back = button('back', { cls: 'link', data: { back: '' } }); back.onclick = () => { step--; show(); }; f.actions.append(back); }
    };
    show();
    return f.el;
  },
};
