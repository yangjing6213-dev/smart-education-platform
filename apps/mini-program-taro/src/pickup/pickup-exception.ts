import {
  parsePickupExceptionInput,
  parsePickupExceptionProjection,
  type PickupExceptionInput,
} from "../../../../packages/contracts/src/pickup-exception.ts";
type Get = (path: string) => Promise<unknown>;
type Post = (path: string, body: unknown) => Promise<unknown>;
export async function loadStaffPickupExceptions(get: Get) {
  const data = parsePickupExceptionProjection(await get("/staff/pickup-exceptions"));
  if (!data || !data.canReport || data.canReview)
    throw new Error("接送异常资料不完整，请刷新后重试。");
  return data;
}
export async function reportStaffPickupException(post: Post, value: unknown) {
  const input: PickupExceptionInput | undefined = parsePickupExceptionInput(value);
  if (!input) throw new Error("请核对学生、日期和异常类别。");
  const row = parsePickupExceptionProjection({
    records: [await post("/staff/pickup-exceptions", input)],
    candidates: [],
    canReport: false,
    canReview: false,
  })?.records[0];
  if (
    !row ||
    row.studentId !== input.studentId ||
    row.date !== input.date ||
    row.category !== input.category ||
    row.status !== "OPEN" ||
    row.version !== 1
  )
    throw new Error("登记结果不完整，请刷新确认。");
  return row;
}
