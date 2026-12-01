"use client";
import {WebsiteFeedbackError,websiteFeedbackMessage} from "../../../../../../packages/brand-assets/website-feedback.ts";
import {useCallback,useEffect,useRef,useState} from "react";
import {parseLearningSafetyFilter,parseLearningSafetyReport,type LearningSafetyReport} from "../../../../../../packages/contracts/src/campus-operations.ts";
import styles from "./learning-safety.module.css";
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export function CampusLearningSafetyPanel(){
  const [from,setFrom]=useState(today),[to,setTo]=useState(today),[data,setData]=useState<LearningSafetyReport|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),pending=useRef<AbortController|null>(null);
  const load=useCallback(async(f:string,t:string)=>{
    if(!parseLearningSafetyFilter({from:f,to:t})){setError("请选择不超过31天的有效日期。");setData(null);return;}
    pending.current?.abort();const controller=new AbortController();pending.current=controller;setBusy(true);setData(null);setError("");
    try{const response=await fetch("/api/admin/operations/learning-safety?"+new URLSearchParams({from:f,to:t}),{cache:"no-store",signal:controller.signal});
      if(!response.ok)throw new WebsiteFeedbackError(response.status===401?"登录已失效，请重新登录。":response.status===403?"当前账号无权查看此校区汇总。":"汇总暂不可用，请稍后刷新重试。");
      const parsed=parseLearningSafetyReport((await response.json()).data);if(!parsed||parsed.filters.from!==f||parsed.filters.to!==t)throw new WebsiteFeedbackError("汇总响应不完整，请刷新重试。");if(!controller.signal.aborted)setData(parsed);
    }catch(e){if(!controller.signal.aborted)setError(websiteFeedbackMessage(e));}finally{if(!controller.signal.aborted)setBusy(false);}
  },[]);
  useEffect(()=>{const date=today();void load(date,date);return()=>pending.current?.abort();},[load]);
  return <section className={styles.panel} aria-busy={busy}>
    <form className={styles.filters} onSubmit={e=>{e.preventDefault();void load(from,to);}}><label>开始日期<input type="date" value={from} onChange={e=>setFrom(e.target.value)} required/></label><label>结束日期<input type="date" value={to} onChange={e=>setTo(e.target.value)} required/></label><button className={styles.refreshButton} disabled={busy}>{busy?"读取中…":"应用筛选"}</button><button type="button" className={styles.refreshButton} disabled={busy} onClick={()=>void load(from,to)}>刷新汇总</button></form>
    <p className={styles.note}>按北京时间的会话开始日期统计，最多31天。数据来自已保存的学习会话；不显示孩子、题目或对话内容。</p>
    {error&&<p role="alert" className={styles.status}>{error}</p>}
    {data&&<><div className={styles.metrics}>{[
      ["学习会话",data.counts.sessions],["进行中",data.counts.active],["已完成",data.counts.completed],["已关闭",data.counts.closed],["已过期",data.counts.expired],["使用提示的会话",data.counts.hintedSessions],["已展示提示层数",data.counts.hintDisplays],["主要作答次数",data.counts.mainAttempts],["首次作答正确会话",data.counts.firstAttemptCorrectSessions],["待老师跟进会话",data.counts.needsTeacherFollowUpSessions]
    ].map(([label,value])=><div key={label} className={styles.metric}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <div className={styles.metrics}>{([["作答错误率",data.rates.answerError],["提示后继续作答率",data.rates.hintContinuation],["巩固题完成率",data.rates.practiceCompletion],["巩固题正确率",data.rates.practiceAccuracy]] as const).map(([label,rate])=><div key={label} className={styles.metric}><span>{label}</span><strong>{rate.percent===null?"暂无样本":rate.percent+"%"}</strong><small>{rate.numerator} / {rate.denominator}</small></div>)}</div>
    <p className={styles.note}>安全拦截事件与实际教师接手尚无独立持久记录，暂不统计；上述指标不代表安全评估结论，也不用于自动评价孩子或老师。</p><p className={styles.note}>更新时间：{new Date(data.asOf).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false})}</p></>}
  </section>;
}
