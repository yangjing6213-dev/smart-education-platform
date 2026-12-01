import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../visitor/site-header";
import { LoginPanel } from "./login-panel";
import styles from "./login-panel.module.css";

export const metadata: Metadata = {
  title: "账号登录",
  description: "使用机构邀请的账号登录，进入当前已授权的服务。",
};

export default function LoginPage() {
  return (
    <div className={styles.page}>
      <SiteHeader active="login" />
      <main id="main-content" className={styles.main}>
        <div className={styles.breadcrumb}><SiteBreadcrumb current="账号登录" /></div>
        <div className={styles.layout}>
          <section className={styles.welcome} aria-labelledby="login-welcome">
            <h1 id="login-welcome">
              每一步成长，
              <br />
              都值得看见。
            </h1>
            <p>同芯学园智能管理系统，拉近学园与家长的距离，共同呵护孩子的每一个时刻。</p>
          </section>
          <LoginPanel />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
