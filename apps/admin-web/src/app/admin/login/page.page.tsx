import { WebsiteBreadcrumb, WebsiteFooterLinks } from "../../../../../../packages/brand-assets/website-navigation";
import type { Metadata } from "next";
import { AdminLoginPanel } from "./login-panel";
import styles from "./login-panel.module.css";

export const metadata: Metadata = { title: "管理端账号登录" };

export default function AdminLoginPage() {
  return (
    <main className={styles.page} id="main-content">
      <header data-page-hero><h1 id="admin-login-title">管理端登录</h1><p>使用机构发放的账号和密码进入管理工作台。</p></header>
      <section aria-label="管理员登录表单" className={styles.card}>
        <p className={styles.eyebrow}><a href="/home" aria-label="同芯学园首页">同芯学园 · 机构管理</a></p>
        <AdminLoginPanel />

        <p className={styles.help}>
          无法登录？请联系所在机构管理员核对账号状态或重置密码。
        </p>
        <WebsiteBreadcrumb homeHref="/home" homeLabel="首页" current="管理端登录" />
      </section>
      <footer className="admin-page-footer"><a href="/home" aria-label="同芯学园首页"><img className="footer-badge" src="/assets/footer-badge.png" alt="同芯学园" /></a><WebsiteFooterLinks /></footer>
    </main>
  );
}
