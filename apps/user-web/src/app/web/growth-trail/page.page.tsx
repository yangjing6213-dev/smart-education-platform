import { readWebsiteIdentity } from "../../website-session";
import { TrailLanding } from "./trail-panel";

export const metadata = { title: "打开今日成长轨迹", robots: { index: false, follow: false } };

export default async function OpenSharedNote() {
  const identity = await readWebsiteIdentity();
  if (identity?.role === "admin") return <TrailLanding path="/admin/growth-trail" />;
  const dest = identity?.services.find(
    (item) => item.href === "/web/staff/growth-trail" || item.href === "/web/parent/growth-trail",
  );
  if (identity && !dest)
    return (
      <main id="main-content">
        <h1>今日成长轨迹</h1>
        <p>当前账号没有班级笔记权限。请使用对应班级的家长、老师或所在校区的机构管理员账号。</p>
        <a href="/web/login">返回登录页</a>
      </main>
    );
  return <TrailLanding path={dest?.href ?? null} />;
}
