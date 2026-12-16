import { withPublicOrganization, type PublicProps } from "../../../organization/public-boundary";
import motto from "../../../assets/tongxin-motto.png";
import welcome from "../../../assets/tongxin-welcome.png";
import brandLogo from "../../../assets/brand-logo.png";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { Button, Image, Swiper, SwiperItem, Text, Video, View } from "@tarojs/components";
import { useEffect,useRef, useState } from "react";
import { usePublicCampusActivities, usePublicCampusGallery, usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import {publicCampusContentUrl} from "../../../public/campus-content-client";
import { INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { loadPublicCommunity } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
import { currentClip, dayClips, finishClip, initialPlayback, playClip } from "../../../../../../packages/brand-assets/school-day";
import "./index.css";

const assetOrigin = __TARO_PUBLIC_ASSET_ORIGIN__.replace(/\/$/, "");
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
  const [selection, setSelection] = useState(initialPlayback);
  const { clip, automatic, failed } = currentClip(selection);
  function play(index: number | null) {
    // WeChat can reuse the native player when both buttons point at the same file.
    if (index !== null && !failed && dayClips[index]?.src === clip.src) {
      const player = Taro.createVideoContext("school-day-player");
      player.seek(0);
      player.play();
    }
    setSelection(playClip(index));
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
  async function load(){const request=++generation.current;try{const value=await loadPublicCommunity();if(alive.current&&request===generation.current){setCommunity(value);setError("");}}catch{if(alive.current&&request===generation.current){setCommunity(null);setError("家长评价暂时无法读取，请稍后重试。");}}}
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{setSelection(initialPlayback);setVisible(false);setFailedMedia([]);wasHidden.current=true;generation.current++;setCommunity(null);});
  useDidShow(()=>{setVisible(true);if(wasHidden.current&&alive.current){wasHidden.current=false;void load();}});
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
        {!visible ? null : failed ? (
          <View className="day-failure">
            <Text aria-live="polite">{automatic ? "学园短片" : clip.label}暂时无法播放</Text>
            <Button size="mini" onClick={() => play(selection.selected)}>重新播放</Button>
          </View>
        ) : (
          <Video id="school-day-player" key={selection.attempt} className="day-video" src={assetOrigin + clip.src}
            autoplay controls poster={welcome} objectFit="cover" title={clip.label}
            muted={automatic} onEnded={() => setSelection(finishClip(selection))}
            onError={() => setSelection(finishClip(selection, true))} />
        )}
      </View>
      <View className="day-steps">
        {dayClips.map(({ icon, label }, index) => (
          <Button className={index === selection.selected ? "day-step is-checked" : "day-step"}
            key={icon} ariaLabel={"播放" + label} ariaSelected={index === selection.selected} onClick={() => play(index)}>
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
    {galleryLoading?<Text aria-live="polite">正在读取动态照片…</Text>:galleryError?<><Text aria-live="polite">{galleryError}</Text><Button className="mini-refresh-button" onClick={()=>void reloadGallery()}>重新读取照片</Button></>:!slides.length?<Text>{gallery?.photos.some(photo => photo.source === "media") ? "动态照片暂时无法显示。" : "动态照片暂未发布。"}</Text>:null}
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
      {slides.map(([src,alt])=><SwiperItem key={src} onClick={()=>go("/pages/visitor/activities/index")}><Image src={src} onError={() => fail(src)} className="mini-campus-slide" mode="aspectFill" ariaLabel={alt}/></SwiperItem>)}
    </Swiper>
    </>:null}
    {activityLoading?<Text aria-live="polite">正在读取最新活动…</Text>:null}
    {activityError?<><Text aria-live="polite">{activityError}</Text><Button className="mini-refresh-button" onClick={()=>void reload()}>重新读取活动</Button></>:null}
    {activities?.slice(0,3).map(activity=><View className="mini-community-row" key={activity.id}><Text>{activity.title}</Text><Text>{activity.summary}</Text></View>)}
    <Text className="mini-section-title">同芯校区介绍</Text>
    {introError ? <Text aria-live="polite">{introError}</Text> : introductions?.length === 0 ? <Text>校区介绍整理中。</Text> : null}
    {introductions && introductions.length > 0 && <View className="mini-campus-introduction-list">
      {introductions.map((campus) => <View className="mini-community-row" key={campus.id}>
        {campus.hasPhoto && !failedMedia.includes(campus.id) && <Image className="mini-campus-introduction-photo" onError={() => fail(campus.id)}
          src={publicCampusContentUrl("introductions/" + campus.id + "/photo")}
          mode="aspectFill" ariaLabel={campus.name + "照片"} />}
        <Text className="mini-section-title">{campus.name}</Text>
        <Text className="mini-campus-introduction-description">{campus.description}</Text>
      </View>)}
    </View>}
    {(error || !!community?.reviews.length) && <Text className="mini-section-title">家长评价</Text>}
    {community?.reviews.map(row=><View className="mini-community-row" key={row.id}><Text>{row.body}</Text><Text>{row.alias} · {row.rating} 分</Text></View>)}
    {error?<><Text aria-live="polite">{error}</Text><Button className="mini-refresh-button" onClick={()=>void load()}>重新读取评价</Button></>:null}
    <View className="mini-home-footer">
      <Button className="mini-home-link" onClick={()=>go("/pages/visitor/institution/index")}>了解同芯学园</Button>
      <Button className="mini-home-link" onClick={()=>go("/pages/visitor/day-flow/index" + campusQuery)}>专业陪护</Button>
      <Button className="mini-home-link" onClick={consult}>联系我们</Button>
      <Button className="mini-home-login mini-primary" onClick={()=>go("/pages/auth/login/index")}>登录</Button>
    </View>
  </View>;
}

export default withPublicOrganization(VisitorHome, "home");
