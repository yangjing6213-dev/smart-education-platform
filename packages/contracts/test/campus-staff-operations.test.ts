import assert from "node:assert/strict";
import test from "node:test";
import {parseStaffOperationCreate,parseStaffOperationRecord} from "../src/campus-staff-operations.js";
test("teacher support contract accepts only structured manual records and exact version history",()=>{
 const id="a1652000-0000-4000-8000-000000000001",details={staffId:id,period:"2026-12",category:"RECOGNITION",responsibleRole:"ADMIN"},input={id,kind:"MATERIAL",details,confirmed:true};assert(parseStaffOperationCreate(input));
 for(const bad of [{...input,confirmed:false},{...input,details:{...details,staffId:"other-campus"}},{...input,details:{...details,period:"2026-13"}},{...input,details:{...details,automaticScore:100}}])assert.equal(parseStaffOperationCreate(bad),null);
 const row={id,kind:"MATERIAL",staffId:id,version:1,status:"PENDING_REVIEW",details,createdAt:"2026-12-01T00:00:00.000Z",updatedAt:"2026-12-01T00:00:00.000Z",history:[{version:1,action:"STAFF_OPERATION_CREATED",occurredAt:"2026-12-01T00:00:00.000Z"}]};assert.deepEqual(parseStaffOperationRecord(row),row);assert.equal(parseStaffOperationRecord({...row,version:2}),null);assert.equal(parseStaffOperationRecord({...row,status:"AUTOMATICALLY_FIRED"}),null);
});
