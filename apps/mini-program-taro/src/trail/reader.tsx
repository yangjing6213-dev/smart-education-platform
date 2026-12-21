import { Button, Canvas, Image, Text, Textarea, Video, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { encodeTrailLinkQr } from "../../../../packages/contracts/src/credential-qr";
import {
  trailDayLabel,
  trailShareUrl,
  type TrailBlock,
  type TrailComment,
  type TrailMedia,
  type TrailNote,
} from "../../../../packages/contracts/src/growth-trail";
import type { TrailBoard } from "../../../../packages/contracts/src/growth-trail-client";
import { communityId } from "../community/client";
import { confirm, releaseDownload, type TrailSession } from "./files";
import { JournalIcon } from "./icons";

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
      onClick={() => void Taro.previewImage({ current: src, urls: [src] })}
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

function Share({ id, close }: { id: string; close: () => void }) {
  const url = trailShareUrl(id);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    Taro.nextTick(() => {
      if (!active) return;
      try {
        const matrix = encodeTrailLinkQr(url);
        const context = Taro.createCanvasContext("trail-share-code");
        context.setFillStyle("#ffffff");
        context.fillRect(0, 0, 225, 225);
        context.setFillStyle("#122e24");
        matrix.forEach((row, y) =>
          row.forEach((on, x) => {
            if (on) context.fillRect(x * 5, y * 5, 5, 5);
          }),
        );
        context.draw(false);
      } catch {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [url]);
  return (
    <View className="journal-share">
      <View className="journal-title">分享今日成长轨迹</View>
      {failed ? (
        <Text>二维码暂时无法显示，请复制链接。</Text>
      ) : (
        <Canvas
          canvasId="trail-share-code"
          id="trail-share-code"
          style={{ width: "225px", height: "225px", margin: "0 auto" }}
        />
      )}
      <Text className="journal-muted">
        仅本班获准的家长、任课老师和本校区机构管理员登录后可查看。
      </Text>
      <Text className="journal-url" userSelect>
        {url}
      </Text>
      <View className="journal-row">
        <Button
          size="mini"
          onClick={() =>
            void Taro.setClipboardData({ data: url }).catch(() =>
              Taro.showToast({ title: "请长按链接复制", icon: "none" }),
            )
          }
        >
          复制链接
        </Button>
        <Button size="mini" onClick={close}>
          收起
        </Button>
      </View>
    </View>
  );
}

function time(iso: string) {
  return new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(5, 16).replace("T", " ");
}
export function JournalReader({
  board,
  note,
  session,
  busy,
  dirty,
  onEdit,
}: {
  board: TrailBoard;
  note: TrailNote;
  session: TrailSession;
  busy: boolean;
  dirty: { current: boolean };
  onEdit: () => void;
}) {
  const [share, setShare] = useState(false),
    [text, setText] = useState(""),
    [focus, setFocus] = useState(false);
  const [reply, setReply] = useState<TrailComment | null>(null),
    [editing, setEditing] = useState<TrailComment | null>(null);
  const key = useRef(""),
    submitting = useRef(false);
  useEffect(() => {
    dirty.current = text !== (editing?.text ?? "");
    return () => { dirty.current = false; };
  }, [text, editing, dirty]);
  async function select(action: "edit" | "reply" | "cancel", c?: TrailComment) {
    if (action !== "cancel") {
      if ((action === "edit" ? editing : reply)?.id === c?.id) return focusComment();
      if (
        text !== (editing?.text ?? "") &&
        (action === "edit" || editing || reply) &&
        !(await confirm("切换评论？", "尚未发送的内容将被清空。", "放弃"))
      )
        return;
    }
    setEditing(action === "edit" ? c! : null);
    setReply(action === "reply" ? c! : null);
    key.current = "";
    if (action === "edit") setText(c!.text);
    else if (editing || reply || action === "cancel") setText("");
    if (action !== "cancel") focusComment();
  }
  function focusComment() {
    setFocus(true);
    void Taro.pageScrollTo({ selector: "#journal-comment", duration: 180 });
  }
  async function send() {
    if (!text.trim() || busy || submitting.current) return;
    submitting.current = true;
    try {
      if (!key.current) key.current = await communityId();
      const ok = await (editing
        ? board.interact("edit-comment", {
            commentId: editing.id,
            version: editing.version,
            text: text.trim(),
          })
        : board.interact("comment", {
            commentId: key.current,
            text: text.trim(),
            ...(reply ? { replyTo: reply.id } : {}),
          }));
      if (ok) {
        select("cancel");
        void Taro.showToast({ title: "已发送", icon: "success" });
      }
    } catch {
      void Taro.showToast({ title: "发送失败，请重试", icon: "none" });
    } finally {
      submitting.current = false;
    }
  }
  const like = (c?: TrailComment) => {
    const row = c ?? note;
    return (
      <Button
        size="mini"
        disabled={busy}
        ariaLabel={(row.liked ? "取消点赞" : "点赞") + (c ? "评论" : "笔记")}
        onClick={() =>
          void board.interact("like", { ...(c ? { commentId: c.id } : {}), liked: !row.liked })
        }
      >
        <JournalIcon name="like" />
        {row.liked ? "已赞" : c ? "赞" : "点赞"} {row.likeCount}
      </Button>
    );
  };
  function report(c?: TrailComment) {
    if ((c ?? note).reported)
      return <Text className="journal-muted">{note.mine ? "收到举报，请核查" : "已举报"}</Text>;
    if ((c ?? note).mine) return null;
    return (
      <Button
        size="mini"
        disabled={busy}
        onClick={async () => {
          if (await confirm("举报内容", "确认向发布老师反馈这条内容？", "举报"))
            void board.interact("report", c ? { commentId: c.id } : {});
        }}
      >
        举报
      </Button>
    );
  }
  const readOnly = board.role === "admin";
  return (
    <View className="journal-card">
      <View className="journal-title">{note.className}</View>
      <View className="journal-date">
        {trailDayLabel(note.day)}
        {note.version > 1 ? " · 已编辑" : ""}
      </View>
      <JournalContent content={note.content} session={session} />
      {readOnly ? (
        <Text className="journal-muted">
          点赞 {note.likeCount} · 评论 {note.commentCount}
        </Text>
      ) : (
        <>
          <View className="journal-row journal-social">
            {like()}
            <Button size="mini" onClick={focusComment}>
              <JournalIcon name="comment" />
              评论 {note.commentCount}
            </Button>
            <Button size="mini" onClick={() => setShare(!share)}>
              <JournalIcon name="share" />
              分享
            </Button>
          </View>
          {share && <Share id={note.id} close={() => setShare(false)} />}
          <View className="journal-row journal-secondary">
            {note.mine && (
              <>
                <Button
                  size="mini"
                  disabled={busy}
                  onClick={onEdit}
                >
                  编辑笔记
                </Button>
                <Button
                  size="mini"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await confirm(
                        "删除这篇笔记？",
                        "附件和评论将同时删除，分享链接也会失效。",
                        "删除",
                      )
                    )
                      void board.remove();
                  }}
                >
                  删除笔记
                </Button>
              </>
            )}
            {report()}
          </View>
        </>
      )}
      <View className="journal-title" id="journal-comment">
        班级评论 · {note.commentCount}
      </View>
      {!readOnly && (
        <>
          <View className="journal-muted">
            评论对本班和本校区机构管理员可见，请勿填写孩子全名或联系方式。
          </View>
          {(reply || editing) && (
            <View className="journal-row">
              <Text>{editing ? "编辑我的评论" : "回复 " + reply?.author}</Text>
              <Button size="mini" disabled={busy} onClick={() => void select("cancel")}>
                取消
              </Button>
            </View>
          )}
          <Textarea
            value={text}
            focus={focus}
            disabled={busy}
            onBlur={() => setFocus(false)}
            autoHeight
            maxlength={2000}
            placeholder="写下想和老师、家长分享的话…"
            className="journal-input"
            onInput={(e) => {
              setText(e.detail.value);
              key.current = "";
            }}
          />
          <Button disabled={busy || !text.trim()} onClick={() => void send()}>
            {editing ? "保存评论" : reply ? "发送回复" : "发表评论"}
          </Button>
        </>
      )}
      {note.comments.map((c) => (
        <View key={c.id} className="journal-comment">
          <View className="journal-byline">
            {c.author}
            {c.mine ? "（我）" : ""}
            {c.replyTo ? " 回复 " + c.replyLabel : ""}{" "}
            <Text className="journal-muted">
              {time(c.createdAt)}
              {c.version > 1 && !c.deleted ? " · 已编辑" : ""}
            </Text>
          </View>
          {c.replyTo && (
            <View className="journal-quote">
              {note.comments.find((x) => x.id === c.replyTo)?.text.slice(0, 90) || "原评论已删除"}
            </View>
          )}
          <Text userSelect>{c.deleted ? "评论已删除" : c.text}</Text>
          {readOnly && !c.deleted && <Text className="journal-muted">点赞 {c.likeCount}</Text>}
          {!readOnly && !c.deleted && (
            <View className="journal-row journal-secondary">
              {like(c)}
              <Button size="mini" disabled={busy} onClick={() => void select("reply", c)}>
                回复
              </Button>
              {c.mine && (
                <Button size="mini" disabled={busy} onClick={() => void select("edit", c)}>
                  编辑
                </Button>
              )}
              {(c.mine || (note.mine && c.reported)) && (
                <Button
                  size="mini"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      (await confirm("删除评论", "确定删除这条评论？", "删除")) &&
                      (await board.interact("remove-comment", {
                        commentId: c.id,
                        version: c.version,
                      })) &&
                      (reply?.id === c.id || editing?.id === c.id)
                    )
                      select("cancel");
                  }}
                >
                  删除
                </Button>
              )}
              {report(c)}
            </View>
          )}
        </View>
      ))}
      {note.moreComments && (
        <Button disabled={busy} onClick={() => void board.moreComments()}>
          加载更多评论
        </Button>
      )}
    </View>
  );
}
