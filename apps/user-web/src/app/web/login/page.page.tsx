import type { Metadata } from "next";
import { DirectionIcon } from "../direction-icon";
import { SiteFooter, SiteHeader } from "../visitor/site-header";
import { LoginPanel } from "./login-panel";
import styles from "./login-panel.module.css";

export const metadata: Metadata = {
  title: "账号登录",
  description: "使用机构邀请的账号登录，进入当前已授权的服务。",
};

export default function LoginPage() {
  return (
    <>
      <SiteHeader active="login" />
      <main id="main-content" className={styles.main}>
        <div className={styles.layout}>
          <section className={styles.welcome} aria-labelledby="login-welcome">
            <h1 id="login-welcome">选择账号入口</h1>
            <p>家长和员工使用机构分配的账号登录。管理员请使用机构管理入口。</p>
            <nav className={styles.entries} aria-label="账号入口">
              <a href="#invite-login-title">家长与员工登录<DirectionIcon /></a>
              <a href="/admin/login">机构管理员登录<DirectionIcon /></a>
            </nav>
            <a href="/#visitor-home" className={styles.back}>
              <DirectionIcon direction="left" /> 返回访客首页
            </a>
          </section>
          <LoginPanel />
        </div>
        <p className={styles.note}>当前仅使用本机合成资料体验，不接收真实学生或家庭信息。</p>
      </main>
      <SiteFooter />
    </>
  );
}
