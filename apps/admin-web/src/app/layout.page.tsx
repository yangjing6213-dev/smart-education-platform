import dynamic from "next/dynamic";
import { InboxButton } from "../../../user-web/src/app/inbox-button";
import { SelectTools } from "../../../user-web/src/app/select-tools";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin-shell.css";
import "../../../../packages/brand-assets/web-interface.css";
import "../../../../packages/brand-assets/workspace-standard.css";

const AdminInboxMessages = dynamic(() => import("./admin-site-inbox").then(module => module.AdminInboxMessages));

export const metadata: Metadata = {
  title: {
    default: "同芯学园机构管理工作台",
    template: "%s | 同芯学园管理端",
  },
  description: "同芯学园机构运营与管理工作台。",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body data-tongxin-web>
        <a className="skip-link" href="#main-content">
          跳到主要内容
        </a>
        {children}
        <InboxButton><AdminInboxMessages /></InboxButton>
        <SelectTools />
      </body>
    </html>
  );
}
