"use client";
import {useEffect,useRef,useState} from "react";
import {parseCampusContentLinks,type CampusContentLinks,type CampusMediaRow} from "../../../../../../packages/contracts/src/campus-content";
import styles from "./content-panel.module.css";
class LinkFailure extends Error {}
const messageFor=(status:number)=>status===401?"登录已失效，请重新登录。":status===403?"当前账号没有所选校区的资料管理权限。":status===409?"资料版本或素材状态已变化，请重新读取后核对。":"引用暂时无法保存，请检查网络或刷新重试。";
export function ContentLinksPanel({media}:{media:readonly CampusMediaRow[]}){
  const [data,setData]=useState<CampusContentLinks|null>(null),[teacher,setTeacher]=useState(""),[library,setLibrary]=useState(""),[asset,setAsset]=useState(""),[attachments,setAttachments]=useState<string[]>([]),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const alive=useRef(false),flight=useRef<AbortController|null>(null);
  const target=data?.teachers.find(t=>t.id===teacher),guide=data?.libraries.find(l=>l.id===library);
  const available=media.filter(m=>["PENDING","AVAILABLE","REFERENCED"].includes(m.state));
  async function run(kind:"load"|"teacher"|"library"){
    if(flight.current&&!flight.current.signal.aborted)return;
    const a=new AbortController();flight.current=a;setBusy(true);setMessage("");
    const current=()=>alive.current&&flight.current===a&&!a.signal.aborted;
    try{
      if(kind!=="load"){
        const selected=kind==="teacher"?target:guide;
        if(!selected||!confirmed)throw new LinkFailure("请先选择资料并核对引用变化。");
        const body=kind==="teacher"?{version:selected.version,assetId:asset||null,confirmed:true}:{version:selected.version,assetIds:attachments,confirmed:true};
        const response=await fetch("/api/admin/content/"+(kind==="teacher"?"teachers/":"library/")+selected.id+"/link",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:a.signal,cache:"no-store"});
        if(!response.ok)throw new LinkFailure(messageFor(response.status));
      }
      const response=await fetch("/api/admin/content/links",{signal:a.signal,cache:"no-store"});
      if(!response.ok)throw new LinkFailure(messageFor(response.status));
      const payload:unknown=await response.json(),value=typeof payload==="object"&&payload!==null&&"data" in payload?parseCampusContentLinks(payload.data):undefined;
      if(!value)throw new LinkFailure("资料引用响应未能核对，请重新读取。");
      if(current()){setData(value);setTeacher("");setLibrary("");setAsset("");setAttachments([]);setConfirmed(false);setMessage(kind==="load"?"":"引用已保存。请重新读取素材列表查看最新引用。");}
    }catch(e){if(current()){setData(null);setTeacher("");setLibrary("");setAttachments([]);setConfirmed(false);setMessage(e instanceof LinkFailure?e.message:messageFor(503));}}
    finally{if(flight.current===a){flight.current=null;if(alive.current)setBusy(false);}}
  }
  useEffect(()=>{alive.current=true;void run("load");return()=>{alive.current=false;flight.current?.abort();};},[]);
  return <section className={styles.card} aria-labelledby="content-links-heading" data-content-links>
    <div className={styles.row}><h2 id="content-links-heading">教师照片与老师资料附件</h2><button type="button" disabled={busy} onClick={()=>void run("load")}>重新读取引用对象</button></div>
    <p>仅使用当前校区的素材。已发布资料更换引用后立即生效；解除素材照片引用会保留教师原上传照片。资料撤下后附件下载同步关闭。</p>
    {message?<p role="status">{message}</p>:null}
    {data?<div className={styles.form}>
      <label>教师介绍<select value={teacher} disabled={busy} onChange={e=>{const row=data.teachers.find(t=>t.id===e.target.value);setTeacher(row?.id??"");setAsset(row?.photoAssetId??"");setConfirmed(false);}}><option value="">请选择教师介绍</option>{data.teachers.map(t=><option value={t.id} key={t.id}>{t.name} · v{t.version} · {t.status==="PUBLISHED"?"已发布":"未公开"}</option>)}</select></label>
      {target?<><label>照片素材<select value={asset} disabled={busy} onChange={e=>{setAsset(e.target.value);setConfirmed(false);}}><option value="">使用原上传照片 / 解除素材引用</option>{available.filter(m=>m.mime==="image/png").map(m=><option key={m.id} value={m.id}>{m.title} · {m.state==="PENDING"?"待核对":"可用"}</option>)}</select></label><p>教师照片仅支持PNG。公开教师照片须先在素材列表核对通过。</p></>:null}
      <label>校区管理规范或教学资料<select value={library} disabled={busy} onChange={e=>{const row=data.libraries.find(l=>l.id===e.target.value);setLibrary(row?.id??"");setAttachments(row?.assetIds??[]);setConfirmed(false);}}><option value="">请选择资料</option>{data.libraries.map(l=><option value={l.id} key={l.id}>{l.title} · v{l.version} · {l.status==="PUBLISHED"?"已发布":"已撤回"}</option>)}</select></label>
      {guide?<fieldset disabled={busy}><legend>附件（最多8份）</legend>{available.map(m=><label key={m.id}><input type="checkbox" checked={attachments.includes(m.id)} disabled={!attachments.includes(m.id)&&attachments.length>=8} onChange={e=>{setAttachments(e.target.checked?[...attachments,m.id]:attachments.filter(id=>id!==m.id));setConfirmed(false);}}/>{m.title} · {m.mime} {m.state==="PENDING"?"（需先核对）":""}</label>)}</fieldset>:null}
      {target||guide?<><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>已核对所选对象、素材及公开/内部可见范围</label><div className={styles.actions}>
        {target?<button data-action-kind="primary" type="button" disabled={busy||!confirmed} onClick={()=>void run("teacher")}>保存教师照片引用</button>:null}
        {guide?<button data-action-kind="primary" type="button" disabled={busy||!confirmed} onClick={()=>void run("library")}>保存资料附件引用</button>:null}
      </div></>:null}
    </div>:busy?<p role="status">正在读取引用对象…</p>:null}
  </section>;
}
