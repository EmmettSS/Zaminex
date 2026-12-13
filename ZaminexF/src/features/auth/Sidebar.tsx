import { useWorkflowPolicy, showReception } from "../crm/lib/workflowPolicy";
import React, { useState } from "react";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import zaminexLogo from "../../assets/zaminex-logo.svg";
import { cx } from "../../shared/lib/utils";
import { ProfileAvatar } from "../../shared/components/ui/ProfileAvatar";
import { buildAppPath } from "../../shared/lib/appRouting";
import type { Page, Role } from "../../shared/lib/types";
import { roleLabel, usePermissions } from "../../shared/lib/permissions";
import { getNavigationGroups, isSettingsPage, navigationStorageKey, readExpandedGroups } from "../../shared/lib/navigation";
import type { NavigationGroupId } from "../../shared/lib/navigation";

type SidebarProps = {
  role: Role;
  page: Page;
  navigate: (page: Page) => void;
  collapsed: boolean;
  setCollapsed: (value: boolean) => void;
  userName: string;
  userId?: string;
  userImageUrl?: string | null;
  onLogout: () => void;
  ticketUnreadCount?: number;
  pendingReviewCount?: number;
};

function loadExpanded(key: string): NavigationGroupId[] {
  try {
    return typeof window === "undefined" ? ["workspace"] : readExpandedGroups(window.localStorage, key);
  } catch {
    return ["workspace"];
  }
}

function itemMatchesPage(itemPage: Page, activePage: Page): boolean {
  // Registration now starts from the owning list instead of a separate sidebar entry.
  if (itemPage === "tickets-received" && ["tickets-sent", "tickets-all", "create-ticket"].includes(activePage)) return true;
  return itemPage === activePage || (
    itemPage === "crm-property-cases" && (activePage === "add-property" || activePage === "crm-property-register")
  );
}

export function Sidebar({ role, page, navigate, collapsed, setCollapsed, userName, userId, userImageUrl, onLogout, ticketUnreadCount = 0, pendingReviewCount = 0 }: SidebarProps) {
  const { permissions } = usePermissions();
  const policy = useWorkflowPolicy();
  const sections = getNavigationGroups(role, permissions).map(section => ({...section, items: section.items.filter(item => item.page !== "crm-inbox" || showReception(policy))})).filter(section => section.items.length);
  const currentIsListed = sections.some(section => section.items.some(item => itemMatchesPage(item.page, page)));
  const settingsActive = isSettingsPage(page) && !currentIsListed;
  const storageKey = navigationStorageKey(userId || `${role}:${userName}`);
  const [expansion, setExpansion] = useState(() => ({ key: storageKey, groups: loadExpanded(storageKey) }));
  const expanded = expansion.key === storageKey ? expansion.groups : loadExpanded(storageKey);

  const navigateLink = (event: React.MouseEvent<HTMLAnchorElement>, target: Page) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(target);
  };

  const toggle = (id: NavigationGroupId) => {
    const groups = expanded.includes(id) ? expanded.filter((value) => value !== id) : [...expanded, id];
    setExpansion({ key: storageKey, groups });
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(groups));
    } catch {
      return;
    }
  };

  return (
    <aside style={{ "--primary": "var(--sidebar-primary)", "--primary-foreground": "var(--sidebar-primary-foreground)" } as React.CSSProperties} className={cx("flex flex-col h-full bg-sidebar text-sidebar-foreground transition-all duration-200 flex-shrink-0", collapsed ? "w-[4rem]" : "w-[18rem]")}>
      <div className={cx("flex items-center gap-2.5 py-2 border-b border-sidebar-border h-[var(--crm-header-height)] min-h-[var(--crm-header-height)] shrink-0", collapsed ? "px-2" : "px-4")}>
        <img src={zaminexLogo} alt="لوگوی زمینکس" className={cx("object-contain flex-shrink-0", collapsed ? "w-12 h-12" : "w-16 h-16")} />
        {!collapsed && <div className="flex-1 min-w-0"><span className="text-sidebar-accent-foreground font-bold text-sm tracking-tight">زمینکس</span><p className="text-sidebar-foreground/70 text-xs leading-none">سیستم‌عامل املاک</p></div>}
      </div>
      <nav aria-label="منوی اصلی" className="flex-1 overflow-y-auto py-3 px-2 flex flex-col gap-2">
        {sections.map((section) => {
          const open = expanded.includes(section.id);
          const active = section.items.some((item) => itemMatchesPage(item.page, page));
          const Icon = section.icon;
          const panelId = `navigation-${section.id}`;
          return (
            <section key={section.id} aria-labelledby={`${panelId}-heading`} className={cx(
              "rounded-xl border transition-colors",
              active ? "border-sidebar-primary/40 bg-sidebar-accent" : open && !collapsed ? "border-sidebar-border bg-sidebar-accent/50" : "border-transparent",
            )}>
              <button id={`${panelId}-heading`} type="button" aria-label={section.heading} title={collapsed ? section.heading : undefined} aria-expanded={open && !collapsed} aria-controls={panelId}
                onClick={() => { if (collapsed) setCollapsed(false); if (collapsed && open) return; toggle(section.id); }}
                className={cx("w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-right transition-colors text-xs font-semibold", active || open ? "text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                <Icon size="1rem" className={active ? "text-sidebar-primary shrink-0" : "shrink-0"} />
                {!collapsed && <><span className="flex-1">{section.heading}</span>{active && !open && <span aria-hidden="true" title="صفحهٔ جاری" className="h-2 w-2 shrink-0 rounded-full bg-sidebar-primary" />}<ChevronDown size="1rem" className={cx("transition-transform", open ? "rotate-0" : "rotate-90")} /></>}
              </button>
              {/* The inset rail keeps children visibly attached to their parent group. */}
              <div id={panelId} hidden={collapsed || !open} className="flex flex-col gap-1 mt-1 mb-2 mr-4 ml-2 pr-2 border-r border-sidebar-border">
                {section.items.map((item, index) => {
                  const isCurrent = itemMatchesPage(item.page, page);
                  return (
                    <React.Fragment key={item.page}>
                      {/* Every entry shares one padding, so the group reads as a single aligned column;
                          the thin divider keeps related entries together. */}
                      {item.separatorBefore && index > 0 ? <div role="separator" className="mx-1 my-1 border-t border-sidebar-border" /> : null}
                      <a href={buildAppPath(item.page)} aria-label={item.label} aria-current={isCurrent ? "page" : undefined} onClick={(event) => navigateLink(event, item.page)}
                        className={cx("w-full flex items-center gap-2 px-3 py-2 rounded-lg border text-right text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-primary", isCurrent ? "border-sidebar-primary/40 bg-sidebar-primary/15 text-sidebar-primary font-semibold" : "border-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                        <span className="flex-1 min-w-0">
                          <span className="block">{item.label}</span>
                        </span>
                        {isCurrent && <span aria-hidden="true" title="صفحهٔ جاری" className="h-2 w-2 shrink-0 rounded-full bg-sidebar-primary" />}
                        {item.page === "crm-reviews" && pendingReviewCount > 0 && <span aria-label="در انتظار تأیید" className="bg-amber-500/90 text-slate-950 font-bold px-1.5 py-0.5 rounded-full">{pendingReviewCount.toLocaleString("fa-IR")}</span>}
                        {item.page === "tickets-received" && ticketUnreadCount > 0 && <span aria-label="تیکت خوانده‌نشده" className="bg-sidebar-primary text-sidebar-primary-foreground px-1.5 py-0.5 rounded-full">{ticketUnreadCount.toLocaleString("fa-IR")}</span>}
                      </a>
                    </React.Fragment>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>
      <div className="p-3 border-t border-sidebar-border space-y-1">
        <a href={buildAppPath("settings-workspace")} aria-current={settingsActive ? "page" : undefined} aria-label="تنظیمات" onClick={(event) => navigateLink(event, "settings-workspace")}
          className={cx("w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-sm", settingsActive ? "bg-sidebar-primary/15 text-sidebar-primary" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
          <Settings size="1rem" />{!collapsed && <><span className="font-medium flex-1 text-right">تنظیمات</span>{settingsActive && <span aria-hidden="true" title="صفحهٔ جاری" className="h-2 w-2 shrink-0 rounded-full bg-sidebar-primary" />}</>}
        </a>
        <button type="button" aria-label="خروج" onClick={onLogout} className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors text-sm"><LogOut size="1rem" />{!collapsed && <span className="font-medium">خروج</span>}</button>
        {!collapsed && <a href={buildAppPath("my-profile")} onClick={(event) => navigateLink(event, "my-profile")} className="w-full flex items-center gap-2.5 px-2.5 pt-2 mt-1 border-t border-sidebar-border text-right">
          <ProfileAvatar imageUrl={userImageUrl} initials={userName.split(" ").map((word) => word[0]).join("").slice(0, 2)} size="sm" />
          <span className="flex-1 min-w-0"><span className="block text-xs font-semibold text-sidebar-accent-foreground truncate">{userName}</span><span className="block text-xs text-sidebar-foreground/70">{roleLabel(role)}</span></span>
        </a>}
      </div>
    </aside>
  );
}
