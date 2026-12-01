import Taro from "@tarojs/taro";
import {parsePublicCampusActivities,campusContentUuid,campusContentDay,type PublicCampusActivity} from "../../../../packages/contracts/src/campus-content";
import {publicCommunityUrl} from "../community/client";
export function publicCampusContentUrl(path="activities"):string{
  if(path!=="activities"&&!(/^media\//u.test(path)&&campusContentUuid(path.slice(6))))throw new Error("活动图片地址不正确。");
  const url=new URL(publicCommunityUrl());url.pathname="/public/content/"+path;return url.toString();
}
export async function loadPublicCampusActivities():Promise<PublicCampusActivity[]>{
  let response:Awaited<ReturnType<typeof Taro.request>>;
  try{response=await Taro.request({url:publicCampusContentUrl(),method:"GET",timeout:8000});}
  catch{throw new Error("活动暂时无法读取，请检查网络后重试。");}
  if(response.statusCode!==200)throw new Error("活动暂时无法读取，请稍后重试。");
  const payload:unknown=response.data;
  if(typeof payload!=="object"||payload===null||Array.isArray(payload)||Object.keys(payload).length!==1||!("data" in payload))throw new Error("活动响应未能核对，请重新读取。");
  const parsed=parsePublicCampusActivities(payload.data);
  if(!parsed)throw new Error("活动响应未能核对，请重新读取。");
  return parsed;
}
export function filterPublishedCampusActivities(rows:readonly PublicCampusActivity[],day:string):PublicCampusActivity[]{
  return day===""?[...rows]:campusContentDay(day)?rows.filter(row=>row.startDate<=day&&row.endDate>=day):[];
}
export function getPublishedCampusActivity(rows:readonly PublicCampusActivity[],id:string):PublicCampusActivity|undefined{
  return campusContentUuid(id)?rows.find(row=>row.id.toLowerCase()===id.toLowerCase()):undefined;
}
