import { makeSyntheticDataset, snapshotHash } from './dataset.ts';
import { EMPTY_FILTERS, history, measurements, scopeGraph } from './graph.ts';
import { DEFAULT_VIEW, makeInvestigation, scopedExports, type InvestigationState } from './investigations.ts';
import { runMethod } from './methods.ts';

export const RESEARCH_QUESTION = 'Do questions concerning different subjects eventually converge around common human concerns?';
export const GUIDE_URL = '/research-explorer?guide=convergence';
export const METHODOLOGY_URL = '/research-explorer/methodology';
export const GROUP = 'S00002';
export const COMPARE = 'S00004';
export const OTHER_SUBJECT = 'S00014';
export const EARLIER_DAY = '2024-01-01';
export const LATER_DAY = '2024-01-02';

type Stage = {
  title: string; inquiry: string; procedure: string; observation: string; next: string; action: string;
};

export const STAGES = {
  observe: {
    title: 'Observe the field',
    inquiry: 'Where do recorded questions form groups, and which ones stand alone?',
    procedure: 'Open the complete Network at Latest. Look for a cluster of arrows and for dots without arrows. Use Table to find the same observations by ID.',
    observation: 'The 100-question fixture has 64 recorded arrows and 18 isolated questions. The full field gives us a baseline for deciding what to investigate.',
    next: 'Does a connected group contain several categories, and do those categories represent different subjects?',
    action: 'Show the complete field',
  },
  investigate: {
    title: 'Isolate a group',
    inquiry: 'How far does the recorded network reach from S00002?',
    procedure: 'Inspect S00002. Try Direct network, Extended network, then Connected group. Compare the three scope counts while keeping the date at Latest.',
    observation: 'The direct view has 4 questions and 3 arrows. The extended view has 7 and 6. The entire group has 8 and 7, with eight different recorded categories.',
    next: 'What do the eight questions actually talk about, and what does the direction of a link tell us?',
    action: 'Inspect S00002',
  },
  question: {
    title: 'Read the questions behind the arrows',
    inquiry: 'Do two questions with different category labels concern different subjects?',
    procedure: 'Compare S00002 and S00004. Read the original questions and answers, then inspect the direct connection and its direction.',
    observation: 'S00002 is labeled Business and asks about garden soil. S00004 is labeled Family and asks about garden compost. S00004 points to S00002. Their wording gives a reason to investigate a shared gardening concern, while the arrow records the link itself.',
    next: 'When did other questions, responses, and links become visible in this group?',
    action: 'Compare the two records',
  },
  measure: {
    title: 'Follow the group through time',
    inquiry: 'How did the group around S00002 change between two recorded dates?',
    procedure: 'In Timeline, view through January 2, 2024 and compare with January 1, 2024 (UTC). Then select Latest and read Selection measurements, including the interrogative distribution.',
    observation: 'January 1 has 2 questions, 0 responses, and 1 arrow. January 2 has 7, 3, and 6. Latest has 8, 8, and 7. Latest includes two recorded What labels and one unrecorded interrogative.',
    next: 'Will the words in the original questions recover the same connections as the recorded arrows?',
    action: 'Compare January 1 and 2',
  },
  test: {
    title: 'Compare recorded and derived links',
    inquiry: 'Which pairs share wording, and which have a recorded relationship?',
    procedure: 'Use the Latest garden group. In Laboratory, run Question-text token similarity at 0.25, then at 0.45. Open Inspect qualifying pairs to see scores and any direct arrows. Use View layers in field and toggle the legend checkboxes. For a cross-subject comparison, run the same method on the garden/transit pair.',
    observation: 'In the garden group, 11 of 28 pairs qualify at 0.25 and 4 qualify at 0.45. The 7 recorded arrows stay fixed. Two questions, S00002 and S00008, have identical wording and no direct arrow between them. The garden/transit pair also qualifies at 0.45 with a score of 0.50 and no recorded arrow between the two.',
    next: 'What evidence beyond shared wording and a generated category label would support a claim about common human concerns?',
    action: 'Open the similarity method',
  },
  reproduce: {
    title: 'Give another researcher a way to check',
    inquiry: 'Can another browser reconstruct the observations and rerun the calculation?',
    procedure: 'Return to the Latest garden group and rerun the methods you want to retain. Under Save & export, record the scope, thresholds tested, observations, and your interpretation. Save, download a reproducible package, and open it in another browser profile.',
    observation: 'Reopening verifies the saved selection and measurements and reports how many saved method results matched. The Explorer retains the latest run of each method for that cohort. Put earlier threshold results in your notes or save a separate package for each run.',
    next: 'What would you change about the design of a follow-up investigation, and how would you tell whether the result held?',
    action: 'Open Save & export',
  },
} satisfies Record<string, Stage>;

export type StageId = keyof typeof STAGES;
export const STAGE_ORDER = Object.keys(STAGES) as StageId[];

const REFERENCE_NOTES = 'Synthetic example, Latest, S00002 connected group. January 1 UTC: 2 questions, 0 responses, 1 recorded link. January 2: 7, 3, 6. Latest: 8, 8, 7. Token similarity qualified 11 of 28 pairs at 0.25 (reference result below) and 4 at 0.45 (sensitivity check). The eight category labels occur within one generated topic. The fixture also produces a garden/transit pair S00002 and S00014 scoring 0.50 with no recorded link. Shared wording and generated categories leave the human convergence question open.';

export async function createReferencePackage() {
  const dataset = makeSyntheticDataset(100);
  const hash = await snapshotHash(dataset);
  const state: InvestigationState = {
    choice: 'synthetic-100', filters: EMPTY_FILTERS, day: '', compareDay: '',
    scope: { kind: 'component', id: GROUP }, selected: [GROUP, COMPARE], view: DEFAULT_VIEW,
    method: 'similarity', parameters: { threshold: 0.25 },
  };
  const graph = scopeGraph(history(dataset, '').graph, state.scope, state.selected);
  const stats = measurements(graph);
  const methods = [runMethod('communities', dataset, graph, { rounds: 20 }, hash), runMethod('similarity', dataset, graph, state.parameters, hash)];
  const snapshot = { dataset, hash };
  const record = await makeInvestigation(snapshot, graph, state, stats, RESEARCH_QUESTION, REFERENCE_NOTES, methods);
  return scopedExports(snapshot, graph, stats, record).package;
}
