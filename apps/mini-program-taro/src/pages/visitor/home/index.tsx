import { withPublicOrganization, type PublicProps } from "../../../organization/public-boundary";
import motto from "../../../assets/tongxin-motto.png";
import welcome from "../../../assets/tongxin-welcome.png";
import brandLogo from "../../../assets/brand-logo.png";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { Button, Image, Swiper, SwiperItem, Text, View } from "@tarojs/components";
import { useEffect,useRef, useState } from "react";
import { usePublicCampusActivities, usePublicCampusGallery, usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import {publicCampusContentUrl} from "../../../public/campus-content-client";
import { INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { loadPublicCommunity } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
import "./index.css";

const assetOrigin = __TARO_PUBLIC_ASSET_ORIGIN__.replace(/\/$/, "");
const campusScenes = [
  { src: assetOrigin + "/assets/tongxin/campus-hall.jpg", alt: "同芯学园走廊的餐食展示墙与阅读角" },
  { src: assetOrigin + "/assets/tongxin/campus-reception.jpg", alt: "同芯学园前台与图书陈列区" },
];

// The three interleaved highlights have the same ratio, so autoplay never shifts the page.
const photoSizes = {
  enrich: [912, 456], fun: [1216, 608], writing: [896, 448],
  escort: [960, 448], class: [960, 424], meal: [1008, 432],
} as const;
const topics = [
  { icon: "school", label: "放学接送", group: "escort" },
  { icon: "book", label: "课堂辅导", group: "class" },
  { icon: "meal", label: "营养用餐", group: "meal" },
  { icon: "sun", label: "护送上学", group: "escort" },
] as const;
const highlights = [
  { label: "培优训练", group: "enrich" },
  { label: "趣味小课堂", group: "fun" },
  { label: "书写作业", group: "writing" },
] as const;

function openAlbum(selected: number | null, revision: number) {
  const groups = selected === null ? highlights : [topics[selected]!];
  const [width, height] = photoSizes[groups[0]!.group];
  const ratio = height / width * 100 + "%";
  const photos = Array.from({ length: 10 }, (_, index) =>
    groups.map(({ group, label }) => ({
      src: assetOrigin + "/assets/day-photos-v2/" + group + "-" + String(index + 1).padStart(2, "0") + ".jpg",
      size: photoSizes[group],
      alt: label + "，第" + (index + 1) + "张",
    })),
  ).flat();
  return { selected, revision, ratio, photos, total: photos.length, position: 0, loaded: {} as Record<string, boolean> };
}

// Retry only failed sections. A carousel re-render must not restart the countdown.
function useHomeRetry(enabled: boolean, retry: () => void | Promise<void>) {
  const latest = useRef(retry);
  latest.current = retry;
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      try { await latest.current(); } finally { busy = false; }
    }, 10_000);
    return () => clearInterval(timer);
  }, [enabled]);
}

const go=(url:string)=>void Taro.navigateTo({url});
function VisitorHome({ organization, homeCampus = "" }: PublicProps = {}) {
  // The public boundary reserves this home for the original school.
  const [failedLogo, setFailedLogo] = useState("");
  const configuredLogo = organization?.brand.logo;
  const logo = configuredLogo && configuredLogo !== failedLogo ? configuredLogo : brandLogo;
  const [mottoFailed, setMottoFailed] = useState(false);
  const [community,setCommunity]=useState<PublicCommunity|null>(null),[error,setError]=useState(""),[visible,setVisible]=useState(true),[current,setCurrent]=useState(0);
  const {activities,error:activityError,loading:activityLoading,reload}=usePublicCampusActivities();
  const {gallery,error:galleryError,loading:galleryLoading,reload:reloadGallery}=usePublicCampusGallery();
  const { introductions, error: introError, campusNames } = usePublicCampusIntroductions(visible);
  const [album, setAlbum] = useState(() => openAlbum(null, 0));
  const { photos, position, revision } = album;
  function selectAlbum(index: number | null) {
    setAlbum(prev => openAlbum(index, prev.revision + 1));
  }
  function skipPhoto(src: string) {
    setAlbum(prev => {
      if (prev.revision !== revision) return prev;
      const index = prev.photos.findIndex(photo => photo.src === src);
      if (index < 0) return prev;
      const remaining = prev.photos.filter(photo => photo.src !== src);
      const next = prev.position - (index < prev.position ? 1 : 0);
      return { ...prev, photos: remaining, position: next < remaining.length ? next : 0 };
    });
  }
  const selected = campusNames.includes(homeCampus) ? homeCampus : "";
  const campusQuery = selected ? "?campus=" + encodeURIComponent(selected) : "";
  const consult = () => go("/pages/visitor/contact/index" + campusQuery);
  const [failedMedia, setFailedMedia] = useState<string[]>([]);
  const fail = (src: string) => setFailedMedia(previous => previous.includes(src) ? previous : [...previous, src]);
  const slides = gallery?.configured && gallery.status === "PUBLISHED"
    ? gallery.photos.filter(photo => photo.source === "media").map(photo => [
        publicCampusContentUrl("media/" + photo.id),
        photo.alt,
      ] as const).filter(([src]) => !failedMedia.includes(src))
    : [];
  const shown=slides.length?current%slides.length:0,alive=useRef(false),generation=useRef(0),wasHidden=useRef(false);
  async function load(){const request=++generation.current;try{const value=await loadPublicCommunity();if(alive.current&&request===generation.current){setCommunity(value);setError("");}}catch{if(alive.current&&request===generation.current){setCommunity(null);setError("家长评价暂时无法读取，稍后自动重试。");}}}
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{selectAlbum(null);setVisible(false);setFailedMedia([]);wasHidden.current=true;generation.current++;setCommunity(null);setError("");});
  useDidShow(()=>{setVisible(true);if(wasHidden.current&&alive.current){wasHidden.current=false;void load();}});
  useHomeRetry(visible && !!galleryError && !galleryLoading, reloadGallery);
  useHomeRetry(visible && !!activityError && !activityLoading, reload);
  useHomeRetry(visible && !!error, load);
  useHomeRetry(visible && failedMedia.length > 0, () => setFailedMedia([]));
  useHomeRetry(visible && photos.length < album.total, () => {
    setAlbum(prev => {
      if (prev.photos.length === prev.total) return prev;
      const active = prev.photos[prev.position]?.src;
      const restored = openAlbum(prev.selected, prev.revision + 1);
      restored.position = Math.max(0, restored.photos.findIndex(photo => photo.src === active));
      return restored;
    });
  });
  return <View className="page community-mini-home">
    <View className="mini-home-hero">
      <View className="day-heading">
        {mottoFailed ? (
          <><Text>做有温度的教育</Text>{" "}<Text>温暖孩子成长路</Text></>
        ) : (
          <Image className="day-motto" src={motto} mode="widthFix"
            ariaLabel="做有温度的教育，温暖孩子成长路" onError={() => setMottoFailed(true)} />
        )}
      </View>
      <View className="welcome-scene">
        <Image className="day-welcome" src={welcome} mode="widthFix" ariaLabel={INSTITUTION_INTRODUCTION}/>
        {failedLogo !== brandLogo && (
          <View className="brand" onClick={() => void Taro.reLaunch({ url: "/pages/visitor/home/index" })}>
            <Image key={logo} className="brand-logo" src={logo} mode="widthFix"
              ariaLabel={(organization?.name || "同芯学园")+"首页"} onError={() => setFailedLogo(logo)} />
          </View>
        )}
      </View>
    </View>
    <View className="day-flow">
      <Text className="day-label">学园的一天</Text>
      <View className="day-screen">
        <View className="day-album-body">
          <View className="day-album-header" aria-hidden>
            <View className="day-album-mark">
              <Image className="day-album-logo" src={brandLogo} mode="aspectFit" />
              <Image className="day-album-accent" src={brandLogo} mode="aspectFit" />
            </View>
            <View className="day-album-tagline">
              <Text>让我们的孩子 HAPPY GO ON</Text>
              <Text>享受好的环境优质的教育</Text>
            </View>
          </View>
          <View className="day-window" style={{ paddingBottom: album.ratio }}>
            {!visible ? null : !photos.length ? (
              <View className="day-failure">
                <Text aria-live="polite">照片暂时无法显示，稍后自动重试。</Text>
              </View>
            ) : (
              <Swiper key={revision} className="day-album" ariaLabel="学园的一天照片"
                current={position} autoplay={photos.length > 1} circular={photos.length > 1}
                interval={3500} duration={400} onChange={event => {
                  const next = event.detail.current;
                  setAlbum(prev => prev.photos === photos && next >= 0 && next < photos.length
                    ? { ...prev, position: next } : prev);
                }}>
                {photos.map(({ src, alt, size }, index) => {
                  // Keep the swiper positions stable but only decode the current photo and its two neighbours.
                  const distance = Math.abs(index - position);
                  return <SwiperItem key={src}>
                    {(distance <= 1 || distance === photos.length - 1) && (
                      <Image className={album.loaded[src] ? "day-album-photo is-loaded" : "day-album-photo"}
                        src={src} mode="aspectFit" ariaLabel={album.loaded[src] ? alt : "正在读取" + alt}
                        onLoad={({ detail }) => {
                          // Reject placeholders, outdated sizes and stale callbacks.
                          if (detail.width !== size[0] || detail.height !== size[1]) return skipPhoto(src);
                          setAlbum(prev => prev.revision !== revision || prev.loaded[src] ? prev
                            : { ...prev, loaded: { ...prev.loaded, [src]: true } });
                        }}
                        onError={() => skipPhoto(src)} />
                    )}
                  </SwiperItem>;
                })}
              </Swiper>
            )}
          </View>
        </View>
        <View className="day-album-footer" aria-hidden>
          <View className="day-mascots">
            <Image className="day-album-frame" src="/assets/school-day/album-frame.jpg" mode="aspectFit" />
          </View>
        </View>
      </View>
      <View className="day-steps">
        {topics.map(({ icon, label }, index) => (
          <Button className={index === album.selected ? "day-step is-checked" : "day-step"}
            key={icon} ariaLabel={"查看" + label + "照片"} ariaSelected={index === album.selected} onClick={() => selectAlbum(index)}>
            {icon === "meal" ? (
              <Image className="day-icon" mode="aspectFit" src="/assets/school-day/meal.png" aria-hidden />
            ) : (
              <View aria-hidden className={"day-icon day-" + icon} />
            )}
            <Text>{label}</Text>
          </Button>
        ))}
      </View>
    </View>
    <Text className="mini-section-title">{organization?.brand.name || organization?.name ? (organization.brand.name || organization.name) + "动态" : "同芯学园动态"}</Text>
    {galleryLoading?<Text aria-live="polite">正在读取动态照片…</Text>:galleryError?<Text aria-live="polite">动态照片暂时无法读取，稍后自动重试。</Text>:!slides.length?<Text>{gallery?.photos.some(photo => photo.source === "media") ? "动态照片暂时无法显示。" : "动态照片暂未发布。"}</Text>:null}
    {slides.length?<><Text className="mini-activity-caption">{slides[shown]?.[1]}</Text>
    <Swiper
      ariaLabel="校园活动与教师团队照片"
      className="mini-campus-swiper"
      current={shown}
      circular={slides.length > 1}
      autoplay={visible && slides.length > 1}
      interval={3000}
      duration={400}
      onChange={event => setCurrent(event.detail.current)}
    >
      {slides.map(([src,alt])=><SwiperItem key={src} onClick={()=>go("/pages/visitor/activities/index")}><Image lazyLoad src={src} onError={() => fail(src)} className="mini-campus-slide" mode="aspectFill" ariaLabel={alt}/></SwiperItem>)}
    </Swiper>
    </>:null}
    {activityLoading?<Text aria-live="polite">正在读取最新活动…</Text>:null}
    {activityError?<Text aria-live="polite">最新活动暂时无法读取，稍后自动重试。</Text>:null}
    {activities?.slice(0,3).map(activity=><View className="mini-community-row" key={activity.id}><Text>{activity.title}</Text><Text>{activity.summary}</Text></View>)}
    <Text className="mini-section-title">同芯校区介绍</Text>
    {campusScenes.map(({ src, alt }) => !failedMedia.includes(src) && (
      <Image key={src} className="mini-campus-scene" lazyLoad mode="widthFix"
        src={src} ariaLabel={alt} onError={() => fail(src)} />
    ))}
    {introError ? <Text aria-live="polite">{introError}</Text> : introductions?.length === 0 ? <Text>校区介绍整理中。</Text> : null}
    {introductions && introductions.length > 0 && <View className="mini-campus-introduction-list">
      {introductions.map((campus) => <View className="mini-community-row" key={campus.id}>
        {campus.hasPhoto && !failedMedia.includes(campus.id) && <Image lazyLoad className="mini-campus-introduction-photo" onError={() => fail(campus.id)}
          src={publicCampusContentUrl("introductions/" + campus.id + "/photo")}
          mode="aspectFill" ariaLabel={campus.name + "照片"} />}
        <Text className="mini-section-title">{campus.name}</Text>
        <Text className="mini-campus-introduction-description">{campus.description}</Text>
      </View>)}
    </View>}
    {!!community?.teachers?.length && <Button className="mini-home-link" onClick={()=>go("/pages/visitor/teachers/index")}>教师团队</Button>}
    {(error || !!community?.reviews.length) && <Text className="mini-section-title">家长评价</Text>}
    {community?.reviews.map(row=><View className="mini-community-row" key={row.id}><Text>{row.body}</Text><Text>{row.alias} · {row.rating} 分</Text></View>)}
    {error?<Text aria-live="polite">{error}</Text>:null}
    <View className="mini-home-footer">
      <Button className="mini-home-link" onClick={()=>go("/pages/visitor/institution/index")}>了解同芯学园</Button>
      <Button className="mini-home-link" onClick={()=>go("/pages/visitor/day-flow/index" + campusQuery)}>专业陪护</Button>
      <Button className="mini-home-link" onClick={consult}>联系我们</Button>
      <Button className="mini-home-login mini-primary" onClick={()=>go("/pages/auth/login/index")}>登录</Button>
    </View>
  </View>;
}

export default withPublicOrganization(VisitorHome, "home");
