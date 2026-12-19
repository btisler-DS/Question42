export type OriginalQuestion = {
  questionId: string; originalQuestion: string; proposedSolution: string; displayName: string;
  category: string | null; submittedAt: string;
};
export type RecordedResponse = {
  responseId: string; sourceQuestionId: string; responseText: string; displayName: string; submittedAt: string;
};
export type RawObservations = { questions: OriginalQuestion[]; responses: RecordedResponse[] };
export type Cohort = { category: string; from: string; through: string; search: string; solution: 'any' | 'present' | 'absent' };
export const EMPTY_COHORT: Cohort = { category: '', from: '', through: '', search: '', solution: 'any' };
export const SYNTHETIC_RELEASES = ['reference-100-v1', 'reference-1000-v1', 'reference-10000-v1'] as const;
export type ReleaseId = typeof SYNTHETIC_RELEASES[number];
export type ActualReleaseId = `actual-v1-${string}`;
export type DatasetId = ReleaseId | ActualReleaseId;
export function isActualRelease(value: string): value is ActualReleaseId {
  return /^actual-v1-(0|[1-9]\d{0,17})$/.test(value);
}
export const UNRECORDED = 'Unrecorded';
export const SCHEMA = 'question42-observations@1';

export const QUESTION_FIELDS = ['questionId', 'originalQuestion', 'proposedSolution', 'displayName', 'category', 'submittedAt'] as const;
export const RESPONSE_FIELDS = ['responseId', 'sourceQuestionId', 'responseText', 'displayName', 'submittedAt'] as const;

export function cohortParams(form: Cohort) {
  const params = new URLSearchParams();
  for (const key of Object.keys(EMPTY_COHORT) as Array<keyof Cohort>) {
    if (form[key] !== EMPTY_COHORT[key]) params.set(key, form[key]);
  }
  return params;
}

export function parseCohort(params: URLSearchParams): Cohort {
  const category = params.get('category') ?? '', from = params.get('from') ?? '', through = params.get('through') ?? '';
  const search = params.get('search') ?? '', solution = params.get('solution') ?? 'any';
  const isDay = (day: string) => {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return false;
    const date = new Date(day + 'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
  };
  if ((from && !isDay(from)) || (through && !isDay(through)) || (from && through && from > through)
    || category.length > 40 || search.length > 200 || (solution !== 'any' && solution !== 'present' && solution !== 'absent')) {
    throw new RangeError('Check category, search, solution selection and UTC date range.');
  }
  return { category, from, through, search, solution };
}

export function selectObservations(raw: RawObservations, filter: Cohort): RawObservations {
  const query = filter.search.trim().toLowerCase();
  const questions = raw.questions.filter(question => {
    const day = question.submittedAt.slice(0, 10);
    const hasSolution = Boolean(question.proposedSolution.trim());
    return (!filter.category || (question.category ?? UNRECORDED) === filter.category)
      && (!filter.from || day >= filter.from) && (!filter.through || day <= filter.through)
      && (filter.solution === 'any' || hasSolution === (filter.solution === 'present'))
      && (!query || question.originalQuestion.toLowerCase().includes(query) || question.proposedSolution.toLowerCase().includes(query));
  });
  const ids = new Set(questions.map(row => row.questionId));
  return { questions, responses: raw.responses.filter(row => ids.has(row.sourceQuestionId)) };
}

function increment(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

export function summarize(raw: RawObservations) {
  const category = new Map<string, number>(), questionDays = new Map<string, number>(), responseDays = new Map<string, number>();
  let solutions = 0;
  for (const row of raw.questions) {
    if (row.proposedSolution.trim()) solutions++;
    increment(category, row.category ?? UNRECORDED);
    increment(questionDays, row.submittedAt.slice(0, 10));
  }
  const answered = new Set<string>();
  for (const row of raw.responses) {
    answered.add(row.sourceQuestionId);
    increment(responseDays, row.submittedAt.slice(0, 10));
  }
  const days = [...new Set([...questionDays.keys(), ...responseDays.keys()])].sort().map(day => ({
    day, questions: questionDays.get(day) ?? 0, responses: responseDays.get(day) ?? 0,
  }));
  return { questions: raw.questions.length, solutions, responses: raw.responses.length, withResponses: answered.size,
    categories: [...category].sort(([a], [b]) => a.localeCompare(b, 'en')), days };
}

export function followUp(raw: RawObservations, cutoff: string, days: number) {
  const span = days * 86_400_000;
  const end = Date.parse(cutoff);
  const first = new Map<string, number>();
  const count = new Map<string, number>();
  const eligible = new Map<string, number>();
  const totals = {
    withSolution: { eligible: 0, withResponse: 0, responses: 0, firstResponseHours: 0 },
    withoutSolution: { eligible: 0, withResponse: 0, responses: 0, firstResponseHours: 0 },
  };
  for (const question of raw.questions) {
    const submitted = Date.parse(question.submittedAt);
    if (submitted + span <= end) eligible.set(question.questionId, submitted);
  }
  for (const response of raw.responses) {
    const submitted = eligible.get(response.sourceQuestionId);
    if (submitted === undefined) continue;
    const lag = Date.parse(response.submittedAt) - submitted;
    if (lag < 0 || lag > span) continue;
    first.set(response.sourceQuestionId, Math.min(first.get(response.sourceQuestionId) ?? lag, lag));
    increment(count, response.sourceQuestionId);
  }
  for (const question of raw.questions) {
    if (!eligible.has(question.questionId)) continue;
    const cohort = question.proposedSolution.trim() ? totals.withSolution : totals.withoutSolution;
    cohort.eligible++;
    const lag = first.get(question.questionId);
    if (lag !== undefined) {
      cohort.withResponse++;
      cohort.responses += count.get(question.questionId)!;
      cohort.firstResponseHours += lag / 3_600_000;
    }
  }
  return totals;
}
