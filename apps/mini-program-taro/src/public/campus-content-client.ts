import Taro from "@tarojs/taro";
import {parsePublicCampusActivities, parsePublicCampusIntroductions, campusContentUuid, campusContentDay, type PublicCampusActivity, type PublicCampusIntroduction} from "../../../../packages/contracts/src/campus-content";
import {publicCommunityUrl} from "../community/client";
import {parsePublicCampusGallery,type PublicCampusGallery} from "../../../../packages/contracts/src/campus-gallery";
export function publicCampusContentUrl(path="activities"):string{
  const parts = path.split("/");
  const introPhoto = parts.length === 3 && parts[0] === "introductions" && campusContentUuid(parts[1]) && parts[2] === "photo";
  if (!["activities", "activities-with-media", "gallery", "introductions", "contact-campuses"].includes(path) && !introPhoto && !(/^media\//u.test(path) && campusContentUuid(path.slice(6)))) throw new Error("公开内容地址不正确。");
  const url=new URL(publicCommunityUrl());url.pathname="/public/content/"+path;return url.toString();
}
export async function loadPublicCampusActivities():Promise<PublicCampusActivity[]>{
  let response:Awaited<ReturnType<typeof Taro.request>>;
  try{
    response = await Taro.request({url:publicCampusContentUrl("activities-with-media"),method:"GET",timeout:8000});
    if (response.statusCode === 404) response = await Taro.request({url:publicCampusContentUrl(),method:"GET",timeout:8000});
  }
  catch{throw new Error("活动暂时无法读取，请检查网络后重试。");}
  if(response.statusCode!==200)throw new Error("活动暂时无法读取，请稍后重试。");
  const payload:unknown=response.data;
  if(typeof payload!=="object"||payload===null||Array.isArray(payload)||Object.keys(payload).length!==1||!("data" in payload))throw new Error("活动响应未能核对，请重新读取。");
  const parsed=parsePublicCampusActivities(payload.data);
  if(!parsed)throw new Error("活动响应未能核对，请重新读取。");
  return parsed;
}
export async function loadPublicCampusGallery():Promise<PublicCampusGallery>{
  let response:Awaited<ReturnType<typeof Taro.request>>;
  try{response=await Taro.request({url:publicCampusContentUrl("gallery"),method:"GET",timeout:8000});}
  catch{throw new Error("动态照片暂时无法读取，请检查网络后重试。");}
  if(response.statusCode!==200)throw new Error("动态照片暂时无法读取，请稍后重试。");
  const payload:unknown=response.data;
  const parsed=typeof payload==="object"&&payload!==null&&!Array.isArray(payload)&&Object.keys(payload).length===1&&"data" in payload?parsePublicCampusGallery(payload.data):undefined;
  if(!parsed)throw new Error("动态照片响应未能核对，请重新读取。");
  return parsed;
}
export function campusServiceText(campus?: PublicCampusIntroduction, now = Date.now()) {
  const service = campus?.service;
  const today = new Date(now + 8 * 3600000).toISOString().slice(0, 10);
  if (!service || !campusContentDay(service.validThrough) || service.validThrough < today) return "";
  return [
    "适用年级　" + service.grades,
    "上学日　" + service.schoolDays,
    "节假日　" + service.holidays,
    "费用　" + service.fees,
    "接送范围　" + service.pickup,
    "有效至　" + service.validThrough,
  ].join("\n");
}

export async function loadPublicCampusIntroductions() {
  const response = await Taro.request({
    url: publicCampusContentUrl("introductions"), method: "GET", timeout: 8000,
    header: { "x-campus-service": "1" },
  });
  const payload: unknown = response.data;
  const parsed = response.statusCode === 200 && typeof payload === "object" && payload !== null && Object.keys(payload).length === 1 && "data" in payload
    ? parsePublicCampusIntroductions(payload.data)
    : undefined;
  if (!parsed) throw new Error("校区介绍暂时无法读取，请稍后重试。");
  return parsed;
}
export async function loadContactCampuses() {
  const response = await Taro.request({
    url: publicCampusContentUrl("contact-campuses"), method: "GET", timeout: 8000,
  });
  if (response.statusCode === 404) {
    return { introductions: await loadPublicCampusIntroductions(), contactNames: [] };
  }
  const payload: unknown = response.data;
  if (response.statusCode !== 200 || typeof payload !== "object" || !payload || Array.isArray(payload)
    || !("data" in payload) || Object.keys(payload).some(key => key !== "data" && key !== "contactNames"))
    throw new Error("意向校区暂时无法读取。");
  const introductions = parsePublicCampusIntroductions(payload.data);
  if (!introductions) throw new Error("校区介绍暂时无法读取。");
  const contactNames: unknown[] = "contactNames" in payload && Array.isArray(payload.contactNames)
    ? payload.contactNames : [];
  return { introductions, contactNames };
}

export function filterPublishedCampusActivities(rows:readonly PublicCampusActivity[],day:string):PublicCampusActivity[]{
  return day===""?[...rows]:campusContentDay(day)?rows.filter(row=>row.startDate<=day&&row.endDate>=day):[];
}
export function getPublishedCampusActivity(rows:readonly PublicCampusActivity[],id:string):PublicCampusActivity|undefined{
  return campusContentUuid(id)?rows.find(row=>row.id.toLowerCase()===id.toLowerCase()):undefined;
}
