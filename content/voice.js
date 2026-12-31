// STORY §4.4: the lying counter (bottom right of every TV slide) and the phone's lowercase voice,
// one entry per segment id plus `midnight00` for the 00:00 row. `ghost` lists the haunt-point ids of
// the segment (the ghost's words live in ghost.js only, STORY §4.5). Clock tokens: [t3] [t5] [t8].
export const voice = {
  end: {
    row: 1,
    counter: { before: 'slide 0 of 15 · not started · also over', start: 'slide 1 of 15 · also slide 15 of 15' },
    ghost: ['H1a', 'H1b'],
    phone: { join: 'draw a mark that means you.', joined: 'you\'re in.' },
  },
  prophecy: {
    row: 2,
    counter: 'round 9 of 9 · counting down',
    ghost: ['H2a'],
    phone: { vote: 'pick who wins. just remember.' },
  },
  'red-asked': {
    row: 3,
    counter: 'this question will be answered at [t8] · it has been answered at [t8]',
    ghost: ['H3a', 'H3b'],
    phone: { input: 'nobody will see this.' },
  },
  year: {
    row: 4,
    counter: { question: 'written in 2026 · about a year · read in 2027', reveal: 'written in 2026 · about [year] · read in 2027' },
    ghost: ['H4a', 'H4b', 'H4c', 'H4d'],
    phone: { input: 'type a year. they all exist.', bce: 'before year 1', never: 'never' },
  },
  minute: {
    row: 5,
    counter: 'this slide lasts one minute · according to you',
    ghost: ['H5a', 'H5b'],
    phone: { before: 'eyes closed. no counting.', after: 'got it: [x] seconds. a minute, more or less.' },
  },
  thennow: {
    row: 6,
    counter: 'slide 6 of 15 · about two people · both of them you',
    ghost: ['H6a', 'H6b'],
    phone: { first: 'you, a year ago.', second: 'you, now.' },
  },
  ghosts: {
    row: 7,
    counter: 'drawn in 2026 · haunting until further notice',
    ghost: ['H7a', 'H7b', 'H7c', 'H7d'],
    phone: { draw: 'draw what followed you this year.', guess: 'you know who drew this.' },
  },
  'red-returned': {
    row: 8,
    counter: 'asked at [t3] · answered at [t8]',
    ghost: ['H8a', 'H8b', 'H8c'],
    phone: { input: 'now guess for the room.' },
  },
  consensus: {
    row: 9,
    counter: 'truth: provisional · pending vote',
    ghost: ['H9a', 'H9b', 'H9c', 'H9d', 'H9e', 'H9f'],
    phone: { vote: 'vote with the others, or be wrong alone.', free: 'or say what is true. if enough say it, it is.' },
  },
  descendants: {
    row: 10,
    counter: 'written in 2126 · read in 2026 · about 2026',
    ghost: ['H10a', 'H10b', 'H10c'],
    phone: { write: 'they are reading this in school. be honest.', vote: 'pick the one they\'ll put in the textbook.' },
  },
  oracle: {
    row: 11,
    counter: 'answer written before the question',
    ghost: ['H11a', 'H11b', 'H11c', 'H11d', 'H11e'],
    phone: { ask: 'ask anything.', card: 'received. also received last year, in a different font.' },
  },
  sealed: {
    row: 12,
    counter: 'scored on 31 December 2027 · please wait 365 days',
    ghost: ['H12a', 'H12b'],
    phone: { prediction: 'make it checkable.', confidence: 'how sure? honest numbers score best.' },
  },
  'minute-again': {
    row: 13,
    counter: 'same minute as before · different length',
    ghost: ['H13a', 'H13b', 'H13c'],
    phone: { input: 'eyes closed again.' },
  },
  midnight: {
    row: 14,
    counter: 'opens at 00:00',
    ghost: ['H14'],   // H14 is the recorded silence: the ghost keeps the hush, no dialog
    phone: { write: 'for yourself, or for all of us.', after: 'sealed until 00:00.' },
  },
  beginning: {
    row: 15,
    counter: 'slide 15 of 15 · also slide 1 of 15',
    ghost: ['H15a', 'H15b', 'H15c'],
    phone: { look: 'look up. you are a date now.', last: 'welcome to our moment of shared reality.' },
  },
  midnight00: {
    row: 16,
    counter: 'slide 16 of 15',
    ghost: ['H00a'],
    phone: { open: 'it is 2027. we all agreed.' },
  },
};

export default voice;
