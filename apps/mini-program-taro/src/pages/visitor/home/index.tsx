import type { PublicOrganization } from "../../../organization/public-entry";
import { withPublicOrganization } from "../../../organization/public-boundary";
import welcome from "../../../assets/tongxin-welcome.png";
import brandLogo from "../../../assets/brand-logo.png";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { Button, Image, Swiper, SwiperItem, Text, View } from "@tarojs/components";
import { useEffect,useRef, useState } from "react";
import { usePublicCampusActivities, usePublicCampusGallery, usePublicCampusIntroductions } from "../../../public/use-campus-activities";
import {publicCampusContentUrl} from "../../../public/campus-content-client";
import {DEFAULT_CAMPUS_PHOTOS} from "../../../../../../packages/brand-assets/campus-dynamics";
import { INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { loadPublicCommunity } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
import "./index.css";
const defaultSlides=DEFAULT_CAMPUS_PHOTOS.map(([path,title])=>["https://www.enhe-tongxin.com"+path,title] as const);
const go=(url:string)=>void Taro.navigateTo({url});
function VisitorHome({organization}: {organization?:PublicOrganization} = {}){
  const [community,setCommunity]=useState<PublicCommunity|null>(null),[error,setError]=useState(""),[paused,setPaused]=useState(false),[visible,setVisible]=useState(true),[current,setCurrent]=useState(0);
  const {activities,error:activityError,loading:activityLoading,reload}=usePublicCampusActivities();
  const {gallery,error:galleryError,loading:galleryLoading,reload:reloadGallery}=usePublicCampusGallery();
  const { introductions, error: introError, reload: reloadIntro } = usePublicCampusIntroductions();
  const slides=gallery?.configured?gallery.photos.map(photo=>[photo.source==="preset"?"https://www.enhe-tongxin.com/assets/campus-dynamics/"+photo.id+".webp":publicCampusContentUrl("media/"+photo.id),photo.alt] as const):gallery?defaultSlides:[];
  const shown=slides.length?current%slides.length:0,alive=useRef(false),generation=useRef(0),wasHidden=useRef(false);
  async function load(){const request=++generation.current;try{const value=await loadPublicCommunity();if(alive.current&&request===generation.current){setCommunity(value);setError("");}}catch{if(alive.current&&request===generation.current){setCommunity(null);setError("家长评价暂时无法读取，请稍后重试。");}}}
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{setVisible(false);wasHidden.current=true;generation.current++;setCommunity(null);});
  useDidShow(()=>{setVisible(true);if(wasHidden.current&&alive.current){wasHidden.current=false;void load();}});
  return <View className="page community-mini-home">
    <View className="brand">
      <View className="brand-identity" onClick={()=>void Taro.reLaunch({url:"/pages/visitor/home/index"})}><Image className="brand-logo" src={organization?.brand.logo || brandLogo} mode="widthFix" ariaLabel={(organization?.name || "同芯学园")+"首页"}/></View>
      <Button className="mini-home-login" onClick={()=>go("/pages/auth/login/index")}>登录</Button>
    </View>
    <View className="mini-home-hero">
      <View className="day-heading">放学后，在<Text className="day-accent">同芯</Text>见。</View>
      <Image className="day-welcome" src={welcome} mode="widthFix" ariaLabel={INSTITUTION_INTRODUCTION}/>
    </View>
    <View className="mini-home-footer">
      <Button className="mini-logo-button" onClick={()=>go("/pages/visitor/institution/index")}>了解同芯学园</Button>
      <View className="day-flow">
        <Text className="day-label">学园的一天</Text>
        <View className="day-steps">
          {([["school","放学接送"],["food","课后点心"],["book","学习陪伴"],["sun","安心离园"]] as const).map(([icon,label])=>
            <View className="day-step" key={icon}><View aria-hidden className={"day-icon day-"+icon}/><Text>{label}</Text></View>)}
        </View>
      </View>
      <View className="day-links">
        <Button onClick={()=>go("/pages/visitor/day-flow/index")}>服务理念</Button>
        <Button onClick={()=>go("/pages/visitor/contact/index")}>联系我们</Button>
      </View>
    </View>
    <Text className="mini-section-title">{organization?.brand.name || organization?.name ? (organization.brand.name || organization.name) + "动态" : "同芯学园动态"}</Text>
    {galleryLoading?<Text aria-live="polite">正在读取动态照片…</Text>:galleryError?<><Text aria-live="polite">{galleryError}</Text><Button className="mini-refresh-button" onClick={()=>void reloadGallery()}>重新读取照片</Button></>:!slides.length?<Text>动态照片暂未发布。</Text>:null}
    {slides.length?<><Text className="mini-activity-caption">{slides[shown]?.[1]}</Text>
    <Swiper
      ariaLabel="校园活动与教师团队照片"
      className="mini-campus-swiper"
      current={shown}
      circular={slides.length > 1}
      autoplay={!paused && visible && slides.length > 1}
      interval={3000}
      duration={400}
      onChange={event => {
        setCurrent(event.detail.current);
        if (event.detail.source === "touch") setPaused(true);
      }}
    >
      {slides.map(([src,alt])=><SwiperItem key={src} onClick={()=>go("/pages/visitor/activities/index")}><Image src={src!} className="mini-campus-slide" mode="aspectFill" ariaLabel={alt}/></SwiperItem>)}
    </Swiper>
    {slides.length>1 && <Button className="mini-play-toggle" size="mini" onClick={()=>setPaused(!paused)}>{paused?"继续轮播":"暂停轮播"}</Button>}</>:null}
    {activityLoading?<Text aria-live="polite">正在读取最新活动…</Text>:null}
    {activityError?<><Text aria-live="polite">{activityError}</Text><Button className="mini-refresh-button" onClick={()=>void reload()}>重新读取活动</Button></>:null}
    {activities?.slice(0,3).map(activity=><View className="mini-community-row" key={activity.id}><Text>{activity.title}</Text><Text>{activity.summary}</Text></View>)}
    <Text className="mini-section-title">同芯校区介绍</Text>
    {introError ? <><Text aria-live="polite">{introError}</Text>
      <Button className="mini-refresh-button" onClick={() => void reloadIntro()}>重新读取校区介绍</Button>
    </> : introductions?.length === 0 ? <Text>校区介绍整理中。</Text> : null}
    {introductions && introductions.length > 0 && <View className="mini-campus-introduction-list">
      {introductions.map((campus) => <View className="mini-community-row" key={campus.id}>
        {campus.hasPhoto && <Image className="mini-campus-introduction-photo"
          src={publicCampusContentUrl("introductions/" + campus.id + "/photo")}
          mode="aspectFill" ariaLabel={campus.name + "照片"} />}
        <Text className="mini-section-title">{campus.name}</Text>
        <Text className="mini-campus-introduction-description">{campus.description}</Text>
      </View>)}
    </View>}
    {(error || !!community?.reviews.length) && <Text className="mini-section-title">家长评价</Text>}
    {community?.reviews.map(row=><View className="mini-community-row" key={row.id}><Text>{row.body}</Text><Text>{row.alias} · {row.rating} 分</Text></View>)}
    {error?<><Text aria-live="polite">{error}</Text><Button className="mini-refresh-button" onClick={()=>void load()}>重新读取评价</Button></>:null}
  </View>;
}

export default withPublicOrganization(VisitorHome, "home");
