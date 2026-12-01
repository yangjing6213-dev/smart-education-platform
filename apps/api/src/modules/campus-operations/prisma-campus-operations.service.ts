import { learningRate, parseLearningSafetyFilter, parseLearningSafetyReport, type LearningCounts, type LearningSafetyReport } from "@student-care/contracts";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";
export type CampusOperationsContext = {tenantId:string;campusId:string;actorId:string;capabilities:readonly string[]};
export interface CampusOperations { learning(context:CampusOperationsContext, filter:unknown):Promise<LearningSafetyReport> }
export function campusOperationFailure(statusCode:number,code:string):never {
  throw Object.assign(new Error(statusCode===403?"当前账号无权查看此校区资料。":statusCode===400?"请核对日期或填写内容。":"服务暂不可用，请稍后重试。"),{statusCode,code});
}
export class PrismaCampusOperationsService implements CampusOperations {
  constructor(private readonly prisma:PrismaClient,private readonly now:()=>Date=()=>new Date()){}
  async learning(c:CampusOperationsContext,value:unknown):Promise<LearningSafetyReport>{
    const filter=parseLearningSafetyFilter(value);if(!filter)campusOperationFailure(400,"INVALID_LEARNING_FILTER");
    if(!c.capabilities.includes("memberships:manage"))campusOperationFailure(403,"FORBIDDEN_SCOPE");
    try{return await this.prisma.$transaction(async tx=>{
      const access=await resolveCampusClassAccess(tx,c);
      if(!access?.allClasses)campusOperationFailure(403,"FORBIDDEN_SCOPE");
      const now=this.now();
      const rows=await tx.$queryRaw<{status:string;count:bigint;hinted:bigint;hints:bigint;attempts:bigint;wrong:bigint;correct:bigint;first_correct:bigint;after_hint:bigint;practice_answers:bigint;practice_correct:bigint;follow_up:bigint}[]>`
        SELECT CASE WHEN status='ACTIVE' AND ends_at<=${now} THEN 'EXPIRED' ELSE status END AS status,
          count(*) AS count, count(*) FILTER(WHERE highest_hint_level>=0) AS hinted,
          coalesce(sum(greatest(0,highest_hint_level+1)),0) AS hints,
          coalesce(sum(main_attempts),0) AS attempts,coalesce(sum(main_wrong_attempts),0) AS wrong,
          count(*) FILTER(WHERE main_correct) AS correct,count(*) FILTER(WHERE main_correct AND main_attempts=1) AS first_correct,
          count(*) FILTER(WHERE answered_after_hint AND highest_hint_level>=0) AS after_hint,
          coalesce(sum(practice_one_answered::int+practice_two_answered::int),0) AS practice_answers,
          coalesce(sum(coalesce(practice_one_correct,false)::int+coalesce(practice_two_correct,false)::int),0) AS practice_correct,
          count(*) FILTER(WHERE needs_teacher_follow_up) AS follow_up
        FROM parent_learning_sessions WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid
          AND (started_at AT TIME ZONE 'Asia/Shanghai')::date BETWEEN ${filter.from}::date AND ${filter.to}::date
        GROUP BY 1`;
      const counts:LearningCounts={sessions:0,active:0,completed:0,closed:0,expired:0,hintedSessions:0,hintDisplays:0,mainAttempts:0,wrongAttempts:0,mainCorrectSessions:0,firstAttemptCorrectSessions:0,answeredAfterHintSessions:0,practiceAnswers:0,practiceCorrect:0,needsTeacherFollowUpSessions:0};
      const statusKeys={ACTIVE:"active",COMPLETED:"completed",CLOSED:"closed",EXPIRED:"expired"} as const;
      for(const row of rows){
        if(!(row.status in statusKeys))campusOperationFailure(503,"LEARNING_STATUS_UNSUPPORTED");
        counts[statusKeys[row.status as keyof typeof statusKeys]]+=Number(row.count);counts.sessions+=Number(row.count);
        for(const [target,source] of [["hintedSessions","hinted"],["hintDisplays","hints"],["mainAttempts","attempts"],["wrongAttempts","wrong"],["mainCorrectSessions","correct"],["firstAttemptCorrectSessions","first_correct"],["answeredAfterHintSessions","after_hint"],["practiceAnswers","practice_answers"],["practiceCorrect","practice_correct"],["needsTeacherFollowUpSessions","follow_up"]] as const)counts[target]+=Number(row[source]);
      }
      const cts=counts,report=parseLearningSafetyReport({metricVersion:"PERSISTED_LEARNING_SAFETY_V1",filters:filter,asOf:now.toISOString(),basis:"SESSION_START_SHANGHAI",counts,rates:{answerError:learningRate(cts.wrongAttempts,cts.mainAttempts),hintContinuation:learningRate(cts.answeredAfterHintSessions,cts.hintedSessions),practiceCompletion:learningRate(cts.practiceAnswers,cts.mainCorrectSessions*2),practiceAccuracy:learningRate(cts.practiceCorrect,cts.practiceAnswers)},unrecorded:["SEVERE_SAFETY_EVENTS","TEACHER_HANDOFFS"]});
      if(!report)campusOperationFailure(503,"LEARNING_SUMMARY_INCONSISTENT");return report;
    },{isolationLevel:"RepeatableRead",timeout:15000});}catch(error){if(typeof error==="object"&&error!==null&&"statusCode" in error)throw error;campusOperationFailure(503,"LEARNING_SUMMARY_UNAVAILABLE");}
  }
}
