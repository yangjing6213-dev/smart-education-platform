import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { Button, Image, Swiper, SwiperItem, Text, View } from "@tarojs/components";
import { useEffect, useState } from "react";
import institutionActivityPhoto from "../../../assets/institution-activity-visit.jpg";
import teacherTeamCampus from "../../../assets/teacher-team-campus.jpg";
import teacherTeamOutdoor from "../../../assets/teacher-team-outdoor.jpg";
import { INSTITUTION_INTRODUCTION } from "../../../public/institution-profile";
import { loadPublicCommunity } from "../../../community/client";
import type { PublicCommunity } from "../../../../../../packages/contracts/src/website-community";
import "./index.css";
const slides=[[institutionActivityPhoto,"书香伴我行研学活动"],[teacherTeamOutdoor,"教师团队户外合影"],[teacherTeamCampus,"教师团队校区合影"]];
const go=(url:string)=>void Taro.navigateTo({url});
export default function VisitorHome(){
  const [community,setCommunity]=useState<PublicCommunity|null>(null),[error,setError]=useState(""),[paused,setPaused]=useState(false),[visible,setVisible]=useState(true),[current,setCurrent]=useState(0);
  async function load(){try{setCommunity(await loadPublicCommunity());setError("");}catch{setError("家长评价暂时无法读取，请稍后重试。");}}
  useEffect(()=>{void load();},[]);useDidHide(()=>setVisible(false));useDidShow(()=>setVisible(true));
  return <View className="page community-mini-home">
    <View className="brand" onClick={()=>void Taro.reLaunch({url:"/pages/visitor/home/index"})}><Text className="brand-name">同芯学园</Text><Text className="brand-subtitle">TONG XIN XUE YUAN</Text></View>
    <View className="mini-home-hero"><Image className="mini-page-banner" src="https://www.enhe-tongxin.com/assets/banner-home.png" mode="widthFix" ariaLabel={"做有温度的教育 温暖孩子成长路。"+INSTITUTION_INTRODUCTION}/>
      <Button className="mini-logo-button" onClick={()=>go("/pages/visitor/institution/index")}>了解同芯学园</Button></View>
    <View className="mini-home-nav"><Button onClick={()=>go("/pages/visitor/institution/index")}>学园介绍</Button><Button onClick={()=>go("/pages/visitor/day-flow/index")}>服务方向</Button><Button onClick={()=>go("/pages/visitor/contact/index")}>联系我们</Button><Button onClick={()=>go("/pages/auth/login/index")}>账号登录</Button></View>
    <Text className="mini-section-title">同芯学园动态</Text>
    <Swiper ariaLabel="校园活动与教师团队照片" className="mini-campus-swiper" current={current} indicatorDots circular autoplay={!paused&&visible} interval={6000} duration={400} onChange={e=>setCurrent(e.detail.current)}>
      {slides.map(([src,alt])=><SwiperItem key={src} onClick={()=>go("/pages/visitor/activities/index")}><Image src={src!} className="mini-campus-slide" mode="aspectFill" ariaLabel={alt}/></SwiperItem>)}
    </Swiper>
    <View className="mini-home-nav"><Button ariaLabel="上一张照片" onClick={()=>{setCurrent((current+slides.length-1)%slides.length);setPaused(true);}}>◀</Button>
      <Button ariaLabel={paused?"播放照片":"暂停照片"} onClick={()=>setPaused(!paused)}>{paused?"播放":"暂停"}</Button><Text>{current+1} / {slides.length}</Text>
      <Button ariaLabel="下一张照片" onClick={()=>{setCurrent((current+1)%slides.length);setPaused(true);}}>▶</Button></View>
    <Text className="mini-section-title">用心陪伴孩子成长</Text>
    <View className="teacher-team-list">{[teacherTeamOutdoor,teacherTeamCampus].map((src,index)=><Image key={src} className="teacher-team-photo" src={src} mode="aspectFill" ariaLabel={index===0?"教师团队户外合影":"教师团队校区合影"}/>)}</View>
    <Button onClick={()=>go("/pages/visitor/teachers/index")}>了解教师团队</Button>
    <Text className="mini-section-title">家长评价</Text>
    {community?.reviews.map(row=><View className="mini-community-row" key={row.id}><Text>{row.body}</Text><Text>{row.alias} · {row.rating} 分</Text></View>)}
    {error?<><Text aria-live="polite">{error}</Text><Button onClick={()=>void load()}>重新读取评价</Button></>:community&&!community.reviews.length?<Text>家长评价整理中</Text>:null}
    <Button onClick={()=>go("/pages/visitor/contact/index")}>预约咨询</Button>
  </View>;
}
