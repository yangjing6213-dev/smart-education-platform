import { Button, Image, Text, View } from "@tarojs/components";
import Taro, { useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { readCarePhoto, validCareImage, type StaffCareRecord, type ParentCareRecord } from "../care-record/care-record";
import { useOrganizationPageSession } from "../auth/runtime-session";

// Re-encode pixels only. Never send the original file, path or camera metadata.
export async function chooseCarePhoto(source: "camera" | "album") {
  const result = await Taro.chooseMedia({
    count: 1, mediaType: ["image"], sourceType: [source], sizeType:["compressed"],
  });
  const file = result.tempFiles[0];
  if (!file || file.size > 12 * 1024 * 1024) throw Error();
  const canvas = await new Promise<Taro.Canvas>((resolve, reject) => {
    Taro.createSelectorQuery().select("#care-photo-canvas").fields({ node:true }, data => {
      if (data?.node) resolve(data.node);
      else reject(Error());
    }).exec();
  });
  const image = canvas.createImage();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(Error());
    image.src = file.tempFilePath;
  });
  if (!image.width || !image.height) throw Error();
  try {
    for (const side of [960, 720, 512, 360]) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d") as CanvasRenderingContext2D;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image as unknown as CanvasImageSource, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84,0.66,0.48]) {
        const encoded = canvas.toDataURL("image/jpeg", quality).replace(/^data:image\/jpeg;base64,/u,"");
        if (validCareImage(encoded)) return encoded;
      }
    }
    throw Error();
  } finally {
    canvas.width = canvas.height = 1;
  }
}

export function CarePhoto({record,role,onDecoded}: {
  record: StaffCareRecord | ParentCareRecord;
  role: "staff" | "parent";
  onDecoded?: (ready: boolean) => void;
}) {
  const session = useOrganizationPageSession();
  const [photo, setPhoto] = useState<{body: string; run: number}>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  function clear() {
    generation.current++;
    setBusy(false);
    setPhoto(undefined);
    onDecoded?.(false);
    setError(false);
  }
  useDidHide(clear);
  useEffect(() => () => { generation.current++; onDecoded?.(false); }, []);
  async function load() {
    if (photo) return clear();
    const run = ++generation.current;
    setBusy(true);
    setError(false);
    try {
      const result = await readCarePhoto(p => session.getAuthenticated(p), role, record);
      if (run === generation.current) setPhoto({body: result, run});
    } catch {
      if (run === generation.current) setError(true);
    } finally {
      if (run === generation.current) setBusy(false);
    }
  }
  return <View>
    <Button disabled={busy} onClick={() => void load()}>{photo ? "收起照片" : "查看成长照片"}</Button>
    {photo && <Image key={photo.run} mode="widthFix" style={{width:"100%"}} ariaLabel="成长照片"
      src={"data:image/jpeg;base64," + photo.body}
      onLoad={event => {
        if (photo.run !== generation.current) return;
        if (Number(event.detail.width) > 0 && Number(event.detail.height) > 0) onDecoded?.(true);
        else { clear(); setError(true); }
      }}
      onError={() => {
        if (photo.run === generation.current) { clear(); setError(true); }
      }} />}
    {error && <Text>照片暂时无法读取，请刷新记录后再试。</Text>}
  </View>;
}
