import { Button, Image, Text, Video, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useState } from "react";
import {
  trailDayLabel,
  type TrailBlock,
  type TrailMedia,
  type TrailNote,
} from "../../../../packages/contracts/src/growth-trail";
import type { TrailBoard } from "../../../../packages/contracts/src/growth-trail-client";
import { confirm, releaseDownload, type TrailSession } from "./files";

function Media({
  file,
  session,
  source,
}: {
  file: TrailMedia;
  session: TrailSession;
  source?: string;
}) {
  const [src, setSrc] = useState(source ?? ""),
    [retry, setRetry] = useState(0),
    [failed, setFailed] = useState(false);
  const video = file.type === "video";
  useEffect(() => {
    if (!retry && (source || video)) return;
    let active = true,
      temp = "";
    setFailed(false);
    void session
      .downloadTrailMedia(file.id)
      .then((path) => {
        if (!active) {
          releaseDownload(path);
          return;
        }
        temp = path;
        setSrc(path);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (temp) releaseDownload(temp);
    };
  }, [file.id, video, source, retry, session.downloadTrailMedia]);
  if (failed)
    return (
      <Button
        size="mini"
        onClick={() => {
          setSrc("");
          setRetry((n) => n + 1);
        }}
      >
        附件暂时无法打开，重新加载
      </Button>
    );
  if (!src) {
    if (video && !retry)
      return (
        <Button size="mini" className="journal-video" onClick={() => setRetry(1)}>
          ▶ 加载班级视频
        </Button>
      );
    return <View className="journal-muted">正在读取{video ? "视频" : "照片"}…</View>;
  }
  return video ? (
    <Video
      src={src}
      className="journal-video"
      objectFit="contain"
      controls
      onError={() => setFailed(true)}
    />
  ) : (
    <Image
      src={src}
      mode="widthFix"
      className="journal-image"
      showMenuByLongpress={false}
      onClick={() => void Taro.previewImage({ current: src, urls: [src], showmenu: false })}
      onError={() => setFailed(true)}
    />
  );
}

export function JournalContent({
  content,
  session,
  paths,
}: {
  content: TrailBlock[];
  session: TrailSession;
  paths?: Map<string, string>;
}) {
  return (
    <View className="journal-copy">
      {content.map((block, i) => {
        if (block.type === "text")
          return (
            <Text
              key={i}
              userSelect
              style={{
                fontWeight: block.bold ? 700 : 400,
                fontSize: (block.size ?? 17) + "px",
                color: block.color,
                backgroundColor: block.background,
              }}
            >
              {block.text}
            </Text>
          );
        if (block.type === "divider") return <View key={i} className="journal-divider" />;
        return (
          <Media key={block.id + i} file={block} session={session} source={paths?.get(block.id)} />
        );
      })}
    </View>
  );
}

export function JournalReader({
  board,
  note,
  session,
  busy,
  onEdit,
  item,
}: {
  board: TrailBoard;
  note: TrailNote;
  session: TrailSession;
  busy: boolean;
  onEdit: () => void;
  item: string;
}) {
  const author = board.role === "staff" && note.mine;
  return (
    <View className="journal-card">
      <View className="journal-title">{note.className}</View>
      <View className="journal-date">
        {trailDayLabel(note.day)}
        {note.version > 1 ? " · 已编辑" : ""}
      </View>
      <JournalContent content={note.content} session={session} />
      {author && !note.collection && (
        <View className="journal-row">
          <Button size="mini" disabled={busy} onClick={onEdit}>
            编辑{item}
          </Button>
          <Button
            size="mini"
            disabled={busy}
            onClick={async () => {
              if (await confirm("确认删除" + item + "？", item + "及其附件将从网站和小程序同时删除。", "删除"))
                void board.remove();
            }}
          >
            删除{item}
          </Button>
        </View>
      )}
      {board.role !== "admin" && (
        note.reported ? (
          <Text className="journal-muted">{author ? "收到举报，请核查" : "已举报"}</Text>
        ) : !note.mine && (
          <Button
            size="mini"
            disabled={busy}
            onClick={async () => {
              if (await confirm("举报内容", "确认向发布老师反馈该" + item + "？", "举报"))
                void board.interact("report", {});
            }}
          >
            举报
          </Button>
        )
      )}
    </View>
  );
}
