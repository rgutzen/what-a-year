// What a Year: the evening as data. STORY.md is the source; test/content.mjs checks this against it.
// The host imports this file by name; everything else in content/ is split out for readability.
import { segments } from './rounds.js';
import { year, consensus, oracle } from './decks.js';
import { voice } from './voice.js';
import { sections, transitions } from './sections.js';
import ghost, { haunts } from './ghost.js';

export default {
  meta: {
    title: 'What a Year', start: '2026-12-31T20:00', day0: '2027-01-01',
    // Fixed clock times in STORY become tokens, because a fork shifts them. The host fills them with the
    // actual wall-clock time (HH:MM) at which the named segment started.
    tokens: { t3: 'red-asked', t5: 'minute', t8: 'red-returned' },
    // v2: the TV's cue while a phone input is open (data.onPhone; the stage may use its own default).
    onPhone: 'Answer on your phone.',
    // The only fixed clock times left are real ones: 20:00 (start), 00:00 (midnight).
  },
  segments,
  forks: [['year', 'thennow'], ['consensus', 'descendants']],   // SPECS §G
  decks: { year, consensus, oracle },
  voice,
  sections,
  transitions,
  ghost,
  haunts,   // = ghost.haunts, as content/schema.md expects
};
