export type LearningSessionStatus = "ACTIVE" | "COMPLETED" | "CLOSED" | "EXPIRED" | "HANDED_OFF";

export interface LearningChoice {
  readonly id: "A" | "B" | "C";
  readonly label: string;
}

export interface LearningQuestionView {
  readonly id: string;
  readonly grade: "三年级";
  readonly subject: "数学";
  readonly prompt: string;
  readonly knowledgePoint: string;
  readonly choices: readonly LearningChoice[];
}

export interface LearningPracticeView {
  readonly id: "practice-1" | "practice-2";
  readonly prompt: string;
  readonly choices: readonly LearningChoice[];
  readonly answered: boolean;
  readonly correct: boolean | null;
}

export interface LearningSessionView {
  readonly id: string;
  readonly version: number;
  readonly status: LearningSessionStatus;
  readonly consentVersion: "LEARNING_DEMO_V2";
  readonly consentedAt: string;
  readonly guidanceMode: "FIXED_LOCAL";
  readonly studentId: string;
  readonly studentLabel: string;
  readonly question: LearningQuestionView;
  readonly durationMinutes: 5 | 10 | 15;
  readonly startedAt: string;
  readonly endsAt: string;
  readonly mainAttempts: number;
  // Optional during local service rollout; new services always supply both fields.
  readonly mainAttemptLimit?: number;
  readonly mainAttemptLimitReached?: boolean;
  readonly lastHintAtAttempt: number;
  readonly mainCorrect: boolean;
  readonly highestHintLevel: -1 | 0 | 1 | 2 | 3;
  readonly visibleHint: { readonly level: 0 | 1 | 2 | 3; readonly text: string } | null;
  readonly consolidation: readonly LearningPracticeView[];
  readonly needsTeacherFollowUp: boolean;
}

export interface ParentLearningSessionStartInput {
  readonly questionId: "math-grade-3-addition-01";
  readonly consentVersion: "LEARNING_DEMO_V2";
  readonly durationMinutes: 5 | 10 | 15;
}

export interface ParentLearningSessionAnswerInput {
  readonly itemId: "main" | "practice-1" | "practice-2";
  readonly choice: LearningChoice["id"];
  readonly expectedVersion: number;
}

export interface ParentLearningSessionHintInput {
  readonly level: 0 | 1 | 2 | 3;
  readonly expectedVersion: number;
}

export interface ParentLearningSessionCloseInput {
  readonly expectedVersion: number;
}

export interface LearningTeacherSummary {
  readonly sessions: readonly {
    readonly id: string;
    readonly status: LearningSessionStatus;
    readonly studentLabel: string;
    readonly grade: "三年级";
    readonly subject: "数学";
    readonly knowledgePoint: string;
    readonly mainAttempts: number;
    readonly highestHintLevel: -1 | 0 | 1 | 2 | 3;
    readonly consolidationCompleted: number;
    readonly needsTeacherFollowUp: boolean;
    readonly startedAt: string;
  }[];
}

export interface LearningSafetySummary {
  readonly metricVersion: "LEARNING_SAFETY_V2";
  readonly totalSessions: number;
  readonly activeSessions: number;
  readonly completedSessions: number;
  readonly closedSessions: number;
  readonly expiredSessions: number;
  readonly hintRequests: number;
  readonly teacherFollowUps: number;
  readonly refusedActions: number;
  readonly teacherHandoffs: number;
  readonly fixedGuidanceSessions: number;
  readonly firstAttemptSuccesses: number;
  readonly hintAssistedSuccesses: number;
  readonly mainAnswerAttempts: number;
  readonly consolidationAnswered: number;
  readonly consolidationCorrect: number;
  readonly postHintAnswerRate: LearningRateMetric;
  readonly consolidationCompletionRate: LearningRateMetric;
  readonly teacherInterventionRate: LearningRateMetric;
  readonly answerErrorRate: LearningRateMetric;
  readonly severeSafetyEvents: number;
}

export interface LearningRateMetric {
  readonly numerator: number;
  readonly denominator: number;
  readonly percent: number | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const CHOICE_IDS = ["A", "B", "C"] as const;
const SESSION_STATUSES = ["ACTIVE", "COMPLETED", "CLOSED", "EXPIRED", "HANDED_OFF"] as const;
const SESSION_DURATION = [5, 10, 15] as const;
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const onlyKeys = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).every((k) => keys.includes(k));
const exactKeys = (v: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(v).length === keys.length && onlyKeys(v, keys);
const text = (v: unknown, max: number): v is string =>
  typeof v === "string" &&
  v.trim().length > 0 &&
  v.length <= max &&
  Array.from(v).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
const timestamp = (v: unknown): v is string =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const positiveInteger = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) > 0 && (v as number) <= 2147483646;
const nonNegativeInteger = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 0;

function parseChoice(
  value: unknown,
): { readonly id: "A" | "B" | "C"; readonly label: string } | null {
  if (
    !record(value) ||
    !exactKeys(value, ["id", "label"]) ||
    !CHOICE_IDS.includes(value.id as (typeof CHOICE_IDS)[number]) ||
    !text(value.label, 100)
  )
    return null;
  return { id: value.id as "A" | "B" | "C", label: value.label };
}

function parseChoices(
  value: unknown,
): readonly { readonly id: "A" | "B" | "C"; readonly label: string }[] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const choices = value.map(parseChoice);
  if (choices.some((choice) => choice === null)) return null;
  const parsed = choices as { readonly id: "A" | "B" | "C"; readonly label: string }[];
  return parsed
    .map((choice, index) => (choice.id === CHOICE_IDS[index] ? choice : null))
    .every(Boolean)
    ? parsed
    : null;
}

function parseQuestion(value: unknown): LearningSessionView["question"] | null {
  if (
    !record(value) ||
    !exactKeys(value, ["id", "grade", "subject", "prompt", "knowledgePoint", "choices"]) ||
    value.id !== "math-grade-3-addition-01" ||
    value.grade !== "三年级" ||
    value.subject !== "数学" ||
    !text(value.prompt, 300) ||
    !text(value.knowledgePoint, 80)
  )
    return null;
  const choices = parseChoices(value.choices);
  return choices ? ({ ...value, choices } as LearningSessionView["question"]) : null;
}

function parsePractice(value: unknown): LearningSessionView["consolidation"][number] | null {
  if (
    !record(value) ||
    !exactKeys(value, ["id", "prompt", "choices", "answered", "correct"]) ||
    (value.id !== "practice-1" && value.id !== "practice-2") ||
    !text(value.prompt, 300) ||
    typeof value.answered !== "boolean" ||
    (value.correct !== null && typeof value.correct !== "boolean") ||
    (!value.answered && value.correct !== null)
  )
    return null;
  const choices = parseChoices(value.choices);
  return choices ? ({ ...value, choices } as LearningSessionView["consolidation"][number]) : null;
}

export function parseLearningSession(
  value: unknown,
  studentId?: string,
): LearningSessionView | null {
  const required = [
    "id",
    "version",
    "status",
    "consentVersion",
    "consentedAt",
    "guidanceMode",
    "studentId",
    "studentLabel",
    "question",
    "durationMinutes",
    "startedAt",
    "endsAt",
    "mainAttempts",
    "lastHintAtAttempt",
    "mainCorrect",
    "highestHintLevel",
    "visibleHint",
    "consolidation",
    "needsTeacherFollowUp",
  ];
  const allowed = [...required, "mainAttemptLimit", "mainAttemptLimitReached"];
  if (
    !record(value) ||
    !required.every((key) => Object.prototype.hasOwnProperty.call(value, key)) ||
    !onlyKeys(value, allowed) ||
    typeof value.id !== "string" ||
    !UUID.test(value.id) ||
    !positiveInteger(value.version) ||
    !SESSION_STATUSES.includes(value.status as (typeof SESSION_STATUSES)[number]) ||
    value.consentVersion !== "LEARNING_DEMO_V2" ||
    !timestamp(value.consentedAt) ||
    value.guidanceMode !== "FIXED_LOCAL" ||
    (studentId !== undefined && value.studentId !== studentId) ||
    typeof value.studentId !== "string" ||
    !UUID.test(value.studentId) ||
    !text(value.studentLabel, 80) ||
    !SESSION_DURATION.includes(value.durationMinutes as (typeof SESSION_DURATION)[number]) ||
    !timestamp(value.startedAt) ||
    !timestamp(value.endsAt) ||
    (typeof value.startedAt === "string" &&
      typeof value.endsAt === "string" &&
      value.endsAt <= value.startedAt) ||
    !nonNegativeInteger(value.mainAttempts) ||
    !nonNegativeInteger(value.lastHintAtAttempt) ||
    typeof value.mainCorrect !== "boolean" ||
    !Number.isInteger(value.highestHintLevel) ||
    (value.highestHintLevel as number) < -1 ||
    (value.highestHintLevel as number) > 3 ||
    typeof value.needsTeacherFollowUp !== "boolean" ||
    (value.mainAttemptLimit !== undefined && !positiveInteger(value.mainAttemptLimit)) ||
    (value.mainAttemptLimitReached !== undefined &&
      typeof value.mainAttemptLimitReached !== "boolean") ||
    !Array.isArray(value.consolidation) ||
    value.consolidation.length > 2
  )
    return null;
  const question = parseQuestion(value.question);
  if (!question) return null;
  const consolidation = value.consolidation.map(parsePractice);
  if (
    consolidation.some((item) => item === null) ||
    new Set((consolidation as LearningSessionView["consolidation"]).map((item) => item.id)).size !==
      consolidation.length
  )
    return null;
  let visibleHint: LearningSessionView["visibleHint"] = null;
  if (value.visibleHint !== null) {
    if (
      !record(value.visibleHint) ||
      !exactKeys(value.visibleHint, ["level", "text"]) ||
      !Number.isInteger(value.visibleHint.level) ||
      (value.visibleHint.level as number) < 0 ||
      (value.visibleHint.level as number) > 3 ||
      !text(value.visibleHint.text, 300)
    )
      return null;
    visibleHint = {
      level: value.visibleHint.level as 0 | 1 | 2 | 3,
      text: value.visibleHint.text,
    };
  }
  return {
    ...value,
    question,
    visibleHint,
    consolidation: consolidation as LearningSessionView["consolidation"],
  } as LearningSessionView;
}

export function parseLearningSessionInput(
  action: string,
  v: unknown,
):
  | ParentLearningSessionStartInput
  | ParentLearningSessionAnswerInput
  | ParentLearningSessionHintInput
  | ParentLearningSessionCloseInput
  | null {
  if (!record(v)) return null;
  if (action === "start")
    return exactKeys(v, ["questionId", "consentVersion", "durationMinutes"]) &&
      v.questionId === "math-grade-3-addition-01" &&
      v.consentVersion === "LEARNING_DEMO_V2" &&
      SESSION_DURATION.includes(v.durationMinutes as 5 | 10 | 15)
      ? (v as unknown as ParentLearningSessionStartInput)
      : null;
  if (!positiveInteger(v.expectedVersion)) return null;
  if (action === "answer")
    return exactKeys(v, ["itemId", "choice", "expectedVersion"]) &&
      ["main", "practice-1", "practice-2"].includes(String(v.itemId)) &&
      CHOICE_IDS.includes(v.choice as "A" | "B" | "C")
      ? (v as unknown as ParentLearningSessionAnswerInput)
      : null;
  if (action === "hint")
    return exactKeys(v, ["level", "expectedVersion"]) && [0, 1, 2, 3].includes(v.level as number)
      ? (v as unknown as ParentLearningSessionHintInput)
      : null;
  return action === "close" && exactKeys(v, ["expectedVersion"])
    ? (v as unknown as ParentLearningSessionCloseInput)
    : null;
}
