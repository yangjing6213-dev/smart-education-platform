import { readPublishedCampusActivities, readPublishedCampusGallery, readPublishedCampusIntroductions } from "../../../../../../packages/brand-assets/website-campus-content-proxy";

export async function readPublicCampusContent() {
  const options = { publicOrigin: process.env.PUBLIC_API_BASE_URL, publicRef: process.env.PUBLIC_CAMPUS_REF };
  const [activities, gallery, introductions] = await Promise.all([
    readPublishedCampusActivities(options),
    readPublishedCampusGallery(options),
    readPublishedCampusIntroductions(options),
  ]);
  return { ...activities, gallery: gallery.gallery, galleryState: gallery.state, introductions: introductions.introductions, introductionState: introductions.state };
}
