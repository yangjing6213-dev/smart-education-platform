import assert from "node:assert/strict";
import test from "node:test";
import {
  isDirectoryContact,
  parseDirectoryStudentInput,
  parseDirectoryStaffInput,
  parseGuardianLink,
  parseDirectoryPayload,
} from "../src/campus-directory.js";
const student = {
  name: "虚构同学",
  age: 9,
  gender: "UNDISCLOSED",
  school: "虚构学校",
  grade: "三年级",
  class_ref: "合成一班",
  care_type: "LUNCH",
  contacts: [{ relation: "监护人", name: "虚构联系人", phone: "00000000000" }],
  emergency_contact: { name: "虚构紧急联系人", phone: "00000000000" },
  record_status: "ACTIVE",
  version: 0,
};
test("student input retains editable contacts but rejects identity and derived status claims", () => {
  assert.deepEqual(parseDirectoryStudentInput(student), student);
  for (const extra of [
    { tenant_id: "forged" },
    { campus_id: "forged" },
    { bound_guardians: [] },
    { attendance_status: "LEAVE" },
    { age: -1 },
    { contacts: Array(7).fill(student.contacts[0]) },
  ])
    assert.equal(parseDirectoryStudentInput({ ...student, ...extra }), undefined);
});
test("staff private data and guardian binding require precise bounded fields and human confirmation", () => {
  assert.ok(
    parseDirectoryStaffInput({
      education: "大学本科",
      phone: "00000000000",
      emergency_contact: { name: "虚构联系人", phone: "00000000000" },
      work_status: "NORMAL",
      classes: [],
      version: 0,
    }),
  );
  assert.equal(
    parseDirectoryStaffInput({
      education: "本科",
      phone: "00000000000",
      emergency_contact: { name: "联系人", phone: "00000000000" },
      work_status: "AUTO_DISABLED",
      classes: [],
      version: 0,
    }),
    undefined,
  );
  const link = {
    student_id: "00000000-0000-4000-8000-000000000001",
    relation: "母亲",
    phone: "00000000000",
    confirmed: true,
  };
  assert.deepEqual(parseGuardianLink(link), link);
  assert.equal(parseGuardianLink({ ...link, confirmed: false }), undefined);
  assert.equal(parseGuardianLink({ ...link, approved_by: "forged" }), undefined);
});
test("directory responses reject malformed data instead of treating it as an empty roster", () => {
  assert.equal(parseDirectoryPayload({ students: [{}], staff: [], classes: [] }), undefined);
});

test("student names reject embedded ASCII control characters without rejecting ordinary Unicode names",()=>{
 for(let code=0;code<32;code++)assert.equal(parseDirectoryStudentInput({...student,name:"虚构"+String.fromCharCode(code)+"同学"}),undefined);
 assert.ok(parseDirectoryStudentInput({...student,name:"虚构中文同学"}));
});

test("emergency contacts are a name and a valid phone together and can be cleared", () => {
  assert.ok(isDirectoryContact({name:"模拟应急人员",phone:"00000000000"}));
  assert.ok(isDirectoryContact({name:"",phone:""}));
  assert.equal(isDirectoryContact({name:"模拟应急人员",phone:""}), false);
  assert.equal(isDirectoryContact({name:"",phone:"00000000000"}), false);
});
