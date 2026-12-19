import type { RawObservations } from './observations.ts';

const topics = [
  ['Life', 'How can our neighbors help each other during a heat wave?', 'I would ask who has a cool room available and agree on a check-in time.', [
    'Our building stays cool downstairs until late afternoon.', 'Could we make a paper list for people who do not use the group chat?', 'Try asking the library if its meeting room can stay open longer.',
  ]],
  ['Computing', 'What should I do with old photos before replacing my laptop?', 'I plan to make two copies and open several files from each copy.', [
    'Check whether the dates survive the transfer.', 'Would an external drive stay readable if you change operating systems?', 'I would export a small album first and check the captions.',
  ]],
  ['Family', 'How do we decide who will visit my grandmother this week?', '', [
    'My siblings trade Sunday visits when work schedules change.', 'What time of day does she prefer visitors?', 'You could ask her to choose two times that feel comfortable.',
  ]],
  ['Personally', 'When is it reasonable to stop working on a project I chose?', '', [
    'I stopped when I no longer wanted the outcome.', 'Is the project the problem, or is your current deadline the problem?', 'Set it aside for a week and decide after some rest.',
  ]],
  ['Art', 'Where could we show drawings by people who have never exhibited?', 'I would ask the community center about using its hallway.', [
    'The independent bookstore has a notice board at the entrance.', 'How will artists get their work back?', 'Consider putting up copies so artists can keep the originals.',
  ]],
  ['Government', 'Who should describe a bus route change to riders who rely on it?', '', [
    'Drivers often hear about practical problems first.', 'Can riders see a draft of the notice?', 'Have the transit office post the notice at affected stops before changing the schedule.',
  ]],
  ['Philosophy', 'Why does a promise feel different after the situation has changed?', 'I would ask what each person understood the promise to depend on.', [
    'The specific words mattered less than why we agreed.', 'Would you make the same promise with the information you have today?', 'Try separating what changed from what you still owe each other.',
  ]],
  [null, 'What can I ask a colleague when I do not understand their concern?', '', [
    'Silence gave my teammate time to explain.', 'Can you ask what they were expecting to happen?', 'Try repeating what you heard and asking them to correct it.',
  ]],
  ['Business', 'How can a small shop handle returns during its busiest week?', 'I would set aside a time each afternoon for exceptions.', [
    'Clear receipts made returns easier in our shop.', 'Are most returns caused by the same issue?', 'Offer a separate queue for exchanges on Saturday.',
  ]],
  [null, 'Who could tell me whether the water stain in my kitchen is new?', '', [
    'The person upstairs may have noticed a leak.', 'Does it look different after it rains?', 'Photograph the edge and mark the date before calling maintenance.',
  ]],
  ['Relationships', 'How should I raise a concern with a friend who keeps cancelling plans?', '', [
    'They may have less time than they want to admit.', 'What would count as a good outcome for you?', 'Start by offering one shorter and more flexible plan.',
  ]],
  ['Integrity', 'When should I correct a figure that has already been shared?', 'I would send the corrected value and identify the affected table.', [
    'The old figure may already appear in somebody else’s report.', 'Can you estimate how many decisions used the first figure?', 'Keep a short correction notice with the original report.',
  ]],
] as const;

const firstDay = Date.UTC(2024, 0, 1);
const hour = 3_600_000;
export const REFERENCE_CUTOFF = '2024-03-01T00:00:00.000Z';

export function makeReferenceFixture(size: number): RawObservations {
  if (!Number.isInteger(size) || size < 1 || size > 10_000) throw new RangeError('Unsupported synthetic fixture size.');
  const raw: RawObservations = { questions: [], responses: [] };
  for (let index = 0; index < size; index++) {
    const [category, question, solution, replies] = topics[index % topics.length];
    const questionId = `Q${String(index + 1).padStart(5, '0')}`;
    const submitted = firstDay + (index * 11 + index % 7) * hour;
    const proposedSolution = index % 7 === 0 ? '' : solution;
    raw.questions.push({ questionId, originalQuestion: question, proposedSolution, displayName: index % 4 === 0 ? 'Anonymous' : `Example contributor ${index % 17 + 1}`,
      category: index % 13 === 0 ? null : category, submittedAt: new Date(submitted).toISOString() });
    const responses = (index * 3 + Math.floor(index / 7)) % 8;
    for (let position = 0; position < responses; position++) {
      raw.responses.push({ responseId: `${questionId}-R${position + 1}`, sourceQuestionId: questionId,
        responseText: replies[(position + index) % replies.length], displayName: position % 4 ? `Example respondent ${position + 1}` : 'Anonymous',
        submittedAt: new Date(submitted + (5 + (index % 5) + position * (11 + index % 4)) * hour).toISOString() });
    }
  }
  return raw;
}
