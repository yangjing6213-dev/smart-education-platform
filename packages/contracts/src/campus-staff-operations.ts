const governanceExact=(v:unknown,keys:readonly string[]):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const governanceUuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
const governanceVersion=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=1&&(v as number)<=2147483646;
const governanceText=(v:unknown,max=500):v is string=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=max&&Array.from(v).every(c=>c.charCodeAt(0)>=32&&c.charCodeAt(0)!==127);
export const STAFF_OPERATION_FIELDS={
 category:{TRAINING_COMPLETED:"培训参与",TASK_COMPLETED:"任务完成",SUPPORT_FOLLOW_UP:"支持跟进",RECOGNITION:"工作表扬",REWARD_RECORDED:"奖励已登记",DISCIPLINE_RECORDED:"处分已登记"},
 area:{CLASSROOM_SUPPORT:"课堂支持",DAILY_CARE:"日常照护",FAMILY_COMMUNICATION:"家校沟通",LEARNING_SUPPORT:"学习支持"},
 outcome:{ROUTINE_PROGRESS:"按计划完成",SUPPORT_COMPLETED:"已完成人工支持",FOLLOW_UP_NEEDED:"需要继续关注",GOAL_MET:"已完成工作目标",REWARD_REVIEWED:"已核对奖励",DISCIPLINE_REVIEWED:"已核对处分"},
 supportAction:{NONE:"暂无额外支持",PEER_COACHING:"安排同伴指导",WORKFLOW_GUIDANCE:"沟通工作流程",RESOURCE_SUPPORT:"提供工作资源"},
 responsibleRole:{CAMPUS_OWNER:"校区负责人",ADMIN:"行政岗位"},position:{TEACHER:"老师",CARE_ASSISTANT:"托管助教",ADMIN:"行政"},
 source:{EMPLOYEE_REFERRAL:"老师推荐",PUBLIC_INQUIRY:"公开咨询",CAREER_EVENT:"招聘活动"},
} as const;
export const STAFF_OPERATION_STATES={MATERIAL:{PENDING_REVIEW:"待人工核对",REVIEWED:"已核对",NEEDS_FOLLOW_UP:"需跟进"},REVIEW:{PENDING_REVIEW:"待负责人复核",CONFIRMED:"负责人已确认",FOLLOW_UP:"需持续跟进"},RECRUITMENT:{TO_CONTACT:"待联系",CONTACTED:"已沟通",INTERVIEW_SCHEDULED:"待面试",INTERVIEW_COMPLETED:"面试已完成",OFFERED:"进入录用流程",CLOSED:"已结束跟进"}} as const;
export type StaffOperationKind=keyof typeof STAFF_OPERATION_STATES;
export type StaffOperationDetails=Record<string,string>;
export type StaffOperationRecord={id:string;kind:StaffOperationKind;staffId:string|null;version:number;status:string;details:StaffOperationDetails;createdAt:string;updatedAt:string;history:{version:number;action:string;occurredAt:string}[]};
export type CampusStaffCatalog={staff:{id:string;name:string;active:boolean}[];records:StaffOperationRecord[]};
const date=(s:unknown):s is string=>typeof s==="string"&&/^\d{4}-\d\d-\d\d$/u.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function parseStaffOperationDetails(kind:StaffOperationKind,v:unknown):StaffOperationDetails|null{
 const fields=kind==="MATERIAL"?["staffId","period","category","responsibleRole"]:kind==="REVIEW"?["staffId","period","area","outcome","supportAction"]:["position","source","responsibleRole","nextFollowUpDate"];
 if(!governanceExact(v,fields)||!Object.values(v).every(x=>typeof x==="string"))return null;
 for(const key of fields){const value=v[key];if(key==="staffId"){if(!governanceUuid(value))return null;}else if(key==="period"){if(typeof value!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/u.test(value))return null;}else if(key==="nextFollowUpDate"){if(!date(value))return null;}else if(!Object.prototype.hasOwnProperty.call(STAFF_OPERATION_FIELDS[key as keyof typeof STAFF_OPERATION_FIELDS],String(value)))return null;}
 return v as StaffOperationDetails;
}
export function parseStaffOperationCreate(v:unknown){if(!governanceExact(v,["id","kind","details","confirmed"])||!governanceUuid(v.id)||!Object.prototype.hasOwnProperty.call(STAFF_OPERATION_STATES,String(v.kind))||v.confirmed!==true)return null;const kind=v.kind as StaffOperationKind,details=parseStaffOperationDetails(kind,v.details);return details?{id:v.id,kind,details,confirmed:true as const}:null;}
export function parseStaffOperationRecord(v:unknown):StaffOperationRecord|null{
 if(!governanceExact(v,["id","kind","staffId","version","status","details","createdAt","updatedAt","history"])||!governanceUuid(v.id)||!Object.prototype.hasOwnProperty.call(STAFF_OPERATION_STATES,String(v.kind))||!governanceVersion(v.version))return null;const kind=v.kind as StaffOperationKind,details=parseStaffOperationDetails(kind,v.details);if(!details||!Object.prototype.hasOwnProperty.call(STAFF_OPERATION_STATES[kind],String(v.status))||v.staffId!==(kind==="RECRUITMENT"?null:details.staffId)||!governanceText(v.createdAt,30)||!governanceText(v.updatedAt,30)||!Number.isFinite(Date.parse(v.createdAt))||!Number.isFinite(Date.parse(v.updatedAt))||!Array.isArray(v.history)||v.history.length!==v.version)return null;
 if(!v.history.every((h,i)=>governanceExact(h,["version","action","occurredAt"])&&h.version===i+1&&governanceText(h.action,48)&&typeof h.occurredAt==="string"&&Number.isFinite(Date.parse(h.occurredAt))))return null;return v as StaffOperationRecord;
}
export function parseCampusStaffCatalog(v:unknown):CampusStaffCatalog|null{
 if(!governanceExact(v,["staff","records"])||!Array.isArray(v.staff)||v.staff.length>1000||!v.staff.every(s=>governanceExact(s,["id","name","active"])&&governanceUuid(s.id)&&governanceText(s.name,80)&&typeof s.active==="boolean")||!Array.isArray(v.records)||v.records.length>500||!v.records.every(parseStaffOperationRecord))return null;
 const staff=v.staff as CampusStaffCatalog["staff"],records=v.records as StaffOperationRecord[];
 if(new Set(staff.map(s=>s.id)).size!==staff.length||new Set(records.map(r=>r.id)).size!==records.length||records.some(r=>r.staffId!==null&&!staff.some(s=>s.id===r.staffId)))return null;return v as CampusStaffCatalog;
}
