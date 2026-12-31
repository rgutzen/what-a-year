// vote-entries — a vote over the players' entries, without authors (The Descendants), or over
// numbered drawings that only the TV shows (DESIGN §5: drawings never travel to the phones).
// spec: {prompt, entries: [{id, text?}], voice}; the host leaves the phone's own entry out via
// `per`. Value: {entry: id}.

import { voiceOf } from './ui.js';
import { pickList } from './pick.js';

export default {
  kind: 'vote-entries',
  render(spec, send, ctx) {
    const entries = spec.entries || [];
    const items = entries.map((e, i) => ({ key: String(e.id), label: e.text ?? `${spec.label || 'no.'} ${e.n ?? e.id ?? i + 1}` }));
    return pickList('vote-entries', spec, ctx, items, key => {
      const e = entries.find(x => String(x.id) === key);
      send({ entry: e ? e.id : key });
    }, { voice: voiceOf(spec, ['input', 'vote', 'voting']), empty: 'no entries to vote on.' }).el;
  },
};
