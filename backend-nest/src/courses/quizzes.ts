export type Question = {
  prompt: string;
  choices: string[];
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  pages: number[];
};
export type QuizState = {
  count: number;
  seconds: number;
  feedback: 'each' | 'end';
  started: boolean;
  deadline: number | null;
  index: number;
  answers: (string | null)[];
  finish: 'completed' | 'expired' | null;
};
export const initialQuizState = (count: number): QuizState => ({
  count,
  seconds: 0,
  feedback: 'each',
  started: false,
  deadline: null,
  index: 0,
  answers: [],
  finish: null,
});
const normalize = (value: string) =>
  value.trim().normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ');
export const correct = (question: Question, answer: string | null) =>
  answer !== null &&
  [
    question.answer,
    ...(question.choices.length ? [] : question.acceptedAnswers),
  ].some((value) => normalize(value) === normalize(answer));

export function parseQuestions(value: unknown, pageCount: number): Question[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20)
    throw new Error('Supply 1–20 questions.');
  return value.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid question.');
    const q = item as Record<string, unknown>;
    for (const key of ['prompt', 'answer', 'explanation'])
      if (typeof q[key] !== 'string' || !q[key].trim() || q[key].length > 4000)
        throw new Error(`Invalid ${key}.`);
    if ((q.answer as string).length > 500)
      throw new Error('Use an answer of at most 500 characters.');
    if (
      !Array.isArray(q.choices) ||
      ![0, 4].includes(q.choices.length) ||
      q.choices.some(
        (c: unknown) =>
          typeof c !== 'string' ||
          !c.trim() ||
          c !== c.trim() ||
          c.length > 500,
      ) ||
      new Set(q.choices).size !== q.choices.length
    )
      throw new Error(
        'Use four distinct choices or no choices for a short answer.',
      );
    if (q.choices.length && !q.choices.includes(q.answer))
      throw new Error('Answer must match a choice exactly.');
    if (
      !Array.isArray(q.acceptedAnswers) ||
      q.acceptedAnswers.length > 20 ||
      q.acceptedAnswers.some(
        (a: unknown) => typeof a !== 'string' || !a.trim() || a.length > 500,
      )
    )
      throw new Error('Invalid accepted answers.');
    if (
      !Array.isArray(q.pages) ||
      q.pages.length > 4 ||
      q.pages.some(
        (p: unknown) =>
          typeof p !== 'number' ||
          !Number.isInteger(p) ||
          p < 1 ||
          p > pageCount,
      )
    )
      throw new Error('Invalid source pages.');
    const displayFields = [
      q.prompt,
      q.answer,
      q.explanation,
      ...(q.choices as string[]),
    ] as string[];
    if (
      displayFields.some((text) =>
        [...text.matchAll(/\\{2,}(?=[a-zA-Z]{2,}\b)/g)].some(
          ([slashes]) => slashes.length % 2 === 0,
        ),
      )
    )
      throw new Error(
        'LaTeX commands are over-escaped. Use one backslash per command in the decoded string; JSON-escape it only once. Reserve double backslashes for equation row breaks.',
      );
    return q as Question;
  });
}

export function transition(
  current: QuizState,
  questions: Question[],
  action: Record<string, unknown>,
  now: number,
): QuizState {
  const state = { ...current, answers: [...current.answers] };
  if (
    state.started &&
    !state.finish &&
    state.deadline !== null &&
    now >= state.deadline
  )
    return { ...state, finish: 'expired' };
  if (action.type === 'start') {
    if (state.started) throw new Error('Quiz has already started.');
    const { count, seconds, feedback } = action;
    if (
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > questions.length ||
      typeof seconds !== 'number' ||
      ![0, 30, 120, 300].includes(seconds) ||
      !['each', 'end'].includes(String(feedback))
    )
      throw new Error('Invalid quiz settings.');
    return {
      ...state,
      count,
      seconds,
      feedback: feedback as 'each' | 'end',
      started: true,
      deadline: seconds ? now + seconds * 1000 : null,
      answers: Array<string | null>(count).fill(null),
    };
  }
  if (!state.started || state.finish) throw new Error('Quiz is not active.');
  if (action.type === 'sync') return state;
  if (action.index !== state.index)
    throw new Error('Question changed. Refresh to continue.');
  if (!['answer', 'advance'].includes(String(action.type)))
    throw new Error('Invalid action.');
  if (action.answer !== undefined) {
    if (
      state.answers[state.index] !== null ||
      typeof action.answer !== 'string' ||
      !action.answer.trim() ||
      action.answer.length > 500
    )
      throw new Error('Invalid answer.');
    const question = questions[state.index];
    if (question.choices.length && !question.choices.includes(action.answer))
      throw new Error('Select a valid choice.');
    state.answers[state.index] = action.answer.trim();
  } else if (action.type === 'answer') throw new Error('Enter an answer.');
  if (action.type === 'advance') {
    if (state.index + 1 === state.count) state.finish = 'completed';
    else state.index++;
  }
  return state;
}

export function quizSnapshot(
  id: string,
  title: string,
  questions: Question[],
  original: QuizState,
  revision: number,
  now = Date.now(),
) {
  const state =
    original.started &&
    !original.finish &&
    original.deadline !== null &&
    now >= original.deadline
      ? { ...original, finish: 'expired' as const }
      : original;
  const visible = state.started ? questions.slice(0, state.count) : [];
  return {
    id,
    title,
    revision,
    serverTime: now,
    availableQuestions: questions.length,
    ...state,
    questions: visible.map((q, index) => ({
      prompt: q.prompt,
      choices: q.choices,
      submitted: state.answers[index],
      feedback:
        state.finish ||
        (state.feedback === 'each' && state.answers[index] !== null)
          ? {
              correct: correct(q, state.answers[index]),
              answer: q.answer,
              explanation: q.explanation,
              pages: q.pages,
            }
          : null,
    })),
    score: state.finish
      ? {
          correct: visible.filter((q, i) => correct(q, state.answers[i]))
            .length,
          missed: visible.filter(
            (q, i) =>
              state.answers[i] !== null && !correct(q, state.answers[i]),
          ).length,
          unanswered: state.answers.filter((a) => a === null).length,
        }
      : null,
  };
}
