"use client";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./trail-content";
import s from "./trail.module.css";

// Some devices can stop a recorder before the first encoded frame, leaving an audio-only file.
async function hasVideoFrame(file: File) {
  const player = document.createElement("video");
  player.preload = "metadata";
  player.muted = true;
  player.playsInline = true;
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<boolean>((resolve) => {
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 10000);
      player.onloadedmetadata = () => finish(player.videoWidth > 0 && player.videoHeight > 0);
      player.onerror = () => finish(false);
      player.src = url;
    });
  } finally {
    player.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

export function TrailCamera({
  kind,
  close,
  save,
}: {
  kind: "image" | "video";
  close: () => void;
  save: (file: File) => void;
}) {
  const preview = useRef<HTMLVideoElement>(null),
    recorder = useRef<MediaRecorder | null>(null);
  const [ready, setReady] = useState(false),
    [recording, setRecording] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true,
      stream: MediaStream | undefined;
    void (async () => {
      try {
        if (
          !navigator.mediaDevices?.getUserMedia ||
          (kind === "video" && typeof MediaRecorder === "undefined")
        )
          throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: kind === "video",
        });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        preview.current!.srcObject = stream;
        await preview.current!.play();
        if (active) setReady(true);
      } catch {
        if (active) setError("相机暂时不可用，请允许相机权限，或从设备选择文件。");
      }
    })();
    return () => {
      active = false;
      if (recorder.current) {
        recorder.current.onstop = null;
        if (recorder.current.state !== "inactive") recorder.current.stop();
      }
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [kind]);
  const capture = () => {
    const el = preview.current!;
    if (kind === "image") {
      const canvas = document.createElement("canvas");
      canvas.width = el.videoWidth;
      canvas.height = el.videoHeight;
      canvas.getContext("2d")?.drawImage(el, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (blob && preview.current) save(new File([blob], "班级照片.jpg", { type: blob.type }));
          else setError("拍照失败，请重试。");
        },
        "image/jpeg",
        0.94,
      );
      return;
    }
    if (recording) {
      setReady(false);
      recorder.current?.stop();
      return;
    }
    try {
      const mimeType = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm"].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      if (!mimeType) throw new Error();
      const current = new MediaRecorder(el.srcObject as MediaStream, { mimeType });
      const chunks: Blob[] = [];
      current.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      current.onstop = async () => {
        const type = mimeType.split(";")[0]!;
        const file = new File(chunks, "班级视频." + type.slice(6), { type });
        const valid = file.size > 0 && (await hasVideoFrame(file));
        if (!preview.current) return;
        if (valid) save(file);
        else {
          recorder.current = null;
          setRecording(false);
          setReady(true);
          setError("没有录到有效画面，请等待相机画面出现后重录，或从设备添加视频。");
        }
      };
      current.onerror = () => {
        current.onstop = null;
        setError("录制中断，请重新拍摄。");
      };
      setError("");
      current.start(1000);
      recorder.current = current;
      setRecording(true);
    } catch {
      setError("设备不支持直接录像。请用系统相机录制后添加视频。");
    }
  };
  return (
    <Sheet title={kind === "image" ? "拍照" : "录制视频"} close={close}>
      <video ref={preview} playsInline muted autoPlay />
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <button className={s.primary} disabled={!ready} onClick={capture}>
          {kind === "image" ? "拍照并插入" : recording ? "结束并插入" : "开始录制"}
        </button>
      )}
    </Sheet>
  );
}
