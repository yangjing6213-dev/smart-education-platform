"use client";
import {useEffect,useRef,useState} from "react";
import {parseCampusGalleryRow,parseCampusGalleryDraft,type CampusGalleryPhoto,type CampusGalleryRow} from "../../../../../../packages/contracts/src/campus-gallery";
import type {CampusMediaRow} from "../../../../../../packages/contracts/src/campus-content";
import {DEFAULT_CAMPUS_PHOTOS} from "../../../../../../packages/brand-assets/campus-dynamics";
import styles from "./content-panel.module.css";
const defaults:CampusGalleryPhoto[]=DEFAULT_CAMPUS_PHOTOS.map(([path,alt])=>({source:"preset",id:path.split("/").at(-1)!.replace(".webp",""),alt}));
const errorText=(status:number)=>status===401?"登录已失效，请重新登录。":status===403?"当前账号无权管理所选校区的首页动态。":status===409?"动态版本或素材已变化，请重新读取后核对。":status===400?"请核对照片及标题。":"首页动态暂时无法读取，请检查网络后重试。";
class GalleryFailure extends Error {}
export function GalleryPanel({media}:{media:readonly CampusMediaRow[]}){
  const [row,setRow]=useState<CampusGalleryRow|null>(null),[photos,setPhotos]=useState<CampusGalleryPhoto[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[message,setMessage]=useState(""),[confirmed,setConfirmed]=useState(false);
  const [legacyPresetsAllowed, setLegacyPresetsAllowed] = useState(false);
  const alive=useRef(false),flight=useRef<AbortController|null>(null);
  const available=media.filter(m=>m.mime.startsWith("image/")&&["PENDING","AVAILABLE","REFERENCED"].includes(m.state));
  const current=(a:AbortController)=>alive.current&&flight.current===a&&!a.signal.aborted;
  async function request(action:"load"|"save"|"PUBLISH"|"UNPUBLISH"){
    if(flight.current&&!flight.current.signal.aborted)return;
    const a=new AbortController();flight.current=a;setBusy(true);setMessage("");
    if(action==="load"){setReady(false);setRow(null);setPhotos([]);setLegacyPresetsAllowed(false);}
    const command=action==="PUBLISH"||action==="UNPUBLISH";
    try{
      const body=action==="save"?parseCampusGalleryDraft({version:row?.version??0,photos}):command?{version:row?.version,action,confirmed}:undefined;
      if(action!=="load"&&!body)throw new GalleryFailure("请为每张照片填写标题，照片不能重复。");
      const response=await fetch("/api/admin/content/gallery"+(command?"/command":""),{method:action==="load"?"GET":"POST",cache:"no-store",signal:a.signal,...(body?{headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});
      if(!response.ok){if([401,403,409].includes(response.status)&&current(a)){setReady(false);setRow(null);setPhotos([]);setLegacyPresetsAllowed(false);}throw new GalleryFailure(errorText(response.status));}
      const payload:unknown=await response.json();
      if(typeof payload!=="object"||payload===null||!("data" in payload))throw new GalleryFailure("首页动态响应未能核对，请重新读取。");
      const value=payload.data===null&&action==="load"?null:parseCampusGalleryRow(payload.data);
      if(value===undefined)throw new GalleryFailure("首页动态响应未能核对，请重新读取。");
      if(current(a)){
        const allowPresets = action === "load"
          ? "allowLegacyPresets" in payload && payload.allowLegacyPresets === true
          : legacyPresetsAllowed;
        const savedPhotos = value ? value.draft.photos : (allowPresets ? defaults : []);
        setLegacyPresetsAllowed(allowPresets);
        setRow(value);
        setPhotos(savedPhotos.filter(photo => allowPresets || photo.source === "media"));
        setReady(true);setDirty(false);setConfirmed(false);
        setMessage(action==="load"?"":action==="save"?"草稿已保存；公开照片尚未改变。":action==="PUBLISH"?"首页动态已发布。":"首页动态已撤下。");
      }
    }catch(e){if(current(a))setMessage(e instanceof GalleryFailure?e.message:errorText(503));}
    finally{if(flight.current===a){flight.current=null;if(alive.current)setBusy(false);}}
  }
  useEffect(()=>{alive.current=true;void request("load");return()=>{alive.current=false;flight.current?.abort();};},[]);
  function update(next:CampusGalleryPhoto[]){setPhotos(next);setDirty(true);setConfirmed(false);}
  const options=[...(legacyPresetsAllowed ? defaults : []),...available.map(m=>({source:"media" as const,id:m.id,alt:m.title}))].filter(p=>!photos.some(x=>x.source===p.source&&x.id===p.id));
  return <section className={styles.card} aria-labelledby="homepage-gallery-heading" data-homepage-gallery>
    <div className={styles.row}><h2 id="homepage-gallery-heading">{legacyPresetsAllowed ? "同芯学园动态" : "校区动态"} · 首页照片</h2><button type="button" disabled={busy} onClick={()=>void request("load")}>重新读取首页动态</button></div>
    <p>默认每3秒循环播放，副标题使用每张照片的标题。保存草稿后，核对并发布才会更新网站及小程序。当前仅管理所选校区。</p>
    {message?<p role="status">{message}</p>:null}
    {ready?<div className={styles.form}>
      <p>{row? "v"+row.version+" · "+(row.status==="PUBLISHED"?"已发布":row.status==="UNPUBLISHED"?"已撤下":"草稿"):legacyPresetsAllowed ? "尚未配置，官网使用负责人提供的五张照片。" : "尚未配置。请选择本校区的照片，保存并发布后将在首页展示。"}{row?.status==="PUBLISHED"&&row.publishedVersion!==row.version?" · 草稿有未发布修改":""}</p>
      <ol className={styles.list}>{photos.map((photo,i)=><li key={photo.source+photo.id} className={styles.card}>
        <label>第{i+1}张照片标题<input maxLength={160} value={photo.alt} disabled={busy} onChange={e=>update(photos.map((p,n)=>n===i?{...p,alt:e.target.value}:p))}/></label>
        <p>{photo.source==="preset"?"机构提供的照片":available.find(m=>m.id===photo.id)?.title??"素材暂不可用，请更换后发布"}</p>
        <div className={styles.actions}>
          <button type="button" disabled={busy||i===0} onClick={()=>{const next=[...photos];[next[i-1],next[i]]=[next[i]!,next[i-1]!];update(next);}}>上移第{i+1}张</button>
          <button type="button" disabled={busy||i===photos.length-1} onClick={()=>{const next=[...photos];[next[i+1],next[i]]=[next[i]!,next[i+1]!];update(next);}}>下移第{i+1}张</button>
          <button data-action-kind="danger" type="button" disabled={busy} onClick={()=>update(photos.filter((_,n)=>n!==i))}>移除第{i+1}张</button>
        </div>
      </li>)}</ol>
      <label>添加首页照片<select value="" disabled={busy||photos.length>=20} onChange={e=>{const chosen=options.find(p=>p.source+":"+p.id===e.target.value);if(chosen)update([...photos,{...chosen}]);}}><option value="">请选择照片（最多20张）</option>{options.map(p=><option key={p.source+p.id} value={p.source+":"+p.id}>{p.alt}</option>)}</select></label>
      <div className={styles.actions}><button data-action-kind="primary" type="button" disabled={busy||photos.some(p=>!p.alt.trim())} onClick={()=>void request("save")}>保存首页动态草稿</button></div>
      {row?<><label><input type="checkbox" checked={confirmed} disabled={busy||dirty} onChange={e=>setConfirmed(e.target.checked)}/>已核对照片、标题、顺序及公开展示许可</label><div className={styles.actions}>
        <button data-action-kind="primary" type="button" disabled={busy||dirty||!confirmed||!photos.length||row.status==="PUBLISHED"&&row.publishedVersion===row.version} onClick={()=>void request("PUBLISH")}>发布首页动态</button>
        <button data-action-kind="danger" type="button" disabled={busy||dirty||!confirmed||row.status!=="PUBLISHED"} onClick={()=>void request("UNPUBLISH")}>撤下首页动态</button>
      </div></>:null}
    </div>:busy?<p role="status">正在读取首页动态…</p>:null}
  </section>;
}
