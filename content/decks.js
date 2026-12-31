// Prepared decks: STORY §4.1 (year), §4.2 (consensus), §4.3 (oracle).
// Generated once from STORY.md by a transcription script and then maintained by hand;
// the text is verbatim (test/content.mjs checks it against STORY.md). Fixed clock times are tokens:
// [t3] = actual start time of #3 (Red, asked), [t5] = #5 (Minute), [t8] = #8 (Red, returned).
export const year = [
  {
    "id": "P1",
    "cat": "past",
    "teaser": "Ten days go missing",
    "opener": true,
    "prompt": "The Pope deletes ten days from the calendar. What year?",
    "answer": 1582,
    "approx": false,
    "reveal": "For ten days nobody was born, nobody died, and nothing happened.",
    "note": "Thursday the 4th of October 1582 was followed directly by Friday the 15th of October: the Gregorian calendar. Britain refused to join for 170 years, until 1752.",
    "source": "en.wikipedia.org/wiki/Gregorian_calendar: \"The Julian calendar day Thursday, 4 October 1582 was followed by the first day of the Gregorian calendar, Friday, 15 October 1582\"; en.wikipedia.org/wiki/Calendar_(New_Style)_Act_1750: \"Wednesday, 2 September 1752 be followed by Thursday, 14 September 1752\"; 170 = 1752 − 1582"
  },
  {
    "id": "P2",
    "cat": "past",
    "teaser": "The longest year",
    "prompt": "What was the longest year?",
    "answer": -46,
    "approx": false,
    "reveal": "This year lasted 445 days. Ours only felt like it.",
    "note": "46 BCE. Julius Caesar stretched it to put the calendar back in line with the seasons. It was later called the year of confusion.",
    "source": "en.wikipedia.org/wiki/46_BC: \"the longest calendar year in recorded history, lasted 445 days\"; iflscience.com (46 BCE article): \"sometimes referred to as annus confusionis\""
  },
  {
    "id": "P8",
    "cat": "past",
    "teaser": "Where time begins",
    "prompt": "The world agrees that time starts at Greenwich. What year?",
    "answer": 1884,
    "approx": false,
    "reveal": "The vote was 22 to 1. Time zones are a vote.",
    "note": "Delegates from around the world met in Washington and agreed that longitude, and the world's clock, start at Greenwich. France and Brazil abstained.",
    "source": "en.wikipedia.org/wiki/International_Meridian_Conference: \"fixing the meridian at Greenwich, was passed 22–1 (San Domingo, now the Dominican Republic, voted against); France and Brazil abstained.\""
  },
  {
    "id": "P9",
    "cat": "past",
    "teaser": "Summer time",
    "prompt": "Germany sets every clock forward one hour: the first summer time. What year?",
    "answer": 1916,
    "approx": false,
    "reveal": "Summer time began as a war measure.",
    "note": "The German Empire, 30 April 1916, in the middle of World War I: the world's first country-wide summer time.",
    "source": "timeanddate.com/time/europe/daylight-saving-history.html: \"On April 30, 1916, at the height of World War I, clocks in the German Empire were set forward by one hour to start the world's first countrywide DST\""
  },
  {
    "id": "P10",
    "cat": "past",
    "teaser": "The second leaves the Earth",
    "prompt": "The second becomes 9,192,631,770 oscillations of a caesium atom. What year?",
    "answer": 1967,
    "approx": false,
    "reveal": "Since then, the second ignores the Earth's rotation.",
    "note": "Until 1967 the second was a fraction of the day. Since then, a second has had nothing to do with the Earth's rotation.",
    "source": "bipm.org/en/committees/cg/cgpm/13-1967/resolution-1: \"The second is the duration of 9 192 631 770 periods of the radiation corresponding to the transition between the two hyperfine levels…\""
  },
  {
    "id": "P11",
    "cat": "past",
    "teaser": "23:59:60",
    "prompt": "For the first time, the world's clocks show 23:59:60. What year?",
    "answer": 1972,
    "approx": false,
    "reveal": "27 leap seconds have been added since.",
    "note": "An extra second, because the Earth turns slightly slower than atomic clocks tick. The last one was on the 31st of December 2016.",
    "source": "nist.gov (leap seconds): \"The first leap second was inserted into the UTC time scale on June 30, 1972.\"; en.wikipedia.org/wiki/Leap_second: \"In total, 27 leap seconds were added to UTC, with the final occurring on 31 December 2016\""
  },
  {
    "id": "P16",
    "cat": "past",
    "teaser": "Lighter before match",
    "prompt": "A German chemist invents the lighter. Hint: the match comes later. What year?",
    "answer": 1823,
    "approx": false,
    "reveal": "The lighter came three years before the match.",
    "note": "Döbereiner's lamp, 1823. The first friction match followed three years later.",
    "source": "en.wikipedia.org/wiki/Döbereiner's_lamp: \"a lighter invented in 1823\"; smokingpipes.com: \"the first lighter was invented in 1823, three years before the first friction match\""
  },
  {
    "id": "P19",
    "cat": "past",
    "teaser": "The first Brazilian butt lift",
    "prompt": "What year was the first Brazilian butt lift?",
    "answer": 1964,
    "approx": false,
    "reveal": "Dr Ivo Pitanguy publishes the first buttock-lift surgery, in Brazil.",
    "note": "The modern version, with fat grafting, came decades later.",
    "source": "dazeddigital.com/beauty/article/46497: \"In 1964, Pitanguy published a paper on early buttock lift surgery, which removed excess skin and tissue to correct sagging.\" The user's 1960 was not found; \"decades later\" is not checked"
  },
  {
    "id": "P20",
    "cat": "past",
    "teaser": "Death of the last dinosaur",
    "prompt": "The last dinosaur dies. What year?",
    "answer": -66038942,
    "approx": true,
    "reveal": "The Chicxulub asteroid hits Earth. It happened on an otherwise quaint spring Tuesday.",
    "note": "About 66 million years ago (66,043,000 ± 11,000). The spring comes from a 2022 study; the Tuesday is the room's. Approximate: closest wins, no exact bonus.",
    "source": "en.wikipedia.org/wiki/Chicxulub_crater: \"66,043,000 ± 11,000 years ago\"; nature.com/articles/s41586-022-04446-1: \"the timing of the Chicxulub impact in boreal spring\". The answer keeps the user's figure, which lies inside that uncertainty; the false precision is the joke"
  },
  {
    "id": "P21",
    "cat": "past",
    "teaser": "The tea bag",
    "prompt": "Invention of the tea bag. What year?",
    "answer": 1908,
    "approx": false,
    "reveal": "A New York tea merchant sends out samples in little silk bags.",
    "note": "His customers dunk the whole bag in hot water. Two women in Milwaukee had already filed a patent for a tea-leaf holder in 1901. Nobody remembers them.",
    "source": "99percentinvisible.org (silk tea sacks): \"Around 1908, New York-based coffee and tea importer/exporter Thomas Sullivan began sending tea samples in silk bags\"; legal-patent.com: \"Roberta C. Lawson and Mary McLaren from Milwaukee, Wisconsin, filed a patent application on 26 August 1901\""
  },
  {
    "id": "P22",
    "cat": "past",
    "teaser": "A dog gets papers",
    "prompt": "The first dog gets voting rights. What year?",
    "answer": 1867,
    "approx": false,
    "reveal": "Edinburgh's Lord Provost pays the citizen licence of Greyfriars Bobby.",
    "note": "Edinburgh's Lord Provost pays the citizen licence of Greyfriars Bobby, a dog famous for guarding his owner's grave, so that Bobby may stay in the city legally. A dog first held office in 1998: Goofy, mayor of Rabbit Hash, Kentucky.",
    "source": "en.wikipedia.org/wiki/Greyfriars_Bobby: \"In 1867 the lord provost of Edinburgh, Sir William Chambers …\" and \"Gray reportedly died of tuberculosis on 15 February 1858\"; rabbithash.us/dog-mayors: \"Goofy won the first-ever Rabbit Hash mayoral election in 1998\""
  },
  {
    "id": "P23",
    "cat": "past",
    "teaser": "Broccoli is invented",
    "prompt": "Farmers in the northern Mediterranean begin breeding wild cabbage into broccoli. What year?",
    "answer": -550,
    "approx": true,
    "reveal": "Broccoli, kale, cabbage and kohlrabi are all the same plant.",
    "note": "About 550 BCE, approximate: closest wins, no exact bonus. Broccoli, kale, cabbage, kohlrabi and Brussels sprouts are one species, wild cabbage, bred into different shapes.",
    "source": "en.wikipedia.org/wiki/Broccoli: \"Broccoli resulted from the breeding of landrace Brassica crops in the northern Mediterranean starting in about the sixth century BCE.\"; powo.science.kew.org (Brassica oleracea): \"cabbage, kale, kohlrabi, cauliflower, broccoli and Brussels sprouts are all cultivars of…\""
  },
  {
    "id": "P24",
    "cat": "past",
    "teaser": "The guest star",
    "prompt": "Chinese astronomers record a \"guest star\": the first supernova on record. What year?",
    "answer": 185,
    "approx": false,
    "reveal": "They were looking at the past, and they called it a guest.",
    "note": "185 CE. It stayed in the sky for eight months. The light had left the star thousands of years earlier.",
    "source": "en.wikipedia.org/wiki/SN_185: \"This is believed to be the first supernova for which records exist. It remained visible in the night sky for eight months.\" Light travel time: recall (remnant thousands of light-years away)"
  },
  {
    "id": "S1",
    "cat": "scheduled",
    "teaser": "The day computers forget",
    "prompt": "Many computer clocks run out of numbers and jump back to 1901. What year?",
    "answer": 2038,
    "approx": false,
    "reveal": "Some computers will travel back to 1901. Pack light.",
    "note": "On the 19th of January 2038 at 03:14:07 UTC, 32-bit Unix time runs out and jumps back to the 13th of December 1901.",
    "source": "en.wikipedia.org/wiki/2030s: \"At 03:14:07 UTC, computer systems recording time with signed 32-bit Unix time will report the date as being 13 December 1901\""
  },
  {
    "id": "S2",
    "cat": "scheduled",
    "teaser": "The last leap second",
    "prompt": "The world's timekeepers stop adding leap seconds. What year?",
    "answer": 2035,
    "approx": false,
    "reveal": "After that, the clocks and the Earth drift apart.",
    "note": "Agreed in 2022, by 2035 at the latest. After that, the clocks and the Earth's rotation drift apart, and nobody corrects it for a century.",
    "source": "en.wikipedia.org/wiki/Leap_second, citing: \"Network-crashing leap seconds to be abandoned by 2035, for at least a century\"; bipm.org/en/cgpm-2022/resolution-4"
  },
  {
    "id": "S4",
    "cat": "scheduled",
    "teaser": "Darkness over Germany",
    "prompt": "The first total solar eclipse over Germany after 1999. What year?",
    "answer": 2081,
    "approx": false,
    "reveal": "The 3rd of September 2081, a Wednesday. Put it in your calendar.",
    "note": "The 3rd of September 2081, in the morning. Put it in your calendar now; it's a Wednesday.",
    "source": "timeanddate.com/eclipse/in/germany: \"Next Total Solar Eclipse … Sep 3, 2081\"; timeanddate 2081-september-3: \"Start of Eclipse: 8:39 am CEST\"; weekday computed"
  },
  {
    "id": "U2",
    "cat": "unknowable",
    "teaser": "Remembering tonight",
    "prompt": "Tonight is remembered for the last time. What year?",
    "answer": "median",
    "approx": false,
    "reveal": "The room has decided: [median]. If it happens earlier, the universe was wrong.",
    "note": "Nobody can know this one, so the room's median is the official year. If more than half answered Never, the answer is Never, and every Never scores a month.",
    "source": null
  },
  {
    "id": "U4",
    "cat": "unknowable",
    "teaser": "Midnight is cancelled",
    "prompt": "Humans stop celebrating New Year at midnight. What year?",
    "answer": "median",
    "approx": false,
    "reveal": "The room has decided: [median]. If it happens earlier, the universe was wrong.",
    "note": "Nobody can know this one, so the room's median is the official year. If more than half answered Never, the answer is Never, and every Never scores a month.",
    "source": null
  },
  {
    "id": "U6",
    "cat": "unknowable",
    "teaser": "The good old days",
    "prompt": "A history book first calls 2026 \"the good old days\". What year?",
    "answer": "median",
    "approx": false,
    "reveal": "The room has decided: [median]. If it happens earlier, the universe was wrong.",
    "note": "Nobody can know this one, so the room's median is the official year. If more than half answered Never, the answer is Never, and every Never scores a month.",
    "source": null
  }
];

export const consensus = [
  {
    "id": "C2",
    "teaser": "The length of 2026",
    "opener": true,
    "question": "How long was 2026?",
    "options": [
      "shorter than 2025",
      "exactly as long",
      "longer",
      "it isn't over",
      "it never really started"
    ],
    "reveal": "For the record, both had 365 days. The record has been outvoted.",
    "note": "Both 2025 and 2026 are common years: 365 days each."
  },
  {
    "id": "C3",
    "teaser": "Where the future is",
    "question": "Where is the future?",
    "options": [
      "in front of me",
      "behind me",
      "above me",
      "to my right",
      "nowhere"
    ],
    "reveal": "Aymara speakers put the past in front, the future behind.",
    "note": "Aymara speakers in the Andes put the past in front of them, where they can see it, and the future behind."
  },
  {
    "id": "C4",
    "teaser": "The shape of a year",
    "question": "What shape is a year?",
    "options": [
      "a line",
      "a circle",
      "a spiral",
      "an oval racetrack",
      "a staircase",
      "a blob"
    ],
    "reveal": null,
    "note": null
  },
  {
    "id": "C5",
    "teaser": "Midnight's owner",
    "question": "Does midnight belong to the old year or the new one?",
    "options": [
      "the old",
      "the new",
      "both",
      "neither",
      "whoever is kissing"
    ],
    "reveal": null,
    "note": null
  },
  {
    "id": "C6",
    "teaser": "Where the past is",
    "question": "Where is the past right now?",
    "options": [
      "in our heads",
      "still there, somewhere else",
      "in the cloud",
      "nowhere",
      "in my mother's photo albums"
    ],
    "reveal": null,
    "note": null
  },
  {
    "id": "C13",
    "teaser": "Your old self",
    "question": "Your 80-year-old self is watching this. What are they doing?",
    "options": [
      "proud",
      "laughing",
      "asleep",
      "also playing",
      "taking notes"
    ],
    "reveal": null,
    "note": null
  },
  {
    "id": "C15",
    "teaser": "The rainbow",
    "question": "How many colours are in a rainbow?",
    "options": [
      "3 (we have three cones)",
      "6 (according to Goethe)",
      "7 (according to Newton)",
      "12 (some guy)"
    ],
    "reveal": "Newton picked seven. Tonight the room picked [answer].",
    "note": "Newton picked seven to match the seven notes of a musical scale. Goethe counted three or six colours."
  },
  {
    "id": "C16",
    "teaser": "The longest day",
    "question": "Which day of the week is longest?",
    "options": [
      "Monday",
      "Friday",
      "Wednesday",
      "Saturday",
      "Sunday"
    ],
    "reveal": "All seven have 24 hours. [answer] has more.",
    "note": null
  },
  {
    "id": "C17",
    "teaser": "The colour of rain",
    "question": "Close your eyes and picture rain. What is the dominant colour you see?",
    "options": [],
    "freeOnly": true,
    "reveal": "Rain is [answer] now.",
    "note": null
  }
];

export const oracle = {
  persona: "You are the Oracle of What a Year, consulted at a New Year's Eve party on 31 December 2026, a few hours before midnight. You perceive all of time at once: past, present and future are equally visible to you, and you find the humans' one-way experience of time touching and a little funny. A guest has asked you one question. Answer in at most 100 words, in English, in this form: an invented card name (\"The …\", never a real tarot card), an em dash, then the answer. Speak like an oracle at a party: confident, dry and warm, absurd when that helps, never cruel or preachy, and specific enough to be funny. Use plain words and short sentences: no lists of three, no \"the universe\", no \"journey\", no further dashes. You may refer to the party, midnight, ancestors and descendants, or time not being linear. If the question touches illness, death or grief, answer gently and give no advice.",
  cards: [
  {
    "n": 1,
    "name": "The Clock Without Hands",
    "answer": "It's already happening. You're just the last to know."
  },
  {
    "n": 2,
    "name": "The Thirtieth of February",
    "answer": "Yes, on a day that doesn't exist yet. Keep it free.",
    "echoes": "year"
  },
  {
    "n": 3,
    "name": "The Ten Lost Days",
    "answer": "The answer was in the days that got skipped. You'll have to live it instead.",
    "echoes": "year"
  },
  {
    "n": 4,
    "name": "The Ancestor",
    "answer": "Someone before you asked the same question. They turned out fine. Mostly."
  },
  {
    "n": 5,
    "name": "The Descendant",
    "answer": "Someone after you will laugh about this, kindly."
  },
  {
    "n": 6,
    "name": "The Loop",
    "answer": "You asked this last year too. Different words, same question."
  },
  {
    "n": 7,
    "name": "The Man Who Stood Still",
    "answer": "Stop chasing it for a week. See who shows up."
  },
  {
    "n": 8,
    "name": "The Comet That Returns",
    "answer": "Yes. But not on your schedule."
  },
  {
    "n": 9,
    "name": "The Leap Second",
    "answer": "One extra second will decide it. Don't waste it.",
    "echoes": "year"
  },
  {
    "n": 10,
    "name": "The Unopened Year",
    "answer": "Don't open it yet. It's better as a surprise."
  },
  {
    "n": 11,
    "name": "The Mirror Behind You",
    "answer": "The answer is behind you. Turn around before you decide."
  },
  {
    "n": 12,
    "name": "The Red Thread",
    "answer": "Follow the thing you keep coming back to."
  },
  {
    "n": 13,
    "name": "The Ghost Who Stayed",
    "answer": "The ghost of 2026 says: stop asking me, I'm on holiday.",
    "echoes": "ghosts"
  },
  {
    "n": 14,
    "name": "The Threshold",
    "answer": "You are standing in the doorway. Either room is fine. Stop blocking the door."
  },
  {
    "n": 15,
    "name": "The Feast",
    "answer": "Eat first. Then ask again."
  },
  {
    "n": 16,
    "name": "The Fog",
    "answer": "Unclear. That is the most honest answer you'll get this year."
  },
  {
    "n": 17,
    "name": "The Seed",
    "answer": "It's already planted. Stop digging it up to check."
  },
  {
    "n": 18,
    "name": "The Echo",
    "answer": "You already know. You wanted to hear someone else say it."
  },
  {
    "n": 19,
    "name": "The Small Hours",
    "answer": "Ask again at 3 a.m. You'll get a worse answer, but a more interesting one."
  },
  {
    "n": 20,
    "name": "The Spiral",
    "answer": "Yes, then no, then yes again, slightly higher up."
  },
  {
    "n": 21,
    "name": "The Uninvited Guest",
    "answer": "The answer arrives without warning, probably in March."
  },
  {
    "n": 22,
    "name": "The Sleeper",
    "answer": "Sleep on it. Several times. In 2027."
  },
  {
    "n": 23,
    "name": "The Gift Returned",
    "answer": "Give it away. It comes back, slightly better."
  },
  {
    "n": 24,
    "name": "The Eclipse",
    "answer": "Briefly, everything goes dark. Then it's just a Tuesday."
  },
  {
    "n": 25,
    "name": "The Wandering Pole Star",
    "answer": "Your fixed point is moving too, slowly. That's allowed."
  },
  {
    "n": 26,
    "name": "The Calendar",
    "answer": "This is a convention. You are allowed to agree differently."
  },
  {
    "n": 27,
    "name": "The Majority",
    "answer": "Ask the room. Whatever they say is now true.",
    "echoes": "consensus"
  },
  {
    "n": 28,
    "name": "The Prophecy",
    "answer": "Yes, because you've just started believing it.",
    "echoes": "prophecy"
  },
  {
    "n": 29,
    "name": "The Wrong Question",
    "answer": "That's not your real question. Your real question is the next one you think of."
  },
  {
    "n": 30,
    "name": "The Firework",
    "answer": "Loud and beautiful. Then someone has to sweep up."
  },
  {
    "n": 31,
    "name": "The Unwritten",
    "answer": "Nobody has written this one yet. Bring a pen."
  },
  {
    "n": 32,
    "name": "The Return",
    "answer": "You'll end up right where you started. It's a nice place."
  },
  {
    "n": 33,
    "name": "The Twin",
    "answer": "Someone in this room is asking the same thing. Find them before midnight."
  },
  {
    "n": 34,
    "name": "The Hourglass",
    "answer": "Turn it over. The question reads better upside down."
  },
  {
    "n": 35,
    "name": "The Great-Grandmother's Shrug",
    "answer": "Your great-grandmother says: so what?"
  },
  {
    "n": 36,
    "name": "The Bell",
    "answer": "Midnight will answer this. Listen at 00:00.",
    "echoes": "midnight"
  },
  {
    "n": 37,
    "name": "The Detour",
    "answer": "Yes, by a road you would never have picked."
  },
  {
    "n": 38,
    "name": "The Old Map",
    "answer": "The route you planned is from 2019. Update it."
  },
  {
    "n": 39,
    "name": "The Animal",
    "answer": "Ask your body, not your head. Your body has voted already."
  },
  {
    "n": 40,
    "name": "The Second Chance",
    "answer": "It didn't work in 2026 because it was meant for 2027."
  },
  {
    "n": 41,
    "name": "The Cosmic Joke",
    "answer": "Heard it. Still laughing. That's a good sign."
  },
  {
    "n": 42,
    "name": "The Patience",
    "answer": "Halley's Comet waits 76 years without complaining. You can wait until spring."
  },
  {
    "n": 43,
    "name": "The Smallest Step",
    "answer": "Do the smallest possible version of it tomorrow."
  },
  {
    "n": 44,
    "name": "The Witness",
    "answer": "Tell someone here tonight. Out loud, so it counts."
  },
  {
    "n": 45,
    "name": "The Inheritance",
    "answer": "You got this from your parents. You don't have to pass it on."
  },
  {
    "n": 46,
    "name": "The Clean Slate",
    "answer": "No. And that's the good news."
  },
  {
    "n": 47,
    "name": "The Overflow",
    "answer": "Too many numbers. In 2038 the computers will be confused too. Relax.",
    "echoes": "year"
  },
  {
    "n": 48,
    "name": "The Simultaneous",
    "answer": "It has happened, is happening and will happen. Pick the version you like."
  },
  {
    "n": 49,
    "name": "The Red Underwear",
    "answer": "Only if you're wearing the right colour.",
    "echoes": "red-returned"
  },
  {
    "n": 50,
    "name": "The Long Year",
    "answer": "It will take 445 days. Caesar needed that long, too.",
    "echoes": "year"
  }
],
};

export default { year, consensus, oracle };
