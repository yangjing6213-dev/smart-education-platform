import assert from "node:assert/strict";
import test from "node:test";
import {governancePolicies,parseConsentGrant,parsePrivacyCreate,parsePrivacyRecord} from "../src/campus-governance.js";
test("governance contracts require current purpose notice and explicit consent and preserve honest privacy response state",()=>{
 const bindingId="a1652000-0000-4000-8000-000000000004",input={bindingId,purposeKey:"LEARNING_SUPPORT",noticeVersion:"LEARNING_SUPPORT_NOTICE_V1",confirmed:true};assert(parseConsentGrant(input));
 for(const bad of [{...input,confirmed:false},{...input,noticeVersion:"old"},{...input,tenantId:"forged"},{...input,purposeKey:"ANYTHING"}])assert.equal(parseConsentGrant(bad),null);
 assert.equal(governancePolicies().length,3);assert(governancePolicies().every(p=>!p.retentionNotice.includes("自动删除资料。")||p.retentionNotice.includes("不自动删除")));
 assert(parsePrivacyCreate({bindingId,type:"DELETE"}));assert.equal(parsePrivacyCreate({bindingId,type:"DELETE",studentId:"forged"}),null);
 const row={id:bindingId,bindingId,version:3,type:"DELETE",status:"RESPONDED",createdAt:"2026-12-01T00:00:00.000Z",updatedAt:"2026-12-01T01:00:00.000Z",response:"已受理，另行核实保留事项。",dataChanged:false};assert.deepEqual(parsePrivacyRecord(row),row);assert.equal(parsePrivacyRecord({...row,response:null}),null);assert.equal(parsePrivacyRecord({...row,dataChanged:true}),null);assert.equal(parsePrivacyRecord({...row,guardianPhone:"private"}),null);
});
