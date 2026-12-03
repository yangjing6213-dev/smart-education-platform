import brandLogo from "../../../assets/brand-logo.png";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { Button, Image, Swiper, SwiperItem, Text, View } from "@tarojs/components";
import { useEffect,useRef, useState } from "react";
import {usePublicCampusActivities,usePublicCampusGallery} from "../../../public/use-campus-activities";
import {publicCampusContentUrl} from "../../../public/campus-content-client";
import {DEFAULT_CAMPUS_PHOTOS} from "../../../../../../packages/brand-assets/campus-dynamics";
import teacherTeamCampus from "../../../assets/teacher-team-campus.jpg";
import teacherTeamOutdoor from "../../../assets/teacher-team-outdoor.jpg";
import { INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { loadPublicCommunity } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
import "./index.css";
const defaultSlides=DEFAULT_CAMPUS_PHOTOS.map(([path,title])=>["https://www.enhe-tongxin.com"+path,title] as const);
const go=(url:string)=>void Taro.navigateTo({url});
export default function VisitorHome(){
  const [community,setCommunity]=useState<PublicCommunity|null>(null),[error,setError]=useState(""),[paused,setPaused]=useState(false),[visible,setVisible]=useState(true),[current,setCurrent]=useState(0);
  const {activities,error:activityError,loading:activityLoading,reload}=usePublicCampusActivities();
  const {gallery,error:galleryError,loading:galleryLoading,reload:reloadGallery}=usePublicCampusGallery();
  const slides=gallery?.configured?gallery.photos.map(photo=>[photo.source==="preset"?"https://www.enhe-tongxin.com/assets/campus-dynamics/"+photo.id+".webp":publicCampusContentUrl("media/"+photo.id),photo.alt] as const):gallery?defaultSlides:[];
  const shown=slides.length?current%slides.length:0,alive=useRef(false),generation=useRef(0),wasHidden=useRef(false);
  async function load(){const request=++generation.current;try{const value=await loadPublicCommunity();if(alive.current&&request===generation.current){setCommunity(value);setError("");}}catch{if(alive.current&&request===generation.current){setCommunity(null);setError("家长评价暂时无法读取，请稍后重试。");}}}
  useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{setVisible(false);wasHidden.current=true;generation.current++;setCommunity(null);});
  useDidShow(()=>{setVisible(true);if(wasHidden.current&&alive.current){wasHidden.current=false;void load();}});
  return <View className="page community-mini-home">
    <View className="brand">
      <View className="brand-identity" onClick={()=>void Taro.reLaunch({url:"/pages/visitor/home/index"})}><Image className="brand-logo" src={brandLogo} mode="widthFix" ariaLabel="同芯学园首页"/></View>
      <Button className="mini-home-login" onClick={()=>go("/pages/auth/login/index")}>登录</Button>
    </View>
    <View className="mini-home-hero"><Image className="mini-page-banner" src="https://www.enhe-tongxin.com/assets/banner-home.png" mode="widthFix" ariaLabel={"做有温度的教育 温暖孩子成长路。"+INSTITUTION_INTRODUCTION}/>
    </View>
    <Text className="mini-section-title">同芯学园动态</Text>
    {galleryLoading?<Text aria-live="polite">正在读取动态照片…</Text>:galleryError?<><Text aria-live="polite">{galleryError}</Text><Button onClick={()=>void reloadGallery()}>重新读取照片</Button></>:!slides.length?<Text>动态照片暂未发布。</Text>:null}
    {slides.length?<><Text className="mini-activity-caption">{slides[shown]?.[1]}</Text>
    <Swiper ariaLabel="校园活动与教师团队照片" className="mini-campus-swiper" current={shown} indicatorDots circular autoplay={!paused&&visible&&slides.length>1} interval={3000} duration={400} onChange={e=>setCurrent(e.detail.current)}>
      {slides.map(([src,alt])=><SwiperItem key={src} onClick={()=>go("/pages/visitor/activities/index")}><Image src={src!} className="mini-campus-slide" mode="aspectFill" ariaLabel={alt}/></SwiperItem>)}
    </Swiper>
    <View className="mini-gallery-controls"><Button ariaLabel="上一张照片" onClick={()=>{setCurrent((current+slides.length-1)%slides.length);setPaused(true);}}>◀</Button>
      <Button ariaLabel={paused?"播放照片":"暂停照片"} onClick={()=>setPaused(!paused)}>{paused?"▶":"Ⅱ"}</Button><Text className="mini-gallery-count">{shown+1} / {slides.length}</Text>
      <Button ariaLabel="下一张照片" onClick={()=>{setCurrent((current+1)%slides.length);setPaused(true);}}>▶</Button></View></>:null}
    {activityLoading?<Text aria-live="polite">正在读取最新活动…</Text>:null}
    {activityError?<><Text aria-live="polite">{activityError}</Text><Button onClick={()=>void reload()}>重新读取活动</Button></>:null}
    {activities?.slice(0,3).map(activity=><View className="mini-community-row" key={activity.id}><Text>{activity.title}</Text><Text>{activity.summary}</Text></View>)}
    <Text className="mini-section-title">用心陪伴孩子成长</Text>
    <View className="teacher-team-list">{[teacherTeamOutdoor,teacherTeamCampus].map((src,index)=><Image key={src} className="teacher-team-photo" src={src} mode="aspectFill" ariaLabel={index===0?"教师团队户外合影":"教师团队校区合影"}/>)}</View>
    <Text className="mini-section-title">家长评价</Text>
    {community?.reviews.map(row=><View className="mini-community-row" key={row.id}><Text>{row.body}</Text><Text>{row.alias} · {row.rating} 分</Text></View>)}
    {error?<><Text aria-live="polite">{error}</Text><Button onClick={()=>void load()}>重新读取评价</Button></>:community&&!community.reviews.length?<Text>家长评价整理中</Text>:null}
    <View className="mini-home-footer">
      <Button onClick={()=>go("/pages/visitor/contact/index")}>预约咨询</Button>
      <Button className="mini-logo-button" onClick={()=>go("/pages/visitor/institution/index")}>了解同芯学园</Button>
      <Button onClick={()=>go("/pages/visitor/day-flow/index")}>服务理念</Button>
      <Button onClick={()=>go("/pages/visitor/contact/index")}>联系我们</Button>
    </View>
  </View>;
}
