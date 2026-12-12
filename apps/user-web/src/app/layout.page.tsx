import { SelectTools } from "./select-tools";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import "../styles/user-web.css";
import "../../../../packages/brand-assets/web-interface.css";
import "../../../../packages/brand-assets/workspace-standard.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.enhe-tongxin.com"),
  title: {
    default: "同芯学园",
    template: "%s | 同芯学园",
  },
  description: "同芯学园机构公开信息与服务介绍。",
  icons: { icon: { url: "/icon.png", type: "image/png", sizes: "96x96" } },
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
        <SelectTools />
      </body>
    </html>
  );
}
