import { readPublishedCampusActivities, readPublishedCampusGallery, readPublishedCampusIntroductions } from "../../../../../../packages/brand-assets/website-campus-content-proxy";


const options = () => ({ publicOrigin: process.env.PUBLIC_API_BASE_URL, publicRef: process.env.PUBLIC_CAMPUS_REF });
export const readActivities = () => readPublishedCampusActivities(options());
export const readGallery = () => readPublishedCampusGallery(options());
export async function readCampuses(contactChoices = false) {
  const result = await readPublishedCampusIntroductions({ ...options(), contactChoices });
  const names = new Set([...result.contactNames, ...result.introductions.map(item => item.name)]);
  return { ...result, names: [...names] };
}
