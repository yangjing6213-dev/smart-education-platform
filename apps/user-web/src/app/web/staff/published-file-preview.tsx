"use client";

import { useEffect, useRef, useState } from "react";
import { maxOfficePreviewBytes, officeFormat, previewOfficeText, readPreviewBytes } from "./office-preview";

type Props = {
  path: string;
  file: { fileName: string; mime: string; sizeBytes: number };
  className: string | undefined;
};

const inlineMimes = new Set(["application/pdf", "text/plain", "image/png", "image/jpeg", "image/webp", "image/gif"]);

export function PublishedFilePreview({ path, file, className }: Props) {
  const native = inlineMimes.has(file.mime);
  const office = officeFormat(file.fileName);
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const generation = useRef<AbortController | null>(null);
  useEffect(() => () => generation.current?.abort(), []);
  async function toggle() {
    generation.current?.abort();
    setOpened(!opened);
    if (opened) return;
    const controller = new AbortController();
    generation.current = controller;
    setText("");
    setError("");
    try {
      const response = await fetch(path, { credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal });
      if (!response.ok || !response.body) throw new Error("暂时无法读取文件，请刷新后重试。");
      const data = await readPreviewBytes(response.body, maxOfficePreviewBytes, controller.signal);
      const result = await previewOfficeText(data, file.fileName, controller.signal);
      if (!controller.signal.aborted) setText(result);
    } catch (cause) {
      if (!controller.signal.aborted) {
        const message = cause instanceof Error && /^[\u3400-\u9fff]/u.test(cause.message) ? cause.message : "无法预览此文档，可下载原件查看。";
        setError(message);
      }
    }
  }
  return <>
    <div className={className}>
      {native && <a href={path} target="_blank" rel="noopener noreferrer">在线查看</a>}
      {!native && office && file.sizeBytes <= maxOfficePreviewBytes &&
        <button type="button" aria-expanded={opened} onClick={toggle}>{opened ? "收起文本预览" : "在线查看文本"}</button>}
      <a href={path + "?download=1"} download={file.fileName}>下载文件</a>
    </div>
    {!native && (!office || file.sizeBytes > maxOfficePreviewBytes) &&
      <p>{office ? "文件较大，请下载原件查看。" : "此格式可下载后用对应应用打开。"}</p>}
    {opened && <section aria-label={file.fileName + " 文本预览"}>
      <p>文本预览仅显示正文，原件保留排版、图片和图表。</p>
      {text ? <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: "24rem", overflow: "auto" }}>{text}</pre> :
        <p role="status">{error || "正在读取文档…"}</p>}
    </section>}
  </>;
}
