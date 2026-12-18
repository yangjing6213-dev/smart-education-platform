"use client";

import { useEffect, useRef, useState } from "react";

async function compress(file: File) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size > 16 * 1024 * 1024) throw new Error();
  const image = new Image();
  const src = URL.createObjectURL(file);
  try {
    image.src = src;
    await image.decode();
    const edge = Math.max(image.naturalWidth, image.naturalHeight);
    if (!edge || image.naturalWidth * image.naturalHeight > 50000000) throw new Error();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    for (const size of [1280, 1024, 800, 640, 480, 320]) {
      const ratio = Math.min(1, size / edge);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84, 0.7, 0.56]) {
        const encoded = canvas.toDataURL("image/jpeg", quality);
        if (encoded.startsWith("data:image/jpeg;base64,") && encoded.length <= 61440 + 23) return encoded;
      }
    }
    throw new Error();
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function PhotoInput({ existing, button }: {existing:boolean; button:string}) {
  const album = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [version, setVersion] = useState(0);
  const [photo, setPhoto] = useState<string>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { revision.current++; }, []);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const request = ++revision.current;
    setNotice("");
    setBusy(true);
    setVersion(request);
    setPhoto(undefined);
    try {
      const next = await compress(file);
      if (request === revision.current) setPhoto(next);
    } catch {
      if (request === revision.current) setNotice("照片未添加。请换用 16 MB 以内的 JPG 或 PNG 照片。");
    } finally {
      if (request === revision.current) setBusy(false);
    }
  }

  return (
    <div role="group" aria-label="成长照片" style={{display:"grid",gap:12,marginBlock:16}}>
      <strong>成长照片（选填，限一张）</strong>
      <div style={{display:"flex", flexWrap:"wrap", gap:12}}>
        <input hidden style={{display:"none"}} type="file" ref={album} accept="image/*" aria-label="从相册选择照片"
          onChange={e=>void choose(e.currentTarget)} />
        <input hidden style={{display:"none"}} type="file" ref={camera} accept="image/*" capture="environment" aria-label="使用相机拍照"
          onChange={e=>void choose(e.currentTarget)} />
        <button type="button" className={button} disabled={busy} onClick={()=>album.current?.click()}>上传照片</button>
        <button type="button" className={button} disabled={busy} onClick={()=>camera.current?.click()}>拍照</button>
        {(photo || (existing && photo === undefined)) &&
          <button type="button" className={button} disabled={busy} onClick={()=>{setPhoto("");setNotice("");}}>移除照片</button>}
      </div>
      {busy && <span role="status">照片处理中…</span>}
      {notice && <span role="alert">{notice}</span>}
      {existing && !photo && <span>{photo === "" ? "保存后将移除原照片。" : "已附照片，未更换时保留原照片。"}</span>}
      {photo && <>

        <img src={photo} alt="待保存的成长照片" style={{maxWidth:"100%",maxHeight:280,borderRadius:12}}/>
        <label key={version} style={{display:"flex",alignItems:"center",gap:8}}>
          <input type="checkbox" name="photoPermission" required style={{width:20,height:20,flexShrink:0}}/>
          已获监护人授权，并确认照片只涉及当前孩子
        </label>
      </>}
      {busy && <input type="hidden" name="photoBusy" value="1"/>}
      {(photo || (existing && photo === "")) && <input type="hidden" name="photo" value={photo?.slice(23) ?? ""}/>}
    </div>
  );
}
