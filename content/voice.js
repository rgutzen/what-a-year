// STORY §4.4: the lying counter (bottom right of every TV slide) and the phone's lowercase voice,
// one entry per segment id plus `midnight00` for the 00:00 row. `ghost` lists the haunt-point ids of
// the segment (the ghost's words live in ghost.js only, STORY §4.5). Clock tokens: [t3] [t5] [t8].
export const voice = {
  end: {
    row: 1,
    counter: { before: 'slide 0 of 15 · not started · also over', start: 'slide 1 of 15 · also slide 15 of 15' },
    ghost: ['H1a', 'H1b'],
    phone: { join: 'draw a mark that means you. it will not stay the way you draw it. nothing does.', joined: 'you are here. you were always going to be.' },
  },
  prophecy: {
    row: 2,
    counter: 'round 9 of 9 · counting down, as one does',
    ghost: ['H2a'],
    phone: { vote: 'pick who wins. they have already won, in some direction.' },
  },
  'red-asked': {
    row: 3,
    counter: 'this question will be answered at [t8] · it has been answered at [t8]',
    ghost: ['H3a', 'H3b'],
    phone: { input: 'nobody will see this. you will know.' },
  },
  year: {
    row: 4,
    counter: { question: 'written in 2026 about a year you are about to guess, for people in 2027', reveal: 'written in 2026 about [year], for people in 2027' },
    ghost: ['H4a', 'H4b', 'H4c', 'H4d'],
    phone: { input: 'type a year. any year. they all exist.', bce: 'before the counting started', never: 'never' },
  },
  minute: {
    row: 5,
    counter: 'this slide lasts one minute · according to you',
    ghost: ['H5a', 'H5b'],
    phone: { before: 'close your eyes. the minute starts when you do.', after: 'received. your minute lasted [x] seconds. it was also exactly one minute.' },
  },
  thennow: {
    row: 6,
    counter: 'slide 6 of 15 · about two people · one of them no longer exists',
    ghost: ['H6a', 'H6b'],
    phone: { first: 'write about someone who no longer exists. you knew them well.', second: 'and about someone who didn\'t exist yet.' },
  },
  ghosts: {
    row: 7,
    counter: 'drawn in 2026 · haunting until further notice',
    ghost: ['H7a', 'H7b', 'H7c', 'H7d'],
    phone: { draw: 'draw what followed you this year. it is probably standing behind you.', guess: 'you know who drew this. you knew before they drew it.' },
  },
  'red-returned': {
    row: 8,
    counter: 'asked at [t3] · answered at [t8] · nothing changed in between',
    ghost: ['H8a', 'H8b', 'H8c'],
    phone: { input: 'your answer has been waiting for you.' },
  },
  consensus: {
    row: 9,
    counter: 'truth: provisional · pending vote',
    ghost: ['H9a', 'H9b', 'H9c', 'H9d', 'H9e', 'H9f'],
    phone: { vote: 'vote with the others, or be wrong alone.', free: 'or say what is true. if enough of you say it, it is.' },
  },
  descendants: {
    row: 10,
    counter: 'written in 2126 · read in 2026 · about 2026',
    ghost: ['H10a', 'H10b', 'H10c'],
    phone: { write: 'they are reading this in school. be honest.', vote: 'pick the one they\'ll put in the textbook.' },
  },
  oracle: {
    row: 11,
    counter: 'answer written before the question · this is normal',
    ghost: ['H11a', 'H11b', 'H11c', 'H11d', 'H11e'],
    phone: { ask: 'ask. the answer is already on its way.', card: 'received. also received last year, in a different font.' },
  },
  sealed: {
    row: 12,
    counter: 'scored on 31 December 2027 · please wait 365 days',
    ghost: ['H12a', 'H12b'],
    phone: { prediction: 'write it as if you already know. you will.', confidence: 'how sure? the future is listening.' },
  },
  'minute-again': {
    row: 13,
    counter: 'same minute as before · different length',
    ghost: ['H13a', 'H13b', 'H13c'],
    phone: { input: 'again. same minute. different you.' },
  },
  midnight: {
    row: 14,
    counter: 'opens at 00:00 · it is later than it looks',
    ghost: ['H14'],   // H14 is the recorded silence: the ghost keeps the hush, no dialog
    phone: { write: 'write to midnight. to yourself, or to all of us.', after: 'sealed. it will find you at 00:00.' },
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
