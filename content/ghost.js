// The ghost of 2026: character, offer flow words, haunt points. STORY §4.5, verbatim.
// The haunt-point rows are transcribed from the table in §4.5.3 (the guard columns from §4.5.4).
// Row format (see content/schema.md § Haunt points; extras are documented in reports/2a.md):
//   id, seg           the segment the id belongs to (it keeps it even if a fork drops the segment)
//   when              the trigger in words, as in STORY
//   at                the trigger as data: { event, seg, ... }; null for the recorded silence H14
//   where             'tv' | 'phone' (private, the TV shows nothing) | 'tv+phone' | 'tv+all'
//   dialog            { title, text, buttons } (null where dialogRef points to a block below)
//   op, args          the operation the FIRST button runs ('presence' for none); buttons[] per button: op or null
//   stage2            forks only: the room vote { title, text, buttons, options: [segment ids], onTie }
//   onTimeout         index of the button the ghost chooses after 30 s of silence
//   default/on/spare  'on' plays, 'spare' is built but switched off until the user turns it on (3d)
//   3d                'open' until the user marks it 'kept' or 'vetoed'
//   guard             { precondition, result }: what the engine checks (STORY §4.5.4)
//   kindText          STORY's own words for what each button does
// Clock tokens: [t3], [t5], [t8] are the actual start times of #3, #5 and #8; [n] players, [k] a ghost's
// number in the gallery, [x] that phone's measured minute, [Name] the chosen player.
export const haunts = [
  {
    "id": "H1a",
    "seg": "end",
    "when": "at 20:00, as FINAL RESULTS appear",
    "at": {
      "event": "enter",
      "seg": "end"
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "Results loaded before the game.",
      "buttons": [
        "Continue",
        "Continue anyway"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open"
  },
  {
    "id": "H1b",
    "seg": "end",
    "when": "once, on one phone right after it joins",
    "at": {
      "event": "join",
      "count": 2,
      "once": true,
      "phone": "joiner"
    },
    "where": "phone",
    "dialog": {
      "title": "System",
      "text": "1 old year found on this device. Bring it along?",
      "buttons": [
        "Bring it",
        "Bring it"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "private": true,
    "kindText": "presence: both close",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open"
  },
  {
    "id": "H2a",
    "seg": "prophecy",
    "when": "after the Prophecy reveal",
    "at": {
      "event": "reveal",
      "seg": "prophecy",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "Winner selected. Play the rest anyway?",
      "buttons": [
        "Yes",
        "Yes, but slower"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open"
  },
  {
    "id": "H3a",
    "seg": "red-asked",
    "when": "when the yes/no question shows",
    "at": {
      "event": "enter",
      "seg": "red-asked"
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "I'm not looking.",
      "buttons": [
        "Thank you"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence; the ghost's first \"I\"",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open"
  },
  {
    "id": "H3b",
    "seg": "red-asked",
    "when": "at the end of Round 8, before #4 starts",
    "at": {
      "event": "exit",
      "seg": "red-asked"
    },
    "where": "tv+phone",
    "dialog": {
      "title": "System",
      "text": "This year is running long. Shall I shorten it?",
      "buttons": [
        "Shorten it",
        "Keep all of it"
      ]
    },
    "op": "fork",
    "args": {
      "pair": [
        "year",
        "thennow"
      ]
    },
    "buttons": [
      "fork",
      null
    ],
    "stage2": {
      "title": "System",
      "text": "One of these will not happen. Which one stays?",
      "buttons": [
        "What year?",
        "Then / Now"
      ],
      "options": [
        "year",
        "thennow"
      ],
      "onTie": "thennow"
    },
    "where2": "tv+all",
    "kindText": "`fork` of #4 and #6: [Shorten it] opens the room vote; the winner plays now, in #4's slot, and the loser is dropped. [Keep all of it] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "#3 played; neither #4 nor #6 started",
      "result": "✓ both droppable; no segment depends on either (#13 depends on #5, not #6). If #4 drops, H4a–H4d never fire and H13c loses its precondition"
    },
    "timeoutText": "stage 1 [Keep all of it]; a stage 2 tie: [Then / Now], the ghost's own year",
    "onTimeout": 1
  },
  {
    "id": "H4a",
    "seg": "year",
    "when": "after the P1 reveal",
    "at": {
      "event": "reveal",
      "seg": "year",
      "item": "P1"
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "10 days could not be found. I've looked everywhere.",
      "buttons": [
        "Search again",
        "Let them go"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H4b",
    "seg": "year",
    "when": "after the first U-item reveal",
    "at": {
      "event": "reveal",
      "seg": "year",
      "cat": "unknowable",
      "nth": 1
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "The future has been edited.",
      "buttons": [
        "Save",
        "Save as…"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H4c",
    "seg": "year",
    "when": "after the 3rd item's reveal",
    "at": {
      "event": "reveal",
      "seg": "year",
      "n": 3
    },
    "where": "tv+phone",
    "dialog": {
      "title": "System",
      "text": "Too many years are open. Close the rest?",
      "buttons": [
        "Close them",
        "Keep counting"
      ]
    },
    "op": "skip",
    "args": {},
    "buttons": [
      "skip",
      null
    ],
    "kindText": "`skip`: [Close them] ends Round 7 after this item; [Keep counting] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "in Round 7; at least two unplayed items remain",
      "result": "✓ ends items, never a segment"
    },
    "timeoutText": "[Keep counting]",
    "onTimeout": 1
  },
  {
    "id": "H4d",
    "seg": "year",
    "when": "when answers close on the first P or S item after the opener",
    "at": {
      "event": "answers-closed",
      "seg": "year",
      "cat": [
        "past",
        "scheduled"
      ],
      "nth": 1,
      "skip": [
        "P1"
      ]
    },
    "where": "tv+phone",
    "dialog": {
      "title": "System",
      "text": "This year is on record. Shall the room decide it instead?",
      "buttons": [
        "Let the room decide",
        "Keep the record"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "room-median"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Let the room decide] scores this item by the room's median, as a U item; the reveal reads \"The room has decided: [median]. The record said [year].\" and it joins the room's truths. [Keep the record] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "the item is P or S, not P1",
      "result": "✓ no order change"
    },
    "timeoutText": "[Keep the record]",
    "onTimeout": 1
  },
  {
    "id": "H5a",
    "seg": "minute",
    "when": "with the instruction slide",
    "at": {
      "event": "enter",
      "seg": "minute"
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "No clock found in head. Use estimate?",
      "buttons": [
        "OK"
      ]
    },
    "flicker": {
      "title": "ghost of 2026",
      "ms": 200
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H5b",
    "seg": "minute",
    "when": "on one phone, after its STOP",
    "at": {
      "event": "submit",
      "seg": "minute",
      "input": "tap",
      "phase": "stop",
      "once": true,
      "phone": "submitter"
    },
    "where": "phone",
    "dialog": {
      "title": "System",
      "text": "Your minute lasted [x] seconds. Mine has lasted 365 days.",
      "buttons": [
        "Sorry",
        "Same"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "private": true,
    "kindText": "presence: both close",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H6a",
    "seg": "thennow",
    "when": "on the first crossed pair",
    "at": {
      "event": "reveal",
      "seg": "thennow",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "System",
      "text": "Your past has been swapped with someone else's.",
      "buttons": [
        "Keep theirs",
        "Keep both"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H6b",
    "seg": "thennow",
    "when": "after the 2nd crossed pair",
    "at": {
      "event": "reveal",
      "seg": "thennow",
      "n": 2
    },
    "where": "tv+phone",
    "dialog": {
      "title": "System",
      "text": "The next one: present first?",
      "buttons": [
        "Present first",
        "Past first"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "present-first"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Present first] shows the next crossed pair as \"Now it is true that I [now]. On the 1st of January 2026, it was true that I [then].\"; [Past first] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "at least one crossed pair remains before the same-author pair, which is never reordered",
      "result": "✓ no order change"
    },
    "timeoutText": "[Present first]",
    "onTimeout": 0
  },
  {
    "id": "H7a",
    "seg": "ghosts",
    "when": "on the Round 4 title, before the drawing prompt",
    "at": {
      "event": "enter",
      "seg": "ghosts",
      "delay": 2
    },
    "where": "tv+all",
    "dialog": null,
    "dialogRef": "reveal",
    "op": "presence",
    "buttons": [],
    "kindText": "presence: the reveal",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H7b",
    "seg": "ghosts",
    "when": "1:00 into the drawing timer",
    "at": {
      "event": "timer",
      "seg": "ghosts",
      "input": "draw",
      "elapsed": 60
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "[n] people are drawing me. Most of you are close.",
      "buttons": [
        "OK"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H7c",
    "seg": "ghosts",
    "when": "on the gallery with names",
    "at": {
      "event": "reveal",
      "seg": "ghosts",
      "n": "gallery"
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "[n] ghosts detected, not counting me. Remove ghosts?",
      "buttons": [
        "Later",
        "Look at them first"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H7d",
    "seg": "ghosts",
    "when": "on one phone, during guessing",
    "at": {
      "event": "timer",
      "seg": "ghosts",
      "input": "guess",
      "elapsed": 20,
      "phone": "random"
    },
    "where": "phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "You're guessing who drew ghost [k]. I know. I'm not telling.",
      "buttons": [
        "Fine",
        "Please"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "private": true,
    "kindText": "presence: both close",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H8a",
    "seg": "red-returned",
    "when": "on the Round 8, returned title",
    "at": {
      "event": "enter",
      "seg": "red-returned"
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "A question from [t3] has arrived. I kept it for you.",
      "buttons": [
        "Open",
        "Open it then"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H8b",
    "seg": "red-returned",
    "when": "on one phone, after the reveal",
    "at": {
      "event": "reveal",
      "seg": "red-returned",
      "n": 1,
      "phone": "random"
    },
    "where": "phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "For the record: I'm not wearing any. I'm a ghost.",
      "buttons": [
        "OK",
        "Too much"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "private": true,
    "kindText": "presence: both close",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H8c",
    "seg": "red-returned",
    "when": "after the Red reveal, before #9 starts",
    "at": {
      "event": "exit",
      "seg": "red-returned"
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "The year is almost over. Shall I make it shorter still?",
      "buttons": [
        "Make it shorter",
        "Leave it long"
      ]
    },
    "op": "fork",
    "args": {
      "pair": [
        "consensus",
        "descendants"
      ]
    },
    "buttons": [
      "fork",
      null
    ],
    "stage2": {
      "title": "ghost of 2026",
      "text": "One of these will not happen. Which one stays?",
      "buttons": [
        "Consensus Reality",
        "The Descendants"
      ],
      "options": [
        "consensus",
        "descendants"
      ],
      "onTie": "consensus"
    },
    "where2": "tv+all",
    "kindText": "`fork` of #9 and #10: [Make it shorter] opens the room vote; the winner plays now, in #9's slot, and the loser is dropped. [Leave it long] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "#8 played; neither #9 nor #10 started",
      "result": "✓ both droppable; no deps. If #9 drops, H9a–H9f never fire and midnight's truths hold only the U medians"
    },
    "timeoutText": "stage 1 [Leave it long]; a stage 2 tie: [Consensus Reality] (the descendants have never heard of it, H10a)",
    "onTimeout": 1
  },
  {
    "id": "H9a",
    "seg": "consensus",
    "when": "after decree 1",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Reality updated. 1 truth changed. I liked the old one.",
      "buttons": [
        "OK",
        "Undo"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H9b",
    "seg": "consensus",
    "when": "after decree 2",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 2
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Reality updated. 2 truths changed. Old truths moved to Memories. That's where I live now.",
      "buttons": [
        "OK"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H9c",
    "seg": "consensus",
    "when": "after decree 3",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 3
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Storage almost full. Forget something to make room?",
      "buttons": [
        "Forget 2025",
        "Forget Mondays"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence; 2026 is conspicuously not offered",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H9d",
    "seg": "consensus",
    "when": "after decree 4",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 4
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "You are now the authority on reality.",
      "buttons": [
        "Accept",
        "Accept"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H9e",
    "seg": "consensus",
    "when": "after decree 2, with H9b",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 2
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "The majority has been right all evening. Shall we hear the others?",
      "buttons": [
        "Hear the others",
        "Stay with the majority"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "minority-decree"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Hear the others] makes the next question's decree the least-voted answer that got at least one vote (ties: all tied are true); its voters get the majority's days and the decree reads \"By decision of this room's minority, it is now true that: [answer].\" [Stay with the majority] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "in Round 3; the round is not ending after this item",
      "result": "✓ no order change"
    },
    "timeoutText": "[Hear the others]",
    "onTimeout": 0
  },
  {
    "id": "H9f",
    "seg": "consensus",
    "when": "after decree 3",
    "at": {
      "event": "reveal",
      "seg": "consensus",
      "n": 3
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "How long was I? Ask them again?",
      "buttons": [
        "Ask again",
        "Let it be"
      ]
    },
    "op": "rewind",
    "args": {
      "seg": "consensus",
      "item": "C2"
    },
    "buttons": [
      "rewind",
      null
    ],
    "kindText": "`rewind` of C2: [Ask again] replays C2, which scores again; the new decree replaces the old one and reads \"Previously, by decision of this room: [old]. Now: [new].\" [Let it be] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "C2 played (it is the opener); no rewind of C2 yet",
      "result": "✓ replays a played item"
    },
    "timeoutText": "[Ask again]",
    "onTimeout": 0
  },
  {
    "id": "H10a",
    "seg": "descendants",
    "when": "on the Round 2 title",
    "at": {
      "event": "enter",
      "seg": "descendants"
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "New message from 2126. Sender: your descendants. They have never heard of me.",
      "buttons": [
        "Reply",
        "Apologise"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H10b",
    "seg": "descendants",
    "when": "0:30 into the writing timer",
    "at": {
      "event": "timer",
      "seg": "descendants",
      "input": "write",
      "elapsed": 30
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "May I add one?",
      "buttons": [
        "Add it",
        "No"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "ghost-entry"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Add it] adds the ghost's entry, \"They ended a perfectly good year every December, on purpose, and celebrated.\", to the vote; its author reveals as \"2026\" and its votes give days to nobody. [No] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "the vote has not opened",
      "result": "✓ no order change"
    },
    "timeoutText": "[Add it]",
    "onTimeout": 0
  },
  {
    "id": "H10c",
    "seg": "descendants",
    "when": "when voting closes",
    "at": {
      "event": "answers-closed",
      "seg": "descendants",
      "input": "vote"
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Read them from the winner down?",
      "buttons": [
        "Winner first",
        "Keep the suspense"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "winner-first"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Winner first] reveals the top three first to third; [Keep the suspense] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "at least three entries",
      "result": "✓ no order change"
    },
    "timeoutText": "[Winner first]",
    "onTimeout": 0
  },
  {
    "id": "H11a",
    "seg": "oracle",
    "when": "when the first card turns",
    "at": {
      "event": "reveal",
      "seg": "oracle",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "The answer arrived 0.4 seconds before the question.",
      "buttons": [
        "Accept",
        "Ask anyway"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H11b",
    "seg": "oracle",
    "when": "after the 2nd public reading",
    "at": {
      "event": "reveal",
      "seg": "oracle",
      "n": 2
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "The next answer is ready. The question isn't. Show the answer first?",
      "buttons": [
        "Answer first",
        "Question first"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "answer-first"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Answer first] turns the next card before the host reads its question; [Question first] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "at least one unread question remains",
      "result": "✓ no order change"
    },
    "timeoutText": "[Answer first]",
    "onTimeout": 0
  },
  {
    "id": "H11c",
    "seg": "oracle",
    "when": "after the 3rd public reading",
    "at": {
      "event": "reveal",
      "seg": "oracle",
      "n": 3
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "I've answered enough questions for one year. Stop here?",
      "buttons": [
        "Stop here",
        "One more"
      ]
    },
    "op": "skip",
    "args": {},
    "buttons": [
      "skip",
      null
    ],
    "kindText": "`skip`: [Stop here] ends the public reading after this card; [One more] does nothing",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open",
    "guard": {
      "precondition": "at least two unread questions remain",
      "result": "✓ the phones still get their cards and the +14 still applies"
    },
    "timeoutText": "[One more]",
    "onTimeout": 1
  },
  {
    "id": "H11d",
    "seg": "oracle",
    "when": "at the end of the round",
    "at": {
      "event": "exit",
      "seg": "oracle"
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Causality restored. Sorry for any inconvenience.",
      "buttons": [
        "OK"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H11e",
    "seg": "oracle",
    "when": "only if card 13 (The Ghost Who Stayed) is read publicly",
    "at": {
      "event": "reveal",
      "seg": "oracle",
      "card": 13
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "That card is not about me. I am not on holiday.",
      "buttons": [
        "OK"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H12a",
    "seg": "sealed",
    "when": "when the seals form",
    "at": {
      "event": "reveal",
      "seg": "sealed",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Save until 31.12.2027? I won't be there.",
      "buttons": [
        "Save",
        "Save anyway"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H12b",
    "seg": "sealed",
    "when": "0:45 into the writing timer",
    "at": {
      "event": "timer",
      "seg": "sealed",
      "input": "predict",
      "elapsed": 45
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "May I seal one too?",
      "buttons": [
        "Let it",
        "No"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "ghost-prediction"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Let it] adds the ghost's prediction to the time capsule: \"2026 will not end.\" at 100 %, author \"2026\"; the reveal reads \"[n] predictions sealed until 31 December 2027. One of them is mine.\" [No] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "the time capsule is not yet saved",
      "result": "✓ Sealed does not move"
    },
    "timeoutText": "[Let it]",
    "onTimeout": 0
  },
  {
    "id": "H13a",
    "seg": "minute-again",
    "when": "on the reveal",
    "at": {
      "event": "reveal",
      "seg": "minute-again",
      "n": 1
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Your minute has been updated. Previous version: [t5].",
      "buttons": [
        "Compare",
        "Keep both"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H13b",
    "seg": "minute-again",
    "when": "with the instruction slide, before START",
    "at": {
      "event": "enter",
      "seg": "minute-again"
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "This minute could have one more second. Shall it?",
      "buttons": [
        "Add a second",
        "Leave it"
      ]
    },
    "op": "chaos",
    "args": {
      "effect": "plus-second"
    },
    "buttons": [
      "chaos",
      null
    ],
    "kindText": "`chaos`: [Add a second] scores this run against 61.0 s, and the reveal adds \"This minute had 61 seconds, at the request of [Name].\" (\"of 2026\" after a timeout); [Leave it] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "START not yet open",
      "result": "✓ no order change"
    },
    "timeoutText": "[Add a second]",
    "onTimeout": 0
  },
  {
    "id": "H13c",
    "seg": "minute-again",
    "when": "after the reveal, only if no rewind has played this evening",
    "at": {
      "event": "exit",
      "seg": "minute-again",
      "requires": "no-rewind-yet"
    },
    "where": "tv+phone",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Before you go: one of the old years again?",
      "buttons": [
        "Ask it again",
        "Let it go"
      ]
    },
    "op": "rewind",
    "args": {
      "seg": "year",
      "item": "P1"
    },
    "buttons": [
      "rewind",
      null
    ],
    "kindText": "`rewind` of P1: [Ask it again] replays P1 before #14, which scores again with the exact-year bonus; reveal line \"Same ten days. Still missing.\"; [Let it go] does nothing",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open",
    "guard": {
      "precondition": "P1 played (#4 not dropped); no rewind played this evening; #14 not started",
      "result": "✓ #14 keeps its place after #13"
    },
    "timeoutText": "[Ask it again]",
    "onTimeout": 0
  },
  {
    "id": "H14",
    "seg": "midnight",
    "when": "none",
    "at": null,
    "where": null,
    "dialog": null,
    "op": null,
    "buttons": [],
    "kindText": "—",
    "default": null,
    "on": false,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H15a",
    "seg": "beginning",
    "when": "step 4 of #15",
    "at": {
      "event": "step",
      "seg": "beginning",
      "step": 4
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Restart the year?",
      "buttons": [
        "Yes"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence; the host's tap on the conductor phone advances to the loop slide, as in §3 #15. The ghost means 2026; the wheel lands on 31 December 2026, tonight",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H15b",
    "seg": "beginning",
    "when": "step 1, as every sigil reaches its date",
    "at": {
      "event": "step",
      "seg": "beginning",
      "step": 1
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Nobody got to the end of me. Good.",
      "buttons": [
        "Sorry",
        "Sorry"
      ]
    },
    "op": "presence",
    "buttons": [
      null,
      null
    ],
    "kindText": "presence",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  },
  {
    "id": "H15c",
    "seg": "beginning",
    "when": "on the countdown slide, 60 s after step 5",
    "at": {
      "event": "step",
      "seg": "beginning",
      "step": 5,
      "delay": 60
    },
    "where": "tv",
    "dialog": {
      "title": "ghost of 2026",
      "text": "Restarted. This is not the year I meant.",
      "buttons": [
        "OK"
      ]
    },
    "op": "presence",
    "buttons": [
      null
    ],
    "kindText": "presence",
    "default": "spare",
    "on": false,
    "spare": true,
    "3d": "open"
  },
  {
    "id": "H00a",
    "seg": "midnight",
    "when": "at 00:00",
    "at": {
      "event": "clock",
      "time": "00:00"
    },
    "where": "tv+all",
    "dialog": null,
    "dialogRef": "midnight",
    "op": "presence",
    "buttons": [],
    "kindText": "presence; on phones its one button opens the midnight messages",
    "default": "on",
    "on": true,
    "spare": false,
    "3d": "open"
  }
];

export const character = [
  {
    "phase": "unnamed",
    "segments": "#1–6",
    "titleBar": "System",
    "does": "Polite, slightly off. First says \"I\" in H3a. Its first offers come with no explanation, from nobody."
  },
  {
    "phase": "revealed",
    "segments": "#7",
    "titleBar": "System → ghost of 2026",
    "does": "Introduces itself on every screen at once (§4.5.5). Assumes every drawing is a portrait of it."
  },
  {
    "phase": "bargaining",
    "segments": "#8–13",
    "titleBar": "ghost of 2026",
    "does": "Asks to replay, to shorten the year, to add itself to rounds. Afraid of being forgotten by 2126."
  },
  {
    "phase": "letting go",
    "segments": "#14 → 00:00",
    "titleBar": "ghost of 2026, then ghost of 2026 (not responding)",
    "does": "Silent in Midnight. Asks once to restart the year, and the restart lands in 2027. At 00:00 it stops responding."
  }
];

export const titles = {
  "unnamed": "System",
  "named": "ghost of 2026",
  "closed": "ghost of 2026 (not responding)"
};

export const flow = {
  "open": {
    "tv": "Waiting for [Name].",
    "phone": "it is asking you.",
    "conductor": "ghost → [Name] · [operation] · [exorcise]"
  },
  "tap": {
    "tv": "[Name] chose [button].",
    "phone": "done. it will remember that.",
    "conductor": "[Name] chose [button]"
  },
  "timeout": {
    "tv": "[Name] said nothing. I choose [button].",
    "phone": "it chose for you.",
    "conductor": "timeout → [button]"
  },
  "exorcise": {
    "phone": "the same line",
    "conductor": "exorcised"
  },
  "forkWaiting": "Waiting for all of you.",
  "forkResult": "[Winner] stays. [Loser] will never have happened."
};

export const exorciseLines = [
  "Exorcised. I was only asking.",
  "Exorcised. I'll be in the corner.",
  "Exorcised again. I'm still here.",
  "Exorcised. You can't exorcise a whole year, you know."
];

export const seconds = {
  "offer": 30,
  "presenceTv": 8,
  "presencePhone": 15,
  "result": 3
};

export const afterDrop = {
  "year": {
    "fork": "H3b",
    "host": "The room has decided that this round never happened. If you remember it, you're wrong.",
    "transition": null
  },
  "thennow": {
    "fork": "H3b",
    "host": "Who you were will stay a mystery tonight. Let's guess some years instead.",
    "transition": null
  },
  "consensus": {
    "fork": "H8c",
    "host": "Reality will not be voted on tonight. It stays exactly as wrong as it was.",
    "transition": "The present was short. The room voted it away. Now let's meet the people who will judge it."
  },
  "descendants": {
    "fork": "H8c",
    "host": "Our descendants have been cancelled, by a vote. They took it well.",
    "transition": "The present is settled: it's whatever you just voted. Our descendants will not be joining us. Now the year answers your questions."
  }
};

export const reveal = {
  "seg": "ghosts",
  "delay": 2,
  "steps": [
    {
      "title": "System",
      "text": "May I introduce myself?",
      "buttons": [
        "Yes",
        "You already have"
      ]
    },
    {
      "title": "ghost of 2026",
      "text": "I am the ghost of 2026. I've been in your dialogs all evening. I'd like to stay a little past midnight.",
      "buttons": [
        "Hello",
        "No"
      ],
      "after": 4,
      "orOnTap": true
    }
  ],
  "onNo": "Noted. I'm staying anyway.",
  "host": "It seems the year has joined us. Draw it while it's here."
};

export const midnight = {
  "phone": {
    "title": "ghost of 2026 (not responding)",
    "text": "2026 has stopped responding.",
    "buttons": [
      "Let it go"
    ],
    "opens": "midnight-messages",
    "timeout": null
  },
  "tv": {
    "title": "ghost of 2026 (not responding)",
    "text": "2026 has stopped responding.",
    "buttons": [
      "Wait",
      "Let it go"
    ],
    "after": 4,
    "then": "2026 has closed."
  }
};

export default { haunts, character, titles, flow, exorciseLines, seconds, afterDrop, reveal, midnight };
