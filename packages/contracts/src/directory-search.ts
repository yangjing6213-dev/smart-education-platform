import {
  CARE_TYPES,
  GENDERS,
  WORK_STATUSES,
  directoryClassLabel,
  type DirectoryPayload,
} from "./campus-directory.ts";

export type DirectoryPersonMatch = {
  key: string;
  name: string;
  role: "学生" | "老师" | "家长";
  fields: ReadonlyArray<readonly [string, string]>;
};

export function findDirectoryPeople(directory: DirectoryPayload, input: string): DirectoryPersonMatch[] {
  const query = input.trim().normalize("NFKC").toLocaleLowerCase("zh-CN");
  if (!query || query.length > 80) return [];
  const matches = (name: string) => name.normalize("NFKC").toLocaleLowerCase("zh-CN").includes(query);
  const studentClass = (ref: string) => directoryClassLabel(directory, ref);
  const contacts = (items: ReadonlyArray<{ name: string; phone: string; relation?: string }>) =>
    items.map((person) => [person.name, person.relation, person.phone].filter(Boolean).join(" ")).filter(Boolean).join("、");
  const results: DirectoryPersonMatch[] = [];
  const guardians = new Map<string, { name: string; phone: string; children: string[] }>();
  for (const student of directory.students) {
    if (matches(student.name)) {
      results.push({
        key: "student:" + student.id, name: student.name, role: "学生",
        fields: [
          ["班级", studentClass(student.class_ref)],
          ["状态", student.record_status === "ARCHIVED" ? "退园" : student.attendance_status === "LEAVE" ? "请假" : "正常"],
          ["年龄 / 性别", (student.age === null ? "未填写" : student.age + " 岁") + " / " + GENDERS[student.gender]],
          ["学校 / 年级", (student.school || "未填写") + " / " + (student.grade || "未填写")],
          ["托管类型", CARE_TYPES[student.care_type]],
          ["家长及联系人", contacts(student.contacts) || "未填写"],
          ["已绑定家长", contacts(student.bound_guardians) || "尚未绑定"],
          ["紧急联系人", contacts([student.emergency_contact]) || "未填写"],
        ],
      });
    }
    for (const guardian of student.bound_guardians) {
      if (!matches(guardian.name)) continue;
      const entry = guardians.get(guardian.actor_id) ?? { name: guardian.name, phone: guardian.phone, children: [] };
      entry.children.push([student.name, studentClass(student.class_ref), guardian.relation].filter(Boolean).join(" · "));
      guardians.set(guardian.actor_id, entry);
    }
  }
  for (const teacher of directory.staff) {
    if (!matches(teacher.name)) continue;
    results.push({
      key: "teacher:" + teacher.actor_id, name: teacher.name, role: "老师",
      fields: [
        ["负责班级", teacher.classes.map(studentClass).join("、") || "待分配"],
        ["工作状态", WORK_STATUSES[teacher.work_status]],
        ["学历", teacher.education || "未填写"],
        ["联系电话", teacher.phone || "未填写"],
        ["紧急联系人", contacts([teacher.emergency_contact]) || "未填写"],
      ],
    });
  }
  for (const [id, guardian] of guardians) {
    results.push({
      key: "guardian:" + id, name: guardian.name, role: "家长",
      fields: [
        ["已绑定学生", guardian.children.join("、")],
        ["联系电话", guardian.phone || "未填写"],
      ],
    });
  }
  return results.sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.role.localeCompare(b.role, "zh-CN"));
}
