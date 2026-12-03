"use client";
import {WebsiteFeedbackError,websiteFeedbackMessage} from "../../../../../../packages/brand-assets/website-feedback.ts";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {parsePlatformCatalog,parsePlatformTenant,parsePlatformCase,PLATFORM_PLANS,PLATFORM_CASE_CATEGORIES,PLATFORM_CASE_STATES,type PlatformCatalog,type PlatformTenantView,type PlatformCase} from "../../../../../../packages/contracts/src/platform-operations.ts";
import styles from "../staff-operations/staff-operations.module.css";
export function PersistentPlatformPanel(){
 const [data,setData]=useState<PlatformCatalog|null>(null),[message,setMessage]=useState("正在核对平台权限…"),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState<Record<string,boolean>>({}),pending=useRef<AbortController|null>(null);
 const load=useCallback(async()=>{
  pending.current?.abort();
  const controller=new AbortController();
  pending.current=controller;
  setBusy(true);
  setData(null);
  setConfirmed({});
  try {
   const r=await fetch("/api/admin/platform-operations",{cache:"no-store",signal:controller.signal});
   if(!r.ok){
    // Finish the response without showing server error details to the user.
    await r.text().catch(()=>undefined);
    throw new WebsiteFeedbackError(r.status===401?"登录已失效，请重新登录。":r.status===403?"此功能仅供获授权的平台管理员使用，机构管理员无权访问。":"平台服务暂不可用，请稍后刷新重试。");
   }
   const value=parsePlatformCatalog((await r.json()).data);
   if(!value)throw new WebsiteFeedbackError("平台资料不完整，请刷新核对。");
   if(!controller.signal.aborted){
    setData(value);
    setMessage("已读取平台匿名汇总和配置记录，不含学生或家庭内容。");
   }
  } catch(e){
   if(!controller.signal.aborted)setMessage(websiteFeedbackMessage(e));
  } finally {
   if(!controller.signal.aborted)setBusy(false);
  }
 },[]);
 useEffect(()=>{void load();return()=>pending.current?.abort();},[load]);
 async function save(path:string,input:unknown,id:string,version:number,tenant=false){setBusy(true);try{const r=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)});if(!r.ok)throw new WebsiteFeedbackError(r.status===409?"状态、版本或保护条件不允许本次操作，请刷新核对。":r.status===403?"当前账号无平台管理权限。":"配置未保存，请刷新后重试。");const value=(await r.json()).data,parsed=tenant?parsePlatformTenant(value):parsePlatformCase(value);if(!parsed||parsed.id!==id||parsed.version!==version)throw new WebsiteFeedbackError("配置回执不完整，请刷新核对。");await load();return true;}catch(e){setData(null);setConfirmed({});setMessage(websiteFeedbackMessage(e));return false;}finally{setBusy(false);}}
 async function configure(e:FormEvent<HTMLFormElement>,t:PlatformTenantView){e.preventDefault();if(busy)return;const form=new FormData(e.currentTarget);if(form.get("confirmed")!=="on")return;await save(`/api/admin/platform-operations/tenants/${t.id}`,{version:t.version,status:form.get("status"),plan:form.get("plan"),confirmed:true},t.id,t.version+1,true);}
 async function create(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const form=e.currentTarget,v=new FormData(form);if(v.get("confirmed")!=="on")return;const id=crypto.randomUUID();if(await save("/api/admin/platform-operations/support-cases",{id,tenantId:v.get("tenantId"),category:v.get("category"),priority:v.get("priority"),confirmed:true},id,1))form.reset();}
 function advance(c:PlatformCase){return save(`/api/admin/platform-operations/support-cases/${c.id}/state`,{version:c.version,status:c.status==="OPEN"?"IN_PROGRESS":"CLOSED",confirmed:true},c.id,c.version+1);}
 return <div className={styles.page}><header data-page-hero className={styles.header}><h1>平台运营</h1><p>查看匿名数量，维护机构服务状态、套餐计划与支持事项。套餐计划不会自动购买资源或产生收费。</p></header><section className={styles.section} aria-busy={busy}><div className={styles.sectionHeader}><h2>运营概览</h2><button className={styles.secondaryButton} disabled={busy} onClick={()=>void load()}>刷新平台资料</button></div><p role="status" className={styles.feedback}>{message}</p>{data&&<><p>机构 {data.totals.tenants} · 已启用 {data.totals.activeTenants} · 在用校区 {data.totals.campuses} · 已配置老师席位 {data.totals.staffSeats} · 待完成支持事项 {data.totals.openCases}</p><p>费用和云资源成本尚无计费来源，暂不统计。</p><p>更新：{new Date(data.asOf).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}</p></>}</section>{data&&<><section className={styles.section}><h2>机构配置</h2><div className={styles.records}>{data.tenants.map(t=><article key={t.id} className={`${styles.record} ${styles.stackedRecord}`} data-platform-tenant={t.id}><h3>{t.alias}{t.isControlTenant?" · 平台控制机构":""}</h3><p>在用校区 {t.campuses} · 已配置老师席位 {t.staffSeats} · 配置版本 {t.version}</p><form className={styles.form} onSubmit={e=>void configure(e,t)}><label>机构服务状态<select aria-label="机构服务状态" name="status" defaultValue={t.status==="OTHER"?"ACTIVE":t.status} disabled={t.status==="OTHER"||t.isControlTenant}><option value="ACTIVE">已启用</option><option value="SUSPENDED">已停用</option></select>{t.isControlTenant&&<input type="hidden" name="status" value="ACTIVE"/>}</label><label>套餐计划<select aria-label="套餐计划" name="plan" defaultValue={t.plan??"BASIC"}>{Object.entries(PLATFORM_PLANS).map(([key,p])=><option key={key} value={key}>{p.label} · {p.staffSeatLimit}席位 / {p.storageLimitGb}GB计划</option>)}</select></label><label><input name="confirmed" type="checkbox" required/>已核对机构和服务状态的影响</label><button className={styles.primaryButton} disabled={busy||t.status==="OTHER"}>保存配置</button></form><details><summary>查看配置历史</summary><ol>{t.history.map(h=><li key={h.version}>版本 {h.version} · 保存机构配置 · {new Date(h.occurredAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}</li>)}</ol></details></article>)}</div></section><section className={styles.section}><h2>平台支持事项</h2><form className={styles.form} onSubmit={e=>void create(e)}><label>机构<select aria-label="机构" name="tenantId" required>{data.tenants.map(t=><option key={t.id} value={t.id}>{t.alias}</option>)}</select></label><label>类别<select aria-label="类别" name="category">{Object.entries(PLATFORM_CASE_CATEGORIES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>优先级<select aria-label="优先级" name="priority"><option value="NORMAL">普通</option><option value="HIGH">较高</option></select></label><label><input type="checkbox" name="confirmed" required/>已核对机构及事项</label><button className={styles.primaryButton} disabled={busy}>登记支持事项</button></form><div className={styles.records}>{data.supportCases.map(c=><article key={c.id} className={`${styles.record} ${styles.stackedRecord}`} data-platform-case={c.id}><h3>{data.tenants.find(t=>t.id===c.tenantId)?.alias} · {PLATFORM_CASE_CATEGORIES[c.category]}</h3><p>{PLATFORM_CASE_STATES[c.status]} · {c.priority==="HIGH"?"较高优先级":"普通优先级"} · 版本 {c.version}</p>{c.status!=="CLOSED"&&<><label><input type="checkbox" checked={confirmed[c.id]??false} onChange={e=>setConfirmed(v=>({...v,[c.id]:e.target.checked}))}/>已人工核对本次处理</label><div className={styles.actions}><button className={styles.secondaryButton} disabled={busy||!confirmed[c.id]} onClick={()=>void advance(c)}>{c.status==="OPEN"?"受理事项":"记录已完成"}</button></div></>}<details><summary>查看 {c.history.length} 条处理记录</summary><ol>{c.history.map(h=><li key={h.version}>版本 {h.version} · {h.action==="SUPPORT_CREATED"?"已登记":h.action==="SUPPORT_ACCEPTED"?"已受理":"已完成"}</li>)}</ol></details></article>)}{!data.supportCases.length&&<p>暂无支持事项。</p>}</div></section></>}</div>;
}
