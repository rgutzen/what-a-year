// ask — one question for the oracle (Round 1). spec: {prompt, max, note, voice}. Value: {text}.
// The note ("It may be read aloud, without your name.") sits under the field.

import { lineInput } from './text.js';

export default {
  kind: 'ask',
  render(spec, send, ctx) {
    return lineInput('ask', { ...spec, hint: spec.note || spec.hint || '' }, send, ctx, { multiline: true, max: 140, voiceKeys: ['input', 'ask', 'asking'] }).el;
  },
};
