import { permanentRedirect } from "next/navigation";

export default function VisitorHomeAlias() {
  permanentRedirect("/home");
}
