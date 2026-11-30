import type { Metadata } from "next";
import { Triangle } from "lucide-react";
import Link from "next/link";
import { AdminLoginPanel } from "./login-panel";
import styles from "./login-panel.module.css";

export const metadata: Metadata = { title: "管理端账号登录" };

export default function AdminLoginPage() {
  return (
    <main className={styles.page} id="main-content">
      <section aria-labelledby="admin-login-title" className={styles.card}>
        <a className={styles.brandLink} href="/#visitor-home" aria-label="返回同芯学园首页">
          <img src="/assets/tongxin-logo.png" width={766} height={226} alt="同芯学园" />
        </a>
        <h1 id="admin-login-title">管理端登录</h1>
        <p className={styles.intro}>使用机构发放的账号和密码进入管理工作台。</p>
        <AdminLoginPanel />
        <p className={styles.fontAttribution}>
          本网站使用 OPPO Sans 4.0 字体，版权归 OPPO 广东移动通信有限公司所有。{" "}
          <a href="/fonts/OPPO Sans 4.0 License Notice.txt">字体许可说明</a>
        </p>
        <p className={styles.help}>
          无法登录？请联系所在机构管理员核对账号状态或重置密码。
        </p>
        <Link className={styles.backLink} href="/admin/institution">
          <Triangle aria-hidden="true" className="tongxin-direction" data-direction="left"
            fill="currentColor" focusable="false" size={12} />{" "}
          返回管理工作台
        </Link>
      </section>
    </main>
  );
}
