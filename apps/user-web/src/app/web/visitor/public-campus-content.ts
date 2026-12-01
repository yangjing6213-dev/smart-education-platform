import {readPublishedCampusActivities,readPublishedCampusGallery} from "../../../../../../packages/brand-assets/website-campus-content-proxy";
export async function readPublicCampusContent(){
  const options={publicOrigin:process.env.PUBLIC_API_BASE_URL,publicRef:process.env.PUBLIC_CAMPUS_REF};
  const [activities,gallery]=await Promise.all([readPublishedCampusActivities(options),readPublishedCampusGallery(options)]);
  return {...activities,gallery:gallery.gallery,galleryState:gallery.state};
}
