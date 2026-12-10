import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hasPlatformOwnerSession } from "../owner-session";
import styles from "../owner.module.css";
import { OwnerLoginForm } from "./owner-login-form";

export const metadata: Metadata = {
  title: { absolute: "ENHE 平台所有者登录" },
  description: "ENHE 平台机构与授权管理登录。",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function PlatformOwnerLoginPage() {
  if (await hasPlatformOwnerSession()) redirect("/admin/owner");

  return (
    <main id="main-content" className={styles.signInPage}>
      <section className={styles.signInCard} aria-labelledby="platform-sign-in-title">
        <header className={styles.signInHeading}>
          <p className={styles.brand}>ENHE</p>
          <h1 id="platform-sign-in-title">平台所有者登录</h1>
          <p>统一管理机构和授权。</p>
        </header>
        <OwnerLoginForm />
      </section>
    </main>
  );
}
