import { WebsiteBreadcrumb, WebsiteFooterLinks } from "../../../../../../packages/brand-assets/website-navigation";
import type { Metadata } from "next";
import { AdminLoginPanel } from "./login-panel";
import styles from "./login-panel.module.css";

export const metadata: Metadata = { title: "管理端账号登录" };

export default function AdminLoginPage() {
  return (
    <main className={styles.page} id="main-content">
      <section aria-label="管理员登录表单" className={styles.card}>
        <header>
          <a href="/home" aria-label="同芯学园首页"><img className={styles.logo} src="/assets/admin-brand-logo.png" alt="同芯学园" /></a>
          <h1 id="admin-login-title">管理端登录</h1>
        </header>
        <AdminLoginPanel />

        <p className={styles.help}>
          无法登录？请联系机构管理员核对账号或重置密码。
        </p>
        <WebsiteBreadcrumb homeHref="/home" homeLabel="首页" current="管理端登录" />
      </section>
      <footer className="admin-page-footer"><a href="/home" aria-label="同芯学园首页"><img className="footer-badge" src="/assets/footer-badge.webp" alt="同芯学园" /></a><WebsiteFooterLinks /></footer>
    </main>
  );
}
