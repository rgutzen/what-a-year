// vote-players — a vote over the joined names (The Prophecy: self-votes allowed).
// spec: {prompt, self: bool (default true), voice}. Value: {pid}.

import { voiceOf, playerList } from './ui.js';
import { pickList } from './pick.js';

export default {
  kind: 'vote-players',
  render(spec, send, ctx) {
    const items = playerList(ctx, { self: spec.self !== false }).map(p => ({ key: p.pid, label: p.name, sub: p.pid === ctx.pid ? 'you' : '' }));
    return pickList('vote-players', spec, ctx, items, pid => send({ pid }), { voice: voiceOf(spec, ['input', 'vote']), empty: 'nobody has joined yet.' }).el;
  },
};
