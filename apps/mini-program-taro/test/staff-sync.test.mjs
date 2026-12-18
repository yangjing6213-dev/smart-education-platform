import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fetchLeaves, leaveDecision, leaveRequest } from "../src/attendance/teacher-leaves.ts";
import { canOfferCorrection } from "../src/attendance/staff-attendance.ts";

const id = "ab000000-0000-4000-8000-000000000001";
const form = { start_at: "2026-12-18T10:30", end_at: "2026-12-18T12:10", reason: "模拟请假" };
const row = { id, teacher_name:"模拟教师", ...form, status:"PENDING", review_reason:null, can_review:true };

test("按北京时间和当前角色提交请假，不泄露或代填其他校区权限", async()=>{
 let saved, current=row;
 await leaveRequest(async(path, body)=>{
   assert.equal(path,"/staff/teacher-attendance/leaves");
   saved=body;return {saved:true};
 },{...form,scope:"other"});
 assert.deepEqual(saved,form);
 const rows=await fetchLeaves(async path=>{
   assert.equal(path,"/admin/teacher-attendance/leaves");return {leaves:[row]};
 },true);
 await leaveDecision(async(path,body)=>{
   assert.equal(path,"/admin/teacher-attendance/leaves/"+id+"/review");
   assert.deepEqual(body,{decision:"APPROVED",reason:"模拟通过"});
   current={...row,status:body.decision,review_reason:body.reason,can_review:false};return {saved:true};
 },rows[0],"APPROVED"," 模拟通过 ");
 const own=await fetchLeaves(async path=>{assert.equal(path,"/staff/teacher-attendance/leaves");return {leaves:[current]};},false);
 assert.equal(own[0].review_reason,"模拟通过");
 let called=false;
 const post=async()=>{called=true;return {saved:true}};
 for(const v of [{...form,end_at:form.start_at},{...form,start_at:"2026-02-30T12:30"},{...form,reason:"  "}]) await assert.rejects(leaveRequest(post,v));
 for(const v of [{...row,can_review:false},current,{...row,id:"../../other"}])await assert.rejects(leaveDecision(post,v,"RETURNED","模拟退回"));
 await assert.rejects(fetchLeaves(async()=>({leaves:[row]}),false));
 assert.equal(called,false);
});
test("正常待打行隐藏补卡，缺卡、已打卡及定位失败遵守原权限",()=>{
 const slot={status:"PENDING",can_correct:true};
 assert.equal(canOfferCorrection(slot,false),false);
 assert.equal(canOfferCorrection(slot,true),true);
 assert.equal(canOfferCorrection({...slot,status:"MISSING"},false),true);
 assert.equal(canOfferCorrection({...slot,can_correct:false},true),false);
});
test("老师工作页面都带工作导航，工作台默认完整显示",async()=>{
 const pages=new URL("../src/pages/staff/",import.meta.url);
 for(const dir of await readdir(pages)){
  const src=await readFile(new URL(dir+"/index.tsx",pages),"utf8");
  if(dir==="workbench") {
   assert.match(src,/mode="messages"/);
   assert.ok(src.indexOf('className="staff-menu-grid"') < src.indexOf('className="staff-title"'));
   assert.doesNotMatch(src,/hidden=\{index|!expanded/);
  } else assert.match(src,/<StaffJobs \/>/,dir);
 }
});
