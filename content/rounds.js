// The 15 segments, in the running order of STORY §0, with the text of STORY §3 verbatim.
// Ids, kinds and flags are fixed by content/schema.md. Placeholders such as [Name], [k], [n] stay in the
// strings and the round modules fill them. Clock tokens (a fork shifts the real times):
//   [t3] = actual start of #3 (Red, asked), [t5] = actual start of #5 (Minute), [t8] = actual start of #8.
import { year as yearDeck, consensus as consensusDeck } from './decks.js';

const yearCat = d => d.cat;

export const segments = [
  // 1 · THE END: opening and join (the lobby, with its QR code, comes before this and is not a segment)
  { id: 'end', kind: 'end', label: 'THE END', title: 'FINAL RESULTS', minutes: 2, section: 'end', w: 0.15, mode: 'wheel', fixed: true,
    tv: { before: { title: 'WHAT A YEAR', prompt: 'Join on your phone.' }, results: { title: 'FINAL RESULTS' } },
    phone: { join: { kind: 'join', prompt: 'Your name, as the people in this room know you.' } },
    scoring: { start: 0 },
    host: [
      'Good evening, and welcome to the end. This is the final scoreboard.',
      'As you can see, every one of you finishes on the 31st of December 2027. Everyone always does. Tonight only decides the order in which you get there.',
      'A word about midnight. Nothing physical happens at midnight. The Earth crosses no line; an orbit has no starting point. At midnight we will simply all agree that a year has ended. This quiz runs on the same principle: whatever this room agrees on is true.',
      'You score in days. You all start on the 1st of January 2027, and every good answer moves you forward in the year. Whoever lives furthest into 2027 before it has even begun, wins.',
    ],
    fallback: 'the host speaks the lines; players keep score on paper.' },

  // 2 · Round 9: The Prophecy
  { id: 'prophecy', kind: 'prophecy', label: 'ROUND 9', title: 'THE PROPHECY', minutes: 1.5, section: 'end', w: 0.2, mode: 'wheel',
    tv: { prompt: 'Who will win tonight?' },
    phone: { vote: { kind: 'vote-players', prompt: 'Who will win tonight?', self: true } },
    scoring: { chosen: 30, believer: 7 },
    reveal: { sigilTo: '2027-01-31' },
    host: {
      intro: ['Before anything happens, we decide how it ends.'],
      reveal: ['The room has spoken. [Name] starts on the 31st of January. A prophecy is only a head start. Or it\'s everything; we\'ll see.'],
      believers: ['Everyone who believed in [Name]: one week each. Faith pays, a little.'],
    },
    fallback: 'show of hands.' },

  // 3 · Round 8: Red, asked
  { id: 'red-asked', kind: 'red', phase: 'ask', label: 'ROUND 8', title: 'RED', minutes: 1, section: 'past', w: 0.3, mode: 'wheel',
    tv: { prompt: 'In Italy, Spain and much of Latin America, red underwear on New Year\'s Eve brings luck or love.', after: 'The answer exists. You will see it later.' },
    phone: {
      wearing: { kind: 'yesno', prompt: 'Are you wearing red underwear right now? Nobody will see your answer.' },
      count: { kind: 'number', prompt: 'How many of the people playing are wearing red underwear?', min: 0, max: 'players' },
    },
    scoring: { ranks: [30, 14, 7] },
    host: [
      'We will not check. We will believe you. That is the entire verification method of this quiz.',
      'The answer already exists. You\'ll see it later. Or you saw it earlier; it depends which way you read time.',
    ],
    fallback: 'at #8, everyone closes their eyes and raises a hand if wearing red; the host counts.' },

  // 4 · Round 7: What Year Was This? (item-heavy, group choice)
  { id: 'year', kind: 'year', label: 'ROUND 7', title: 'WHAT YEAR WAS THIS?', minutes: 6, section: 'past', w: 0.35, mode: 'wheel',
    droppable: true, repeatable: true, opener: 'P1', timer: 360, itemSeconds: 20,
    items: yearDeck.map(d => ({ id: d.id, cat: yearCat(d) })),
    tv: {
      intro: 'Some of this has happened. Some hasn\'t happened yet. Where nobody can know, the room decides.',
      item: 'the teaser title, the prompt from the deck, and a category mark (past / scheduled / unknowable); 20 s timer',
      official: 'Official, by decision of this room: [median].',
    },
    phone: { guess: { kind: 'number', prompt: 'What year?', era: true, neverOn: 'unknowable', never: 'Never' } },
    scoring: { ranks: [30, 14, 7], exact: 30, never: 30, exactNotFor: 'approx' },
    host: ['Round 7. What year was this? Some of these have happened, some haven\'t happened yet, and for some nobody can know. For those, your median becomes the official year. If reality disagrees later, reality is wrong.'],
    fallback: 'players call out years; the host reads the answer.' },

  // 5 · Round 6: How Long Is a Minute?
  { id: 'minute', kind: 'minute', run: 1, label: 'ROUND 6', title: 'HOW LONG IS A MINUTE?', minutes: 1.5, section: 'past', w: 0.4, mode: 'wheel',
    tv: { prompt: 'Close your eyes. Tap START. Tap STOP when you think one minute has passed. No counting aloud. No clocks.' },
    phone: { tap: { kind: 'timed-tap', prompt: 'close your eyes. the minute starts when you do.', start: 'START', stop: 'STOP' } },
    scoring: { target: 60000, ranks: [30, 14, 7] },
    host: {
      intro: ['You have no clock in your head, and yet all of you have an opinion about how long a minute is. Let\'s find out whose minute is right.'],
      reveal: ['In this room, a minute lasts [median] seconds. [Shortest] lives fast. [Longest] has all the time in the world.'],
    },
    fallback: 'everyone stands with eyes closed and sits down after a minute; the host watches a clock and names the closest.' },

  // 6 · Round 5: Then / Now
  { id: 'thennow', kind: 'thennow', label: 'ROUND 5', title: 'THEN / NOW', minutes: 4.5, section: 'past', w: 0.45, mode: 'droste', droppable: true,
    tv: {
      prompt: 'One sentence about who you were. One about who you are.',
      pair: 'On the 1st of January 2026, it was true that I [then]. Now it is true that I [now].',
      last: 'This one belongs together.',
    },
    phone: { write: { kind: 'longtext', seconds: 120, private: { label: 'Only for me' }, fields: [
      { key: 'then', prompt: 'On the 1st of January 2026, it was true that I …', hint: 'something that is no longer true', max: 200 },
      { key: 'now', prompt: 'Now it is true that I …', hint: 'something that wasn\'t true back then', max: 200 } ] } },
    scoring: { everyone: 14 },
    reveal: { pairs: 5, lastSameAuthor: true },
    host: {
      intro: ['Two sentences. The first is about someone who no longer exists: you, a year ago. The second is about someone who didn\'t exist yet.'],
      pairs: ['We have swapped your pasts and your presents. Every sentence on this screen is true. Just not of one person.'],
      last: ['This one belongs together. Somebody here was that, and is now this.'],
      equal: ['Two weeks pass. For everyone. That is how time works.'],
    },
    fallback: 'paper slips in two hats; the host draws one from each.' },

  // 7 · Round 4: The Ghost of 2026
  { id: 'ghosts', kind: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026', minutes: 6, section: 'past', w: 0.5, mode: 'wheel',
    tv: {
      draw: 'Draw the ghost of your 2026: what haunted you, followed you, or kept you company.',
      guess: 'Who drew which ghost?',
    },
    phone: {
      draw: { kind: 'draw', seconds: 150, prompt: 'Draw the ghost of your 2026: what haunted you, followed you, or kept you company.' },
      guess: { kind: 'guess-author', seconds: 90, prompt: 'Who drew ghost [n]?', count: 3 },
    },
    scoring: { correct: 14, artist: 3 },
    reveal: { count: 4, minutes: 2 },
    host: {
      intro: ['Every year leaves a ghost. Tonight we look at them together, so they can leave.'],
      artist: ['[Name], who is this ghost?'],
    },
    fallback: 'paper and pens; drawings held up; guesses aloud.' },

  // 8 · Round 8, returned: Red, revealed
  { id: 'red-returned', kind: 'red', phase: 'reveal', from: 'red-asked', deps: ['red-asked'], label: 'ROUND 8, RETURNED', title: 'RED', minutes: 1, section: 'present', w: 0.6, mode: 'droste', transition: 'dive',
    tv: { intro: 'A question from the beginning has found its answer.', answer: '[k] of [n] of you are wearing red underwear.' },
    scoring: { ranks: [30, 14, 7] },
    host: [
      'This question was asked at the beginning of the evening, and it is answered in the middle. In between, nothing changed. Underwear is very stable.',
      'Those in red: a lucky year. Everyone else: a year.',
    ],
    fallback: 'the hands-up count from #3.' },

  // 9 · Round 3: Consensus Reality (item-heavy, group choice)
  { id: 'consensus', kind: 'consensus', label: 'ROUND 3', title: 'CONSENSUS REALITY', minutes: 3.5, section: 'present', w: 0.7, mode: 'wheel',
    droppable: true, repeatable: true, opener: 'C2', timer: 210, itemSeconds: 20,
    items: consensusDeck.map(d => d.id),
    tv: { intro: 'There are no correct answers here. There is a majority, and the majority is correct.', decree: 'By decision of this room, it is now true that: [answer].', minority: 'Minority reports' },
    phone: { answer: { kind: 'choice', free: { prompt: 'Or say what is true: …', max: 40 } } },
    // STORY §3 #9: answers match after normalizing case, spaces, punctuation, a leading "a"/"the", "gray" = "grey"
    normalize: { case: true, spaces: true, punctuation: true, leading: ['a', 'the'], equate: [['gray', 'grey']] },
    scoring: { majority: 21 },
    host: {
      intro: ['In this round, truth is whatever most of you say. Be the majority, or be wrong.'],
      ifGuests: ['Last time we established that truth is what we collectively decide. Tonight we apply it to time.'],
    },
    fallback: 'show of hands.' },

  // 10 · Round 2: The Descendants
  { id: 'descendants', kind: 'descendants', label: 'ROUND 2', title: 'THE DESCENDANTS', minutes: 3.5, section: 'future', w: 0.75, mode: 'droste', droppable: true,
    tv: { intro: 'It is 2126. Your great-great-grandchildren are studying 2026 at school.' },
    phone: {
      write: { kind: 'text', seconds: 90, max: 80, prompt: 'What do they find most absurd about how we lived?' },
      vote: { kind: 'vote-entries', prompt: 'Which one is the most absurd?', own: false },
    },
    scoring: { perVote: 7 },
    reveal: { top: 3 },
    host: {
      intro: ['We are somebody\'s ancestors. Let\'s hear what they will laugh about.'],
      reveal: ['Our descendants have spoken. They are very rude, and they are right.'],
    },
    fallback: 'entries read aloud; applause decides.' },

  // 11 · Round 1: The Oracle (items added at runtime)
  { id: 'oracle', kind: 'oracle', label: 'ROUND 1', title: 'THE ORACLE', minutes: 5.5, section: 'future', w: 0.85, mode: 'droste',
    itemHeavy: true, timer: 240,
    tv: { intro: 'All year you have answered questions. Now the year answers yours.', end: 'Look at your phone. The year has answered you, too.' },
    phone: { ask: { kind: 'ask', seconds: 90, max: 140, prompt: 'Ask the year one question. Anything you want to know.', note: 'It may be read aloud, without your name.' } },
    scoring: { everyone: 14 },
    host: {
      intro: ['Some of these answers were written before you asked. Causality is a convention.'],
      end: ['Everyone has an answer now. Nobody has to believe it. That\'s what makes it a good oracle.'],
    },
    fallback: 'the host draws from a printed deck (§4.3) for questions read aloud.' },

  // 12 · Round −1: Sealed
  { id: 'sealed', kind: 'sealed', label: 'ROUND −1', title: 'SEALED', minutes: 2.5, section: 'future', w: 0.6, mode: 'wheel', fixed: true,
    tv: { intro: 'This round is scored on 31 December 2027.', reveal: '[n] predictions sealed until 31 December 2027.' },
    phone: { predict: { kind: 'longtext', seconds: 120, fields: [
      { key: 'prediction', prompt: 'One prediction for 2027, about you, this group or the world. Make it checkable.', max: 280 },
      { key: 'confidence', type: 'number', prompt: 'How sure are you? (0–100 %)', min: 0, max: 100 } ] } },
    scoring: { tonight: 0, capsule: { base: 60, rule: 'round(60 * (1 - 2 * (c - o)^2))', min: -60, max: 60 } },
    host: [
      'We are now sending a message to people who don\'t exist yet: us, one year older.',
      'Tonight\'s winner will open them, one year from now.',
    ],
    fallback: 'paper in an envelope the host seals.' },

  // 13 · Round 6, again: A Minute, Later
  { id: 'minute-again', kind: 'minute', run: 2, from: 'minute', deps: ['minute'], label: 'ROUND 6, AGAIN', title: 'A MINUTE, LATER', minutes: 1.5, section: 'future', w: 0.7, mode: 'droste', transition: 'dive',
    tv: { prompt: 'Half an hour has passed. Or so the clock says. Once more: eyes closed, START, and STOP after one minute.',
      reveal: 'At [t5] a minute lasted [m1] seconds. Now it lasts [m2].' },
    phone: { tap: { kind: 'timed-tap', prompt: 'again. same minute. different you.', start: 'START', stop: 'STOP' } },
    scoring: { target: 60000, ranks: [30, 14, 7] },
    host: ['Same minute. Different you.'],
    fallback: 'everyone stands with eyes closed and sits down after a minute; the host watches a clock and names the closest.' },

  // 14 · Round 0: Midnight
  { id: 'midnight', kind: 'midnight', label: 'ROUND 0', title: 'MIDNIGHT', minutes: 1.5, section: 'future', w: 0.25, mode: 'wheel', fixed: true,
    tv: { prompt: 'Write a message for 00:00. Keep it for yourself, or give it to all of us. It stays sealed until midnight.' },
    phone: { message: { kind: 'midnight', seconds: 90, prompt: 'A message for midnight.',
      keep: { label: 'Keep it for me', note: 'It stays on this phone. Nobody else will read it.' },
      share: { label: 'Share it with everyone at midnight', note: 'At 00:00 it appears on every phone, with your sigil and without your name.' } } },
    scoring: { everyone: 14 },
    host: ['This is the only round that ends after the quiz does. Write to yourself, or to all of us. Keep the page open, or open it again after midnight.'],
    fallback: 'paper. Kept messages go in a pocket; shared ones go folded into a bowl, and someone reads them aloud at midnight.' },

  // 15 · THE BEGINNING: final scoreboard
  { id: 'beginning', kind: 'beginning', label: 'THE BEGINNING', title: 'THE BEGINNING', minutes: 2, section: 'beginning', w: 1.0, mode: 'wheel',
    fixed: true, deps: ['prophecy'], transition: 'surface',
    tv: {
      steps: ['THE BEGINNING', 'The prophecy chose [X]. The year chose [Y].', '[Y] has lived until [date] 2027. [Y] keeps the sealed predictions and opens them on 31 December 2027.', 'Restart the year? [Yes]', 'Welcome to our moment of shared reality.'],
      fulfilled: 'The prophecy fulfilled itself.',
    },
    host: [
      'We began at the end, so we finish at the beginning.',
      '[Y], you got furthest into a year that hasn\'t started yet. Nobody gets to the end of a year before it happens, but you came close. Your prize is a duty: on the 31st of December 2027 you open the predictions and read them to us.',
      'In a few hours, all of us will agree that it is 2027, and then it will be. Thank you for deciding it with me.',
      'Welcome to our moment of shared reality.',
    ],
    fallback: 'the host reads the paper scores.' },
];

export default segments;
