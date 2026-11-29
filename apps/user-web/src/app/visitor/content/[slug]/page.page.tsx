import type { Metadata } from "next";
import { VisitorRouteView } from "../../../web/visitor/route-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "机构动态示例",
  description: "同芯学园公开动态的示例内容。",
  robots: { index: false, follow: false },
};

export default async function VisitorContentPage({
  params,
}: {
  readonly params: Promise<{ readonly slug: string }>;
}) {
  const { slug } = await params;
  return <VisitorRouteView path={`/visitor/content/${slug}`} section="home" />;
}
