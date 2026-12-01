import {readPublishedCampusActivities} from "../../../../../../packages/brand-assets/website-campus-content-proxy";
export function readPublicCampusContent(){
  return readPublishedCampusActivities({publicOrigin:process.env.PUBLIC_API_BASE_URL,publicRef:process.env.PUBLIC_CAMPUS_REF});
}
