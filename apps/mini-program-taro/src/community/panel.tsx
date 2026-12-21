import adminScene from "../assets/tongxin-reading.png";
import { MiniPeopleSearch } from "../directory/people-search";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { Button, Image, Input, Picker, Switch, Text, Textarea, View } from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession, type inviteSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { selectedCampus, setSelectedCampus } from "../campus/current-campus";
import { communityId } from "./client";
import {
  parseCommunityPayload,
  type ManagedCommunity,
  type ManagedReview,
  type ManagedTeacher,
} from "../../../../packages/contracts/src/website-community";
const labels = { SUBMITTED: "待审核", APPROVED: "已通过", REJECTED: "已退回", WITHDRAWN: "已撤回" };
const blank = { name: "", education: "", position: "", specialties: "" };
type PhotoSelection = {
  session: typeof inviteSession.snapshot;
  campus: ReturnType<typeof selectedCampus>;
  panelCampus: string;
  page: ReturnType<typeof Taro.getCurrentPages>[number];
  choosing: boolean;
  resume?: () => void;
};
function visiblePage() {
  const pages = Taro.getCurrentPages();
  return pages[pages.length - 1];
}
export function CommunityPanel({ admin = false }: { admin?: boolean }) {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<ManagedCommunity | null>(null),
    [message, setMessage] = useState("正在读取…"),
    [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(true);
  const [campus, setCampus] = useState(""),
    [mode, setMode] = useState<"teachers" | "reviews" | "overview">(admin ? "overview" : "reviews");
  const [teacher, setTeacher] = useState<ManagedTeacher | null>(null),
    [fields, setFields] = useState(blank),
    [published, setPublished] = useState(false);
  const [review, setReview] = useState<ManagedReview | null>(null),
    [body, setBody] = useState(""),
    [rating, setRating] = useState(5),
    [consent, setConsent] = useState(false),
    [note, setNote] = useState("");
  const mounted = useRef(false),
    loading = useRef(false),
    shown = useRef(false);
  const active = useRef(false),
    photoSelection = useRef<PhotoSelection | null>(null),
    visibleCampus = useRef(campus);
  visibleCampus.current = campus;
  const base = admin ? "/admin/community" : "/parent/community";
  function ownsPhoto(selection: PhotoSelection) {
    const session = inviteSession.snapshot;
    return mounted.current && photoSelection.current === selection &&
      visiblePage() === selection.page &&
      visibleCampus.current === selection.panelCampus && selectedCampus() === selection.campus &&
      session === selection.session && hasRoleAccess(session, "ADMIN");
  }
  function discardPhoto() {
    const selection = photoSelection.current;
    photoSelection.current = null;
    selection?.resume?.();
    if (mounted.current) setBusy(false);
  }
  async function load() {
    if (loading.current) return;
    loading.current = true;
    setReading(true);
    setData(null);
    try {
      const identity = await inviteSession.restore();
      if (!mounted.current) return;
      if (!hasRoleAccess(identity, admin ? "ADMIN" : "PARENT")) {
        setData(null);
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const result = await inviteSession.getAuthenticated(base),
        projected = parseCommunityPayload(result, admin ? "admin" : "parent");
      if (!projected) throw new Error("资料响应不正确。");
      if (mounted.current && identity === inviteSession.snapshot) {
        setData(projected);
        setCampus(c => projected.campuses.some(item => item.id === c) ? c :
          projected.campuses.find(item => item.id === selectedCampus())?.id ?? projected.campuses[0]?.id ?? "");
        setMessage("");
        return true;
      }
    } catch (e) {
      if (mounted.current) setMessage(e instanceof Error ? e.message : "暂时无法读取，请重试。");
    } finally {
      loading.current = false;
      if (mounted.current) setReading(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      active.current = false;
      discardPhoto();
    };
  }, []);
  useDidShow(() => {
    active.current = true;
    const selection = photoSelection.current;
    if (selection && ownsPhoto(selection)) {
      selection.resume?.();
      return;
    }
    if (selection) discardPhoto();
    if (shown.current) void load();
    shown.current = true;
  });
  useDidHide(() => {
    active.current = false;
    const selection = photoSelection.current;
    if (selection && (!selection.choosing || visiblePage() !== selection.page))
      discardPhoto();
  });
  useUnload(() => {
    active.current = false;
    discardPhoto();
  });
  async function action(path: string, value: unknown) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      await inviteSession.postAuthenticated(base + path, value);
      const loaded = await load();
      if (mounted.current) setMessage(loaded ? "已保存。" : "已保存，请重新读取最新列表。");
      return true;
    } catch (e) {
      if (mounted.current)
        setMessage(
          typeof e === "object" && e !== null && "statusCode" in e && e.statusCode === 409
            ? "内容已更新，请重新读取后再操作。"
            : e instanceof Error
              ? e.message
              : "保存失败，请重试。",
        );
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function saveTeacher() {
    const id = teacher?.id ?? (await communityId());
    if (
      await action("/teachers/" + id, {
        ...fields,
        campus_id: teacher?.campus_id ?? campus,
        status: published ? "PUBLISHED" : "DRAFT",
        version: teacher?.version ?? 0,
      })
    ) {
      setTeacher(null);
      setFields(blank);
      setPublished(false);
    }
  }
  async function saveReview() {
    const prior = review ?? data?.reviews.find((r) => r.campus_id === campus),
      id = prior?.id ?? (await communityId());
    if (
      await action("/reviews/" + id, {
        body: body.trim().normalize("NFC"),
        rating,
        consent,
        version: prior?.version ?? 0,
        campus_id: prior?.campus_id ?? campus,
      })
    ) {
      setReview(null);
      setBody("");
      setConsent(false);
    }
  }
  async function upload(row: ManagedTeacher) {
    if (busy || photoSelection.current) return;
    const session = inviteSession.snapshot, page = visiblePage();
    if (!mounted.current || !active.current || loading.current || !page ||
        !hasRoleAccess(session, "ADMIN") || row.campus_id !== visibleCampus.current) return;
    const selection: PhotoSelection = {
      session, page, campus: selectedCampus(), panelCampus: visibleCampus.current, choosing: true,
    };
    photoSelection.current = selection;
    setBusy(true);
    try {
      const choice = await Taro.chooseMessageFile({
        count: 1,
        type: "all",
      }).catch(() => undefined),
      file = choice?.tempFiles[0];
      selection.choosing = false;
      if (!ownsPhoto(selection)) return;
      if (!active.current) await new Promise<void>((resolve) => { selection.resume = resolve; });
      if (!ownsPhoto(selection) || !active.current || !file) return;
      if (file.size > 3145728) {
        setMessage("请选择不超过 3 MB 的 PNG 照片。");
        return;
      }
      const bytes = await new Promise<ArrayBuffer>((resolve, reject) =>
        Taro.getFileSystemManager().readFile({
          filePath: file.path,
          success: (result) => {
            if (typeof result.data === "string") reject(new Error("照片读取失败。"));
            else resolve(result.data);
          },
          fail: () => reject(new Error("照片读取失败，请重试。")),
        }),
      );
      if (!ownsPhoto(selection) || !active.current) return;
      await inviteSession.postPhotoAuthenticated(
        base + "/teachers/" + row.id + "/photo",
        bytes,
        row.version,
      );
      if (!ownsPhoto(selection) || !active.current) return;
      const projected = parseCommunityPayload(await inviteSession.getAuthenticated(base), "admin");
      if (!projected) throw new Error("资料响应不正确。");
      if (!ownsPhoto(selection) || !active.current) return;
      setData(projected);
      setTeacher(null);
      setFields(blank);
      setMessage("照片已保存。");
    } catch (e) {
      if (ownsPhoto(selection) && active.current)
        setMessage(e instanceof Error ? e.message : "照片未能保存，请重试。");
    } finally {
      if (photoSelection.current === selection) discardPhoto();
    }
  }
  async function archiveTeacher(row: ManagedTeacher) {
    const { confirm } = await Taro.showModal({ title: "删除教师展示资料", content: "删除后从公开页面撤下。资料可以重新编辑和发布。" });
    if (!confirm) return;
    await action("/teachers/" + row.id, {
      name: row.name, education: row.education, position: row.position, specialties: row.specialties,
      campus_id: row.campus_id, version: row.version, status: "ARCHIVED",
    });
  }
  async function decide(row: ManagedReview, status: "APPROVED" | "REJECTED", featured: boolean) {
    await action("/reviews/" + row.id, {
      status,
      featured,
      note: note.trim().normalize("NFC"),
      version: row.version,
    });
  }
  const campusReviews = data?.reviews.filter(row => row.campus_id === campus) ?? [];
  const pending = campusReviews.filter(row => row.status === "SUBMITTED");
  const reviewSummary = reading ? "正在读取家长评价…"
    : !data ? "待审核数量未能确认，请重新读取。"
    : !campus ? "暂无可管理校区"
    : pending.length ? pending.length + " 条家长评价待审核" : "本校区暂无待审核的家长评价";
  return (
    <View className={admin && mode !== "overview" ? "community-mini campus-form-open" : "community-mini"}>
      <View className="mini-home-header mini-home-brand-header">
        {inviteSession.brand?.logo ?
          <Image className="campus-brand" src={inviteSession.brand.logo} mode="aspectFit" ariaLabel={inviteSession.brand.name} /> :
          <Text>{inviteSession.brand?.name}</Text>}
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>返回首页</Button>
      </View>
      {admin && inviteSession.organization?.license?.status === "ACTIVE" &&
        typeof inviteSession.organization.license.remainingDays === "number" && inviteSession.organization.license.remainingDays <= 30 &&
        <Text>授权还剩 {inviteSession.organization.license.remainingDays} 天，请及时续期。</Text>}
      {data && data.campuses.length > 1 ? (
          <Picker
            mode="selector"
            range={data.campuses.map((c) => c.name)}
            value={Math.max(
              0,
              data.campuses.findIndex((c) => c.id === campus),
            )}
            disabled={busy || !!teacher || !!review}
            onChange={(e) => {
              setCampus(data.campuses[Number(e.detail.value)]?.id ?? "");
              setFields(blank);
              setPublished(false);
              setNote("");
              setBody("");
              setConsent(false);
              setRating(5);
            }}
          >
            <View className="mini-field">
              所属校区：{data.campuses.find((c) => c.id === campus)?.name ?? "暂无可管理校区"} ▼
            </View>
          </Picker>
      ) : null}
      {admin && data && <MiniPeopleSearch role="ADMIN" />}
      {admin ? (
        <View className="campus-today">
          <View>
            <Text className="campus-name">{data?.campuses.find(c => c.id === campus)?.name ?? inviteSession.organization?.selected?.name}</Text>
            <Text className="mini-title">校区管理工作台</Text>
            <Text className="campus-summary" aria-live="polite">{reviewSummary}</Text>
          </View>
          {inviteSession.brand?.original && <Image className="campus-scene" src={adminScene} mode="aspectFit" aria-hidden/>}
        </View>
      ) : <Text className="mini-title">我的评价</Text>}
      {admin && <View className="campus-shortcuts">
        <Button className="mini-primary" disabled={busy || !data || !campus} onClick={() => setMode("reviews")}>家长评价审核</Button>
        <Button onClick={()=>void Taro.navigateTo({url:"/pages/admin/classes/index"})}>班级清单</Button>
        <Button disabled={busy || !data || !campus} onClick={() => {
          if (!data?.campuses.some(item => item.id === campus)) return;
          try {
            setSelectedCampus(campus);
            void Taro.navigateTo({ url: "/trail/index" });
          } catch { setMessage("未能选择校区，请重试。"); }
        }}>今日成长轨迹</Button>
      </View>}
      {message && <Text className="mini-status" aria-live="polite">{message}</Text>}
      <View className="campus-tools">
        {admin && data && <Button size="mini" disabled={busy || !campus} onClick={() => setMode("teachers")}>教师团队</Button>}
        {admin && mode !== "overview" && <Button size="mini" disabled={busy} onClick={() => setMode("overview")}>收起</Button>}
        <Button className="mini-refresh-button" size="mini" disabled={busy || reading} onClick={() => void load()}>重新读取</Button>
      </View>
      {!data || mode === "overview" || !campus ? null : (
        <>
          {admin && mode === "teachers" ? (
            <>
              <Text className="mini-section-title">
                {teacher ? "编辑老师资料" : "新增老师资料"}
              </Text>
              {(["name", "education", "position", "specialties"] as const).map((key, i) => (
                <View key={key}>
                  <Text>{["姓名", "学历", "职位", "专长"][i]}</Text>
                  <Input
                    className="mini-field"
                    ariaLabel={["姓名", "学历", "职位", "专长"][i]}
                    maxlength={key === "specialties" ? 240 : key === "name" ? 60 : 80}
                    value={fields[key]}
                    disabled={busy}
                    onInput={(e) => setFields((v) => ({ ...v, [key]: e.detail.value }))}
                  />
                </View>
              ))}
              <View className="mini-switch">
                <Text>公开展示</Text>
                <Switch
                  checked={published}
                  disabled={busy}
                  color="#1c7039"
                  onChange={(e) => setPublished(e.detail.value)}
                />
              </View>
              <Button
                className="mini-primary"
                disabled={busy || !campus || Object.values(fields).some((v) => !v.trim())}
                onClick={() => void saveTeacher().catch((e) => setMessage(e.message))}
              >
                保存老师资料
              </Button>
              {teacher ? (
                <Button
                  disabled={busy}
                  onClick={() => {
                    setTeacher(null);
                    setFields(blank);
                    setPublished(false);
                  }}
                >
                  取消编辑
                </Button>
              ) : null}
              {data.teachers.filter(row => row.campus_id === campus).map((row) => (
                <View className="mini-community-row" key={row.id}>
                  <Text className="mini-section-title">{row.name}</Text>
                  <Text>
                    {row.education} · {row.position}
                  </Text>
                  <Text>专长：{row.specialties}</Text>
                  <Text>{row.status === "PUBLISHED" ? "公开展示中" : row.status === "ARCHIVED" ? "已归档" : "未公开"}</Text>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setTeacher(row);
                      setFields({
                        name: row.name,
                        education: row.education,
                        position: row.position,
                        specialties: row.specialties,
                      });
                      setCampus(row.campus_id);
                      setPublished(row.status === "PUBLISHED");
                    }}
                  >
                    编辑资料
                  </Button>
                  <Button disabled={busy} onClick={() => void upload(row)}>
                    从微信聊天选PNG
                  </Button>
                  <Text>支持 PNG 图片或文件，最大 3 MB。</Text>
                  {row.status !== "ARCHIVED" && <Button className="mini-danger" disabled={busy} onClick={() => void archiveTeacher(row)}>删除资料</Button>}
                </View>
              ))}
            </>
          ) : !admin ? (
            <>
              <Text className="mini-section-title">分享你的评价</Text>
              <Text>
                请勿填写孩子姓名、联系方式等私人信息。审核后以“家长”匿名展示，也可随时撤回。
              </Text>
              <Textarea
                className="mini-field mini-textarea"
                ariaLabel="评价内容"
                maxlength={600}
                value={body}
                disabled={busy}
                onInput={(e) => setBody(e.detail.value)}
                placeholder="填写你的真实体验"
              />
              <Picker
                mode="selector"
                range={["1 分", "2 分", "3 分", "4 分", "5 分"]}
                value={rating - 1}
                disabled={busy}
                onChange={(e) => setRating(Number(e.detail.value) + 1)}
              >
                <View className="mini-field">评分：{rating} 分 ▼</View>
              </Picker>
              <View className="mini-switch">
                <Switch
                  checked={consent}
                  color="#1c7039"
                  disabled={busy}
                  onChange={(e) => setConsent(e.detail.value)}
                />
                <Text>我同意将本条评价交由机构审核，并在审核通过后匿名公开展示。</Text>
              </View>
              <Button
                className="mini-primary"
                disabled={busy || !campus || !body.trim() || !consent}
                onClick={() => void saveReview().catch((e) => setMessage(e.message))}
              >
                提交评价
              </Button>
              {campusReviews.map((row) => (
                <View className="mini-community-row" key={row.id}>
                  <Text>{row.body}</Text>
                  <Text>
                    {row.rating} 分 · {labels[row.status]}
                    {row.featured ? " · 首页展示中" : ""}
                  </Text>
                  {row.review_note ? <Text>审核说明：{row.review_note}</Text> : null}
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setReview(row);
                      setCampus(row.campus_id);
                      setBody(row.body);
                      setRating(row.rating);
                      setConsent(false);
                    }}
                  >
                    修改评价
                  </Button>
                  {row.status !== "WITHDRAWN" ? (
                    <Button className="mini-danger"
                      disabled={busy}
                      onClick={() =>
                        void action("/reviews/" + row.id + "/withdraw", { version: row.version })
                      }
                    >
                      撤回评价
                    </Button>
                  ) : null}
                </View>
              ))}
              {!campusReviews.length ? <Text>你还没有提交评价。</Text> : null}
            </>
          ) : (
            <>
              <Text>通过审核和是否在首页展示可以分别决定，不能改写家长原文。</Text>
              <Input
                className="mini-field"
                ariaLabel="审核说明"
                value={note}
                maxlength={300}
                onInput={(e) => setNote(e.detail.value)}
                placeholder="审核说明（选填）"
              />
              {[...pending, ...campusReviews.filter(row => row.status !== "SUBMITTED")].map((row) => (
                <View className="mini-community-row" key={row.id}>
                  <Text>{row.body}</Text>
                  <Text>
                    {row.rating} 分 · {labels[row.status]}
                    {row.featured ? " · 首页展示中" : ""}
                  </Text>
                  <Button className="mini-primary"
                    disabled={busy || row.status === "WITHDRAWN"}
                    onClick={() => void decide(row, "APPROVED", false)}
                  >
                    通过，不在首页展示
                  </Button>
                  <Button
                    className="mini-primary"
                    disabled={busy || row.status === "WITHDRAWN"}
                    onClick={() => void decide(row, "APPROVED", true)}
                  >
                    通过并在首页展示
                  </Button>
                  <Button
                    disabled={busy || row.status === "WITHDRAWN"}
                    onClick={() => void decide(row, "REJECTED", false)}
                  >
                    退回评价
                  </Button>
                </View>
              ))}
              {!campusReviews.length ? <Text>暂无家长评价。</Text> : null}
            </>
          )}
        </>
      )}
      {admin && <>
        <Text id="campus-menu" className="mini-section-title">常用工作</Text>
        <View className="campus-shortcuts">
          <Button onClick={() => void Taro.navigateTo({ url: "/pages/admin/campus-people/index" })}>校区名单与账号管理</Button>
          {admin && data ? <>
          <Button onClick={()=>void Taro.navigateTo({url:"/pages/admin/operations/index"})}>管理与复核</Button>
          <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/supplies/index"})}>物资申请审核</Button>
          <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/staff-credentials/index"})}>资格证管理</Button>
        <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/campus-files/index?folder=guides"})}>校区管理规范</Button>
        <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/campus-files/index?folder=resources"})}>校区资源</Button>
        <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/learning/index"})}>学习辅助</Button>
          <Button onClick={() => void Taro.navigateTo({url:"/pages/admin/audit/index"})}>审计日志</Button></> : null}
          <Button onClick={()=>void Taro.reLaunch({url:"/pages/organization/index"})}>授权码管理</Button>
        </View>
      </>}
      {admin ? (
        <Button onClick={() => void Taro.navigateTo({ url: "/pages/usage-guide/index" })}>使用指导</Button>
      ) : null}
      {admin ? <>
        <View className="mini-dock-space"/>
        <View className="mini-dock">
          <Button className="dock-active" onClick={()=>void Taro.pageScrollTo({scrollTop:0,duration:0})}><View aria-hidden className="mini-glyph glyph-home"/>工作台</Button>
          {data && <Button ariaLabel="运营统计" onClick={()=>void Taro.navigateTo({url:"/pages/admin/statistics/index"})}><View aria-hidden className="mini-glyph glyph-doc"/>统计</Button>}
          <Button onClick={()=>void Taro.pageScrollTo({selector:"#campus-menu",duration:0})}><View aria-hidden className="mini-glyph glyph-more"/>全部</Button>
          <Button ariaLabel="我的账号" onClick={()=>void Taro.navigateTo({url:"/pages/account/index"})}><View aria-hidden className="mini-glyph glyph-user"/>我的</Button>
        </View>
      </> : <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>我的账号</Button>}
    </View>
  );
}
