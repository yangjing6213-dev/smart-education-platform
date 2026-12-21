"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { TrailBlock } from "../../../../../../packages/contracts/src/growth-trail";
import { mediaPath, textStyle } from "./trail-dom";
import s from "./trail.module.css";

export function Sheet({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={s.sheet}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <header className={s.row}>
        <h2>{title}</h2>
        <button type="button" className={s.quiet} disabled={busy} aria-label="关闭" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

function PrivateMedia({ id, video, admin }: { id: string; video: boolean; admin: boolean }) {
  const [preview, setPreview] = useState(false),
    [failed, setFailed] = useState(false);
  const src = mediaPath(id, admin);
  if (failed)
    return (
      <p role="status">
        附件暂时无法显示。
        <button className={s.quiet} onClick={() => setFailed(false)}>
          重新加载
        </button>
      </p>
    );
  if (video)
    return (
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        aria-label="班级视频"
      />
    );
  return (
    <>
      <button
        type="button"
        className={s.photo}
        aria-label="查看原图"
        onClick={() => setPreview(true)}
      >
        <img loading="lazy" src={src} alt="班级照片" onError={() => setFailed(true)} />
      </button>
      {preview && (
        <Sheet title="班级照片" close={() => setPreview(false)}>
          <img src={src} alt="班级照片" />
        </Sheet>
      )}
    </>
  );
}

export function TrailContent({ blocks, admin = false }: { blocks: TrailBlock[]; admin?: boolean }) {
  return (
    <div className={s.content} data-trail-content>
      {blocks.map((block, i) =>
        block.type === "divider" ? (
          <hr key={i} />
        ) : block.type === "text" ? (
          <span key={i} style={textStyle(block)}>
            {block.text}
          </span>
        ) : (
          <PrivateMedia
            admin={admin}
            key={block.id + i}
            id={block.id}
            video={block.type === "video"}
          />
        ),
      )}
    </div>
  );
}
