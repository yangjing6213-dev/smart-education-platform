"use client";

import { TongxinIcon } from "../tongxin-icon";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import stylesOrder from "./workbench/staff-workbench.module.css";
import Link from "next/link";
import { useWebsiteIdentity } from "../website-session-context";
import styles from "../parent/leave/leave-panel.module.css";

const staffLinks = [
  { page: "workbench", href: "/web/staff/workbench", label: "老师工作台", icon: "home" },
  { page: "arrivals", href: "/web/staff/arrivals", label: "登记到校", icon: "school" },
  { page: "attendance", href: "/web/staff/attendance", label: "考勤打卡", icon: "clock" },
  { page: "supplies", href: "/web/staff/supplies", label: "物资申请", icon: "bag" },
  { page: "students", href: "/web/staff/students", label: "班级学生名单", icon: "users" },
  { page: "learning", href: "/web/staff/learning", label: "学习跟进与复核", icon: "book" },
  { page: "binding", href: "/web/staff/binding", label: "关系审核", icon: "users" },
  { page: "daily", href: "/web/staff/daily", label: "工作日报", icon: "file" },
  { page: "monthly", href: "/web/staff/monthly", label: "班级月度总结", icon: "calendar", access: "monthly" },
  { page: "child-monthly", href: "/web/staff/child-monthly", label: "孩子个人月报", icon: "file", access: "monthly" },
  { page: "care", href: "/web/staff/care", label: "发布成长记录", icon: "leaf" },
  { page: "care-review", href: "/web/staff/care-review", label: "成长记录审核", icon: "check" },
  { page: "leave", href: "/web/staff/leave", label: "请假审核", icon: "calendar" },
  { page: "pickup", href: "/web/staff/pickup", label: "接送核验", icon: "pickup", access: "pickup" },
  { page: "resources", href: "/web/staff/resources", label: "教学资源", icon: "book", access: "library" },
  { page: "guides", href: "/web/staff/guides", label: "新老师指南", icon: "book", access: "library" },
] as const;

export function StaffNavigation({
  active,
}: Readonly<{ active: (typeof staffLinks)[number]["page"] }>) {
  const identity = useWebsiteIdentity();
  const libraryOnly = active === "resources" || active === "guides";
  const allowed = new Set(identity?.services.map(service => service.href) ?? []);
  const key = identity?.menuKey && !libraryOnly ? "staff-nav:v1:" + identity.menuKey : "";
  const [expanded, setExpanded] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [moving, setMoving] = useState("");
  const [notice, setNotice] = useState("");
  const press = useRef<{ timer: number; x: number; y: number; held: boolean } | null>(null);
  const suppressClick = useRef(false);
  const navigation = useRef<HTMLElement>(null);
  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }
  useEffect(() => {
    let saved: unknown;
    try { saved = key && JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { saved = []; }
    setOrder(Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : []);
    setMoving("");
    return cancelPress;
  }, [key]);
  useEffect(() => {
    const menu = navigation.current;
    const current = menu?.querySelector('a[aria-current="page"]');
    if (!expanded && menu && current) {
      const box = current.getBoundingClientRect();
      const bounds = menu.getBoundingClientRect();
      if (box.left < bounds.left || box.right > bounds.right - 16) {
        menu.scrollLeft += box.left - bounds.left;
      }
    }
  }, [active, order, expanded]);
  if (!identity || identity.role !== "staff") return null;
  const entries = [
    ...staffLinks.filter(link => {
      if (libraryOnly && link.page !== "resources" && link.page !== "guides") return false;
      return link.page === "learning" ? allowed.has("/web/staff/care") : allowed.has(link.href);
    }),
    { page: "help", href: "/web/usage-guide", label: "使用指导", icon: "info" as const },
    { page: "account", href: "/web/account", label: "我的账号", icon: "user" as const },
  ];
  const rank = (id: string) => order.includes(id) ? order.indexOf(id) : order.length;
  const links = entries.sort((a, b) => rank(a.page) - rank(b.page));
  function save(next: string[]) {
    setOrder(next);
    setMoving("");
    try {
      if (key) localStorage.setItem(key, JSON.stringify(next));
      setNotice(next.length ? "菜单顺序已更新" : "已恢复默认顺序");
    } catch {
      setNotice("当前浏览器不允许保存，排序仅在本页有效");
    }
  }
  function move(id: string, index: number) {
    const next = links.map(link => link.page);
    const previous = next.indexOf(id);
    if (previous < 0 || index < 0 || index >= next.length) return;
    next.splice(previous, 1);
    next.splice(index, 0, id);
    save(next);
  }
  function begin(event: PointerEvent<HTMLAnchorElement>, id: string) {
    suppressClick.current = false;
    if (libraryOnly || moving || !event.isPrimary || event.button !== 0) return;
    cancelPress();
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.held = true;
      suppressClick.current = true;
      setMoving(id);
      setExpanded(true);
    }, 450);
    press.current = { x: event.clientX, y: event.clientY, timer, held: false };
  }
  const selected = links.find(item => item.page === moving);
  return (
    <div className={stylesOrder.menu} data-open={expanded || undefined}>
      {!libraryOnly && (
        <button type="button" className={stylesOrder.toggle}
          aria-controls="staff-task-links" aria-expanded={expanded}
          onClick={() => { setMoving(""); setExpanded(!expanded); }}>
          {expanded ? "收起菜单" : "全部工作"}
        </button>
      )}
    <nav ref={navigation} id="staff-task-links" className={styles.sidebar} aria-label="老师任务" data-library-navigation={libraryOnly || undefined}
      onKeyDown={event => { if (event.key === "Escape") { setMoving(""); setExpanded(false); } }}>
      <p>老师任务</p>
      {links.map(({ page, icon, href, label }, index) => (
        <Link
          aria-current={active === page ? "page" : undefined}
          key={href}
          href={href}
          prefetch={false}
          draggable={false}
          data-moving={page === moving || undefined}
          data-staff-pickup-navigation={page === "pickup" ? "" : undefined}
          data-staff-care-entry={page === "care" ? "" : undefined}
          data-staff-care-review-entry={page === "care-review" ? "" : undefined}
          data-staff-daily-entry={page === "daily" ? "" : undefined}
          data-staff-monthly-entry={page === "monthly" ? "" : undefined}
          data-staff-learning-entry={page === "learning" ? "" : undefined}
          data-staff-pickup-entry={page === "pickup" ? "" : undefined}
          title={libraryOnly ? undefined : "长按后选择新位置，或使用 Alt + 左右方向键排序"}
          aria-keyshortcuts={libraryOnly ? undefined : "Alt+ArrowLeft Alt+ArrowRight"}
          onPointerDown={event => begin(event, page)}
          onPointerMove={event => {
            const start = press.current;
            if (start && !start.held && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelPress();
          }}
          onPointerUp={cancelPress}
          onPointerLeave={cancelPress}
          onPointerCancel={cancelPress}
          onContextMenu={event => { if (!libraryOnly && (press.current || selected)) event.preventDefault(); }}
          onClick={event => {
            if (suppressClick.current && event.detail) {
              suppressClick.current = false;
              event.preventDefault();
            } else if (selected) {
              event.preventDefault();
              move(moving, index);
            }
          }}
          onKeyDown={event => {
            if (!libraryOnly && event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
              event.preventDefault();
              setExpanded(true);
              move(page, index + (event.key === "ArrowLeft" ? -1 : 1));
            }
          }}
        >
          <TongxinIcon name={icon} size={18} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
      {!libraryOnly && (expanded || notice) && <div className={stylesOrder.sortHint} aria-live="polite">
        {selected ? <>正在调整「{selected.label}」，点击目标位置
          <button type="button" onClick={() => setMoving("")}>取消</button></> :
          <>{notice || "长按菜单后点选新位置"}{order.length > 0 && <button type="button" onClick={() => save([])}>恢复默认顺序</button>}</>}
      </div>}
    </div>
  );
}
