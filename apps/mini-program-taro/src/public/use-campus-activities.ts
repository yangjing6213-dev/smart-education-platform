import {useDidHide,useDidShow} from "@tarojs/taro";
import {useEffect,useRef,useState} from "react";
import { publicEntry } from "../auth/runtime-session";
import type { PublicCampusActivity, PublicCampusIntroduction } from "../../../../packages/contracts/src/campus-content";
import { loadPublicCampusActivities, loadPublicCampusGallery, loadPublicCampusIntroductions } from "./campus-content-client";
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

export function usePublicCampusIntroductions(visible = true) {
  const [introductions, setIntroductions] = useState<PublicCampusIntroduction[]>();
  const [error, setError] = useState("");

  const [shown, setShown] = useState(true);
  useDidHide(() => setShown(false));
  useDidShow(() => setShown(true));
  const enabled = visible && shown;

  useEffect(() => {
    if (!enabled) {
      setIntroductions(undefined);
      setError("");
      return;
    }
    let active = true;
    let loading = false;

    async function refresh() {
      // The 45s entry check temporarily clears the reference used by this 10s poll.
      if (loading || !active || publicEntry.state.loading) return;
      loading = true;
      try {
        const rows = await loadPublicCampusIntroductions();
        if (!active) return;
        setIntroductions(rows);
        setError("");
      } catch {
        if (active) {
          setIntroductions(undefined);
          setError("校区介绍暂时无法读取，正在自动重试。");
        }
      } finally {
        loading = false;
      }
    }

    void refresh();
    const timer = setInterval(refresh, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [enabled]);

  if (!enabled) return { introductions: undefined, error: "", campusNames: [] };
  const campusNames = [...new Set(introductions?.map(campus => campus.name) ?? [])];
  return { introductions, error, campusNames };
}
