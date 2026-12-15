import { readPublishedCampusActivities, readPublishedCampusGallery, readPublishedCampusIntroductions } from "../../../../../../packages/brand-assets/website-campus-content-proxy";


const options = () => ({ publicOrigin: process.env.PUBLIC_API_BASE_URL, publicRef: process.env.PUBLIC_CAMPUS_REF });
export const readActivities = () => readPublishedCampusActivities(options());
export const readGallery = () => readPublishedCampusGallery(options());
export async function readCampuses(){
  const result=await readPublishedCampusIntroductions(options());
  return {...result,names:[...new Set(result.introductions.map(item=>item.name))]};
}
