import {
  learningReviewDate,
  parseLearningReview,
  parseLearningReviewInput,
  type LearningReviewStudent,
} from "../../../../packages/contracts/src/learning-review.ts";
export async function loadStaffLearningReview(
  get: (path: string) => Promise<unknown>,
  date: string,
) {
  if (!learningReviewDate(date)) throw Error("请选择有效日期。");
  const view = parseLearningReview(await get("/staff/learning-review?date=" + date));
  if (!view || view.date !== date) throw Error("学习跟进资料不一致，请刷新。");
  return view;
}
export async function publishStaffLearningReview(
  post: (path: string, body: unknown) => Promise<unknown>,
  date: string,
  row: LearningReviewStudent,
) {
  const input = parseLearningReviewInput({
    studentId: row.studentId,
    date,
    sourceFingerprint: row.sourceFingerprint,
    confirmed: true,
  });
  if (!input || !row.canPublish) throw Error("请刷新后核对可发布摘要。");
  const view = parseLearningReview(await post("/staff/learning-review", input));
  if (
    !view ||
    view.date !== date ||
    !view.students.some(
      (s) => s.studentId === row.studentId && s.publishedAt !== null && !s.canPublish,
    )
  )
    throw Error("发布结果暂时无法确认，请刷新。");
  return view;
}
