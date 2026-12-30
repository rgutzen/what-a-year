// STORY §1.2: the five sections and the host's transition lines at the section boundaries.
// After a drop the Present → Future line may change: see ghost.js `afterDrop` (STORY §4.5.4).
export const sections = [
  { id: 'end', name: 'The End', segments: ['end', 'prophecy'], does: 'Shows the result before anything happens, then lets the room decide the winner in advance.' },
  { id: 'past', name: 'The Past', segments: ['red-asked', 'year', 'minute', 'thennow', 'ghosts'], does: 'Reads 2026 and history: calendar oddities, who you were, the year\'s ghost.' },
  { id: 'present', name: 'The Present', segments: ['red-returned', 'consensus'], does: 'A question from the start lands in the middle; then the room votes reality into being.' },
  { id: 'future', name: 'The Future', segments: ['descendants', 'oracle', 'sealed', 'minute-again', 'midnight'], does: 'Descendants judge us, the year answers questions, predictions are sealed, a message waits for midnight.' },
  { id: 'beginning', name: 'The Beginning', segments: ['beginning'], does: 'The real scoreboard, which turns back into the opening slide.' },
];

export const transitions = [
  { from: 'end', to: 'past', line: 'That was the end. Now let\'s go back and see how we got there.' },
  { from: 'past', to: 'present', line: 'We\'ve been in the past long enough. Something from the beginning has caught up with us.' },
  { from: 'present', to: 'future', line: 'The present is settled: it\'s whatever you just voted. Now let\'s meet the people who will judge it.' },
  { from: 'future', to: 'beginning', line: 'We have seen the end, the past, the present and the future. Only one thing is missing: the beginning.' },
];

export default { sections, transitions };
