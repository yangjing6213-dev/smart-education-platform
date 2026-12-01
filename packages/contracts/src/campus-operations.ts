export type LearningSafetyFilter = { from: string; to: string };
export const LEARNING_COUNT_KEYS = ["sessions","active","completed","closed","expired","hintedSessions","hintDisplays","mainAttempts","wrongAttempts","mainCorrectSessions","firstAttemptCorrectSessions","answeredAfterHintSessions","practiceAnswers","practiceCorrect","needsTeacherFollowUpSessions"] as const;
export type LearningCounts = Record<typeof LEARNING_COUNT_KEYS[number], number>;
export type LearningRate = { numerator: number; denominator: number; percent: number | null };
export type LearningSafetyReport = {
  metricVersion: "PERSISTED_LEARNING_SAFETY_V1";
  filters: LearningSafetyFilter;
  asOf: string;
  basis: "SESSION_START_SHANGHAI";
  counts: LearningCounts;
  rates: Record<"answerError"|"hintContinuation"|"practiceCompletion"|"practiceAccuracy", LearningRate>;
  unrecorded: ["SEVERE_SAFETY_EVENTS", "TEACHER_HANDOFFS"];
};
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> => object(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const date = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d\d-\d\d$/u.test(v) && Number.isFinite(Date.parse(v+"T00:00:00Z")) && new Date(v+"T00:00:00Z").toISOString().slice(0,10) === v;
export function parseLearningSafetyFilter(v: unknown): LearningSafetyFilter | null {
  return exact(v,["from","to"]) && date(v.from) && date(v.to) && v.from <= v.to && Date.parse(v.to)-Date.parse(v.from)<=30*86400000 ? v as LearningSafetyFilter : null;
}
export function learningRate(numerator: number, denominator: number): LearningRate {
  return {numerator,denominator,percent:denominator ? Math.round(numerator/denominator*1000)/10 : null};
}
export function parseLearningSafetyReport(v: unknown): LearningSafetyReport | null {
  if (!exact(v,["metricVersion","filters","asOf","basis","counts","rates","unrecorded"]) || v.metricVersion!=="PERSISTED_LEARNING_SAFETY_V1" || v.basis!=="SESSION_START_SHANGHAI" || !parseLearningSafetyFilter(v.filters) || typeof v.asOf!=="string" || !Number.isFinite(Date.parse(v.asOf)) || new Date(v.asOf).toISOString()!==v.asOf || !exact(v.counts,LEARNING_COUNT_KEYS) || !Object.values(v.counts).every(n=>Number.isSafeInteger(n)&&(n as number)>=0&&(n as number)<=1000000000) || !exact(v.rates,["answerError","hintContinuation","practiceCompletion","practiceAccuracy"]) || JSON.stringify(v.unrecorded)!==JSON.stringify(["SEVERE_SAFETY_EVENTS","TEACHER_HANDOFFS"])) return null;
  const c=v.counts as LearningCounts;
  if(c.sessions!==c.active+c.completed+c.closed+c.expired || c.hintedSessions>c.sessions || c.hintDisplays<c.hintedSessions || c.hintDisplays>c.hintedSessions*4 || c.wrongAttempts>c.mainAttempts || c.mainCorrectSessions>c.sessions || c.firstAttemptCorrectSessions>c.mainCorrectSessions || c.answeredAfterHintSessions>c.hintedSessions || c.practiceAnswers>c.mainCorrectSessions*2 || c.practiceCorrect>c.practiceAnswers || c.needsTeacherFollowUpSessions>c.sessions) return null;
  const expected={answerError:learningRate(c.wrongAttempts,c.mainAttempts),hintContinuation:learningRate(c.answeredAfterHintSessions,c.hintedSessions),practiceCompletion:learningRate(c.practiceAnswers,c.mainCorrectSessions*2),practiceAccuracy:learningRate(c.practiceCorrect,c.practiceAnswers)};
  for(const key of Object.keys(expected) as (keyof typeof expected)[]) {
    const rate=v.rates[key],e=expected[key];
    if(!exact(rate,["numerator","denominator","percent"]) || rate.numerator!==e.numerator || rate.denominator!==e.denominator || rate.percent!==e.percent) return null;
  }
  return v as LearningSafetyReport;
}
