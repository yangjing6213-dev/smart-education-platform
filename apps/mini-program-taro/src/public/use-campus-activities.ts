import {useDidHide,useDidShow} from "@tarojs/taro";
import {useEffect,useRef,useState} from "react";
import type {PublicCampusActivity} from "../../../../packages/contracts/src/campus-content";
import {loadPublicCampusActivities,loadPublicCampusGallery} from "./campus-content-client";
import type {PublicCampusGallery} from "../../../../packages/contracts/src/campus-gallery";
export function usePublicCampusActivities(){
  const [activities,setActivities]=useState<PublicCampusActivity[]|null>(null),
    [error,setError]=useState(""),[loading,setLoading]=useState(true),
    alive=useRef(false),visible=useRef(true),generation=useRef(0);
  async function reload(){
    const request=++generation.current;
    setActivities(null);setError("");setLoading(true);
    try{
      const rows=await loadPublicCampusActivities();
      if(alive.current&&visible.current&&request===generation.current)setActivities(rows);
    }catch{
      if(alive.current&&visible.current&&request===generation.current)setError("最新活动暂时无法读取，请稍后重试。");
    }finally{
      if(alive.current&&visible.current&&request===generation.current)setLoading(false);
    }
  }
  useEffect(()=>{alive.current=true;void reload();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{visible.current=false;generation.current++;setActivities(null);setError("");setLoading(false);});
  useDidShow(()=>{const refresh=!visible.current;visible.current=true;if(refresh&&alive.current)void reload();});
  return {activities,error,loading,reload};
}
export function usePublicCampusGallery(){
  const [gallery,setGallery]=useState<PublicCampusGallery|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),
    alive=useRef(false),visible=useRef(true),generation=useRef(0);
  async function reload(){
    const request=++generation.current;
    setGallery(null);setError("");setLoading(true);
    try{const value=await loadPublicCampusGallery();if(alive.current&&visible.current&&request===generation.current)setGallery(value);}
    catch{if(alive.current&&visible.current&&request===generation.current)setError("动态照片暂时无法读取，请稍后重试。");}
    finally{if(alive.current&&visible.current&&request===generation.current)setLoading(false);}
  }
  useEffect(()=>{alive.current=true;void reload();return()=>{alive.current=false;generation.current++;};},[]);
  useDidHide(()=>{visible.current=false;generation.current++;setGallery(null);setError("");setLoading(false);});
  useDidShow(()=>{const refresh=!visible.current;visible.current=true;if(refresh&&alive.current)void reload();});
  return {gallery,error,loading,reload};
}
