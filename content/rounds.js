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
      'As you can see, all of you finish on the 31st of December 2027. Tonight only decides the order.',
      'Nothing physical happens at midnight. The Earth crosses no line, and an orbit has no starting point. We just all agree that a year has ended. This quiz works the same way: whatever this room agrees on is true.',
    ],
    fallback: 'the host speaks the lines; players keep score on paper.' },

  // 2 · Round 9: The Prophecy
  { id: 'prophecy', kind: 'prophecy', label: 'ROUND 9', title: 'THE PROPHECY', minutes: 1.5, section: 'end', w: 0.2, mode: 'wheel',
    tv: { prompt: 'Who will win tonight?', points: 'You score in days. Everyone starts on 1 January 2027.', reveal: '[Name] starts on 31 January.' },
    phone: { vote: { kind: 'vote-players', prompt: 'Who will win tonight?', self: true, seconds: 60 } },
    scoring: { chosen: 30, believer: 7 },
    reveal: { sigilTo: '2027-01-31' },
    host: {
      intro: [
        'Before anything happens, we decide how it ends.',
        'You score in days. You all start on the 1st of January 2027, and every good answer moves you forward. Whoever gets furthest into 2027 before it has even started wins.',
        'First points: whoever the room picks gets a month, and everyone who picked them gets a week. Voting for yourself is allowed.',
      ],
      reveal: ['[Name] starts on the 31st of January. A prophecy is only a head start.'],
      believers: ['Everyone who voted for [Name]: one week each.'],
    },
    fallback: 'show of hands.' },

  // 3 · Round 8: Red, asked
  { id: 'red-asked', kind: 'red', phase: 'ask', label: 'ROUND 8', title: 'RED', minutes: 1, section: 'past', w: 0.3, mode: 'wheel',
    tv: { prompt: 'Are you wearing red underwear right now? Nobody will see your answer.', after: 'You\'ll see the answer later.' },
    phone: {
      wearing: { kind: 'yesno', prompt: 'Are you wearing red underwear right now? Nobody will see your answer.', seconds: 60 },
    },
    host: [
      'In Italy, Spain and much of Latin America, red underwear on New Year\'s Eve brings luck or love.',
      'Just yes or no. Nobody sees your answer, and nothing is scored now.',
      'We won\'t check. We\'ll believe you. That\'s the whole verification method of this quiz.',
    ],
    fallback: 'at #8, everyone closes their eyes and raises a hand if wearing red; the host counts.' },

  // 4 · Round 7: What Year? (item-heavy, group choice; the title gives no hint of past or future)
  { id: 'year', kind: 'year', label: 'ROUND 7', title: 'WHAT YEAR?', minutes: 6, section: 'past', w: 0.35, mode: 'wheel',
    droppable: true, repeatable: true, opener: 'P1', timer: 360, itemSeconds: 60,
    items: yearDeck.map(d => ({ id: d.id, cat: yearCat(d) })),
    // The TV and the phone both show the item's own prompt (decks.year[].prompt); nothing shows its category.
    tv: {
      intro: 'Every event has a year. Guess it.',
      official: 'The room has decided: [median].',
    },
    phone: { guess: { kind: 'number', era: true, neverOn: 'all', never: 'Never', seconds: 60 } },
    scoring: { ranks: [30, 14, 7], exact: 30, never: 30, exactNotFor: 'approx' },
    host: {
      intro: [
        'Type the year on your phone. The switch is for years before year 1.',
        'Some of these nobody can know. For those, your median becomes the official year, and if reality disagrees later, reality is wrong.',
        'If you think it never happens, tap Never. If most of you do, it never happens.',
        'Closest guess: a month. Second: two weeks. Third: a week. The exact year: another month.',
      ],
    },
    fallback: 'players call out years; the host reads the answer.' },

  // 5 · Round 6: How Long Is a Minute?
  { id: 'minute', kind: 'minute', run: 1, label: 'ROUND 6', title: 'HOW LONG IS A MINUTE?', minutes: 1.5, section: 'past', w: 0.4, mode: 'wheel',
    tv: { prompt: 'Tap START, close your eyes, tap STOP after one minute.', reveal: 'In this room, a minute lasts [median] seconds.' },
    phone: { tap: { kind: 'timed-tap', prompt: 'Tap START, close your eyes, tap STOP after one minute.', start: 'START', stop: 'STOP', seconds: 150 } },
    scoring: { target: 60000, ranks: [30, 14, 7] },
    host: {
      intro: [
        'Nobody has a clock in their head, but everyone has an opinion about how long a minute is.',
        'Tap START, close your eyes, and tap STOP when you think a minute has passed. No counting, no clocks.',
      ],
      reveal: ['In this room, a minute lasts [median] seconds. [Shortest] lives fast. [Longest] takes their time.'],
    },
    fallback: 'everyone stands with eyes closed and sits down after a minute; the host watches a clock and names the closest.' },

  // 6 · Round 5: Then / Now
  { id: 'thennow', kind: 'thennow', label: 'ROUND 5', title: 'THEN / NOW', minutes: 4.5, section: 'past', w: 0.45, mode: 'droste', droppable: true,
    tv: {
      prompt: 'One sentence about who you were. One about who you are.',
      pair: 'On the 1st of January 2026, it was true that I [then]. Now it is true that I [now].',
      last: 'This one belongs together.',
    },
    phone: { write: { kind: 'longtext', seconds: 120, prompt: 'One sentence about who you were. One about who you are.', private: { label: 'Only for me' }, fields: [
      { key: 'then', prompt: 'On the 1st of January 2026, it was true that I …', hint: 'something that is no longer true', max: 200 },
      { key: 'now', prompt: 'Now it is true that I …', hint: 'something that wasn\'t true back then', max: 200 } ] } },
    scoring: { everyone: 14 },
    reveal: { pairs: 5, lastSameAuthor: true },
    host: {
      intro: [
        'Two sentences. One about someone who no longer exists: you, a year ago. One about you now.',
        'Tick Only for me, and your sentences stay off the screen. Everyone gets two weeks, whatever they write.',
      ],
      pairs: ['We swapped your pasts and presents. Every sentence here is true, just not about one person.'],
      last: ['This one belongs together. Somebody here was that, and is now this.'],
      equal: ['Two weeks pass, for everyone. That\'s how time works.'],
    },
    fallback: 'paper slips in two hats; the host draws one from each.' },

  // 7 · Round 4: The Ghost of 2026
  { id: 'ghosts', kind: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026', minutes: 6, section: 'past', w: 0.5, mode: 'wheel',
    tv: {
      draw: 'Draw the ghost of your 2026: whatever followed you this year.',
      guess: 'Who drew which ghost?',
    },
    phone: {
      draw: { kind: 'draw', seconds: 150, prompt: 'Draw the ghost of your 2026: whatever followed you this year.' },
      guess: { kind: 'guess-author', seconds: 90, prompt: 'Who drew which ghost?', count: 3 },
    },
    scoring: { correct: 14, artist: 3 },
    reveal: { count: 4, minutes: 2 },
    host: {
      intro: ['Every year leaves a ghost. Tonight we look at them together, so they can leave.'],
      draw: ['Draw it on your phone. You have two and a half minutes.'],
      guess: ['Your phone shows three ghosts, never your own. Guess who drew each. Two weeks per right guess, and the artist gets three days for each person who got them.'],
      artist: ['[Name], who is this ghost?'],
    },
    fallback: 'paper and pens; drawings held up; guesses aloud.' },

  // 8 · Round 8, returned: Red, revealed
  { id: 'red-returned', kind: 'red', phase: 'reveal', from: 'red-asked', deps: ['red-asked'], label: 'ROUND 8, RETURNED', title: 'RED', minutes: 1, section: 'present', w: 0.6, mode: 'droste', transition: 'dive',
    tv: { intro: 'Back to the red underwear.', prompt: 'How many of the people playing are wearing red underwear?', answer: '[k] of [n] of you are wearing red underwear.' },
    phone: { count: { kind: 'number', prompt: 'How many of the people playing are wearing red underwear?', min: 0, max: 'players', seconds: 60 } },
    scoring: { ranks: [30, 14, 7] },
    host: [
      'Remember the red underwear? You answered for yourselves. Now guess for the room: how many said yes? Closest gets a month.',
      'Asked at the start, answered in the middle. Nothing changed in between. Underwear is very stable.',
      'Those in red: a lucky year. Everyone else: a year.',
    ],
    fallback: 'the hands-up count from #3.' },

  // 9 · Round 3: Consensus Reality (item-heavy, group choice)
  { id: 'consensus', kind: 'consensus', label: 'ROUND 3', title: 'CONSENSUS REALITY', minutes: 3.5, section: 'present', w: 0.7, mode: 'wheel',
    droppable: true, repeatable: true, opener: 'C2', timer: 210, itemSeconds: 60,
    items: consensusDeck.map(d => d.id),
    tv: { intro: 'There are no correct answers. The majority is correct.', decree: 'By decision of this room, it is now true that: [answer].', minority: 'Minority reports' },
    phone: { answer: { kind: 'choice', seconds: 60, free: { prompt: 'Or say what is true: …', max: 40 } } },
    // STORY §3 #9: answers match after normalizing case, spaces, punctuation, a leading "a"/"the", "gray" = "grey"
    normalize: { case: true, spaces: true, punctuation: true, leading: ['a', 'the'], equate: [['gray', 'grey']] },
    scoring: { majority: 21 },
    host: {
      intro: [
        'There are no correct answers here. The majority is correct.',
        'Truth is whatever most of you say. Everyone in the majority gets three weeks.',
        'You can also type your own answer. If enough of you type the same thing, it becomes an option and can win.',
      ],
      ifGuests: ['Last time we established that truth is what we collectively decide. Tonight we apply it to time.'],
    },
    fallback: 'show of hands.' },

  // 10 · Round 2: The Descendants
  { id: 'descendants', kind: 'descendants', label: 'ROUND 2', title: 'THE DESCENDANTS', minutes: 3.5, section: 'future', w: 0.75, mode: 'droste', droppable: true,
    tv: { intro: 'It is 2126. What do your descendants find most absurd about how we lived?', vote: 'Which one is the most absurd?', reveal: 'Our descendants have spoken. Rude, but fair.' },
    phone: {
      write: { kind: 'text', seconds: 90, max: 80, prompt: 'It is 2126. What do your descendants find most absurd about how we lived?' },
      vote: { kind: 'vote-entries', prompt: 'Which one is the most absurd?', own: false, seconds: 60 },
    },
    scoring: { perVote: 7 },
    reveal: { top: 3 },
    host: {
      intro: [
        'It is 2126. Your great-great-grandchildren are studying 2026 at school.',
        'We are somebody\'s ancestors. Let\'s hear what they will laugh about.',
        'Write one line, then vote for the most absurd one that isn\'t yours. A week per vote.',
      ],
      reveal: ['Our descendants have spoken. Rude, but fair.'],
    },
    fallback: 'entries read aloud; applause decides.' },

  // 11 · Round 1: The Oracle (items added at runtime)
  { id: 'oracle', kind: 'oracle', label: 'ROUND 1', title: 'THE ORACLE', minutes: 5.5, section: 'future', w: 0.85, mode: 'droste',
    itemHeavy: true, timer: 240,
    tv: { intro: 'Ask the year one question. Anything you want to know.', end: 'Look at your phone: your own answer is there.' },
    phone: { ask: { kind: 'ask', seconds: 90, max: 140, prompt: 'Ask the year one question. Anything you want to know.', note: 'It may be read aloud, without your name.' } },
    scoring: { everyone: 14 },
    host: {
      intro: [
        'All year you have answered questions. Now the year answers yours.',
        'Some of these answers were written before you asked.',
        'Your question may be read aloud, without your name. Everyone advances two weeks.',
      ],
      end: ['Everyone has an answer now. Nobody has to believe it.'],
    },
    fallback: 'the host draws from a printed deck (§4.3) for questions read aloud.' },

  // 12 · Round −1: Sealed
  { id: 'sealed', kind: 'sealed', label: 'ROUND −1', title: 'SEALED', minutes: 2.5, section: 'future', w: 0.6, mode: 'wheel', fixed: true,
    tv: { intro: 'One prediction for 2027, about you, this group or the world. Make it checkable.', reveal: '[n] predictions sealed until 31 December 2027.' },
    phone: { predict: { kind: 'longtext', seconds: 120, prompt: 'One prediction for 2027, about you, this group or the world. Make it checkable.', fields: [
      { key: 'prediction', prompt: 'My prediction for 2027:', max: 280 },
      { key: 'confidence', type: 'number', prompt: 'How sure are you? (0–100 %)', min: 0, max: 100 } ] } },
    scoring: { tonight: 0, capsule: { base: 60, rule: 'round(60 * (1 - 2 * (c - o)^2))', min: -60, max: 60 } },
    host: [
      'These go to people who don\'t exist yet: us, a year older.',
      'This round is scored on 31 December 2027. Then the group votes on each prediction: did it come true?',
      'Say how sure you are, honestly. Sure and right earns up to two months, sure and wrong costs up to two months, and fifty-fifty earns a month either way.',
      'Tonight\'s winner will open them, one year from now.',
    ],
    fallback: 'paper in an envelope the host seals.' },

  // 13 · Round 6, again: A Minute, Later
  { id: 'minute-again', kind: 'minute', run: 2, from: 'minute', deps: ['minute'], label: 'ROUND 6, AGAIN', title: 'A MINUTE, LATER', minutes: 1.5, section: 'future', w: 0.7, mode: 'droste', transition: 'dive',
    tv: { prompt: 'Once more: tap START, close your eyes, tap STOP after one minute.',
      reveal: 'At [t5] a minute lasted [m1] seconds. Now it lasts [m2].' },
    phone: { tap: { kind: 'timed-tap', prompt: 'Once more: tap START, close your eyes, tap STOP after one minute.', start: 'START', stop: 'STOP', seconds: 150 } },
    scoring: { target: 60000, ranks: [30, 14, 7] },
    host: ['Half an hour has passed, according to the clock.', 'Same minute. Different you.'],
    fallback: 'everyone stands with eyes closed and sits down after a minute; the host watches a clock and names the closest.' },

  // 14 · Round 0: Midnight
  { id: 'midnight', kind: 'midnight', label: 'ROUND 0', title: 'MIDNIGHT', minutes: 1.5, section: 'future', w: 0.25, mode: 'wheel', fixed: true,
    tv: { prompt: 'A message for midnight: keep it for yourself, or share it with all of us.' },
    phone: { message: { kind: 'midnight', seconds: 90, prompt: 'A message for midnight: keep it for yourself, or share it with all of us.',
      keep: { label: 'Keep it for me', note: 'It stays on this phone. Nobody else will read it.' },
      share: { label: 'Share it with everyone at midnight', note: 'At 00:00 every phone shows it, with your sigil, without your name.' } } },
    scoring: { everyone: 14 },
    host: [
      'This round ends after the quiz does. Write to yourself or to all of us. Keep the page open, or open it again after midnight.',
      'It stays sealed until 00:00. A kept message opens only on your phone. A shared one opens on every phone, without your name.',
    ],
    fallback: 'paper. Kept messages go in a pocket; shared ones go folded into a bowl, and someone reads them aloud at midnight.' },

  // 15 · THE BEGINNING: final scoreboard
  { id: 'beginning', kind: 'beginning', label: 'THE BEGINNING', title: 'THE BEGINNING', minutes: 2, section: 'beginning', w: 1.0, mode: 'wheel',
    fixed: true, deps: ['prophecy'], transition: 'surface',
    tv: {
      steps: ['THE BEGINNING', 'The prophecy chose [X]. The year chose [Y].', '[Y] has lived until [date] 2027.', 'Restart the year? [Yes]', 'Welcome to our moment of shared reality.'],
      fulfilled: 'The prophecy fulfilled itself.',
    },
    host: [
      'We began at the end, so we finish at the beginning.',
      '[Y], you got furthest into a year that hasn\'t started yet. Your prize is a job: on the 31st of December 2027 you open the predictions and read them to us.',
      'In a few hours we\'ll all agree that it\'s 2027, and then it will be. Thanks for deciding it with me.',
      'Welcome to our moment of shared reality.',
    ],
    fallback: 'the host reads the paper scores.' },
];

export default segments;
