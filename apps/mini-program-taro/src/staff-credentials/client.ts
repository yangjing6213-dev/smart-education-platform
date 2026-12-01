import {
  parseStaffCredentialCreate,
  parseStaffCredentialEdit,
  parseStaffCredentialProjection,
} from "../../../../packages/contracts/src/staff-credentials.ts";
export async function loadStaffCredentials(get: (path: string) => Promise<unknown>) {
  const result = parseStaffCredentialProjection(await get("/admin/staff-credentials"));
  if (!result) throw new Error("资格材料响应不正确，请刷新重试。");
  return result;
}
export async function saveStaffCredential(
  post: (path: string, body: unknown) => Promise<unknown>,
  id: string | null,
  body: unknown,
) {
  const input = id === null ? parseStaffCredentialCreate(body) : parseStaffCredentialEdit(body);
  if (
    !input ||
    (id !== null &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id))
  )
    throw new Error("请选择有效人员和日期，到期日期不能早于签发日期。");
  const result = parseStaffCredentialProjection(
    await post("/admin/staff-credentials" + (id === null ? "" : "/" + id + "/edit"), input),
  );
  if (!result) throw new Error("保存回执不正确，请刷新核对。");
  const created = id === null ? parseStaffCredentialCreate(input) : null,
    edit = id === null ? null : parseStaffCredentialEdit(input),
    row = result.records.find((r) =>
      id === null
        ? r.staffId === created!.staffId && r.category === created!.category
        : r.id === id,
    );
  if (
    !row ||
    row.version !== (created ? 1 : edit!.version + 1) ||
    row.issueDate !== input.issueDate ||
    row.expiryDate !== input.expiryDate ||
    row.responsibleRole !== input.responsibleRole
  )
    throw new Error("保存回执与本次修改不一致，请刷新核对。");
  return result;
}
