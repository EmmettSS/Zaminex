import React, { useState, useEffect, useCallback, useRef } from "react";
import { cx } from "../../shared/lib/utils";
import { BadgeV } from "../../shared/lib/types";
import { LayoutDashboard, Building2, FileText, CheckSquare, BellRing, Calendar, Users, User, Activity, Settings, LogOut, Zap, Plus, ArrowUpRight, Lock, Mail, Search, Command, Bell, Menu, PanelRightClose, PanelRightOpen } from "lucide-react";
import { Badge } from "../../shared/components/ui/Badge";
import { Btn } from "../../shared/components/ui/Btn";
import { Input } from "../../shared/components/ui/Input";
import { Card } from "../../shared/components/ui/Card";
import { ProfileAvatar } from "../../shared/components/ui/ProfileAvatar";
import { PageHeader } from "../../shared/components/ui/PageHeader";
import { EmptyState } from "../../shared/components/ui/EmptyState";
import { ConfirmModal } from "../../shared/components/ConfirmModal";
import { toast } from "../../shared/lib/utils";
import { PasswordResetModal } from "../../shared/components/PasswordResetModal";
import { Page, Role } from "../../shared/lib/types";
import { roleLabel } from "../../shared/lib/permissions";
import { ThemeModeSwitch } from "../../shared/components/ThemeModeSwitch";
function TopBar({ userName, userImageUrl, role, onCmd, onNotif, onMenu, collapsed, onToggleSidebar, notifOpen, unreadCount = 0 }: { userName: string; userImageUrl?: string | null; role: Role; onCmd: () => void; onNotif: () => void; onMenu: () => void; collapsed: boolean; onToggleSidebar: () => void; notifOpen: boolean; unreadCount?: number }) {
  return (
    <header dir="rtl" className="crm-topbar h-[var(--crm-header-height)] min-h-[var(--crm-header-height)] bg-card border-b border-border flex items-center gap-4 px-4 py-3 md:px-6 flex-shrink-0" style={{ boxShadow: "var(--shadow-sm)" }}>
      <button type="button" onClick={onMenu} aria-label="منوی اصلی" className="crm-topbar__menu md:hidden shrink-0 w-11 h-11 rounded-xl hover:bg-secondary flex items-center justify-center text-muted-foreground transition-colors"><Menu size="1.125rem" /></button>
      <button type="button" onClick={onToggleSidebar} aria-label={collapsed ? "باز کردن سایدبار" : "جمع کردن سایدبار"} title={collapsed ? "باز کردن سایدبار" : "جمع کردن سایدبار"} aria-expanded={!collapsed} className="hidden md:flex w-[2.75rem] h-[2.75rem] shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        {collapsed ? <PanelRightOpen size="1.25rem" /> : <PanelRightClose size="1.25rem" />}
      </button>
      <button type="button" onClick={onCmd} aria-label="جستجو در صفحات" className="crm-topbar__search flex items-center gap-3 flex-1 min-w-0 max-w-xs min-h-11 text-sm text-muted-foreground bg-secondary hover:bg-muted rounded-xl px-3.5 py-2 transition-colors">
        <Search size="1rem" /><span className="flex-1 min-w-0 truncate text-right">جستجو در صفحات…</span>
        <div className="flex shrink-0 items-center gap-1"><kbd className="text-xs bg-card border border-border rounded-md px-1.5 py-0.5"><Command size="1rem" /></kbd><kbd className="text-xs bg-card border border-border rounded-md px-1.5 py-0.5">K</kbd></div>
      </button>
      <div className="crm-topbar__account flex items-center gap-4 ml-auto min-w-0">
        <div className="crm-topbar__alerts relative shrink-0">
          <button type="button" onClick={onNotif} aria-label={unreadCount > 0 ? `اعلان‌ها، ${unreadCount} خوانده‌نشده` : "اعلان‌ها"} aria-expanded={notifOpen} className="relative w-11 h-11 rounded-xl hover:bg-secondary flex items-center justify-center text-muted-foreground transition-colors">
            <Bell size="1rem" />
            {unreadCount > 0 && <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-primary" />}
          </button>
        </div>
        <div className="crm-topbar__identity flex min-w-0 items-center gap-3 pr-4 border-r border-border min-h-11">
          <ProfileAvatar imageUrl={userImageUrl} initials={userName.split(" ").map((w) => w[0]).join("").slice(0, 2)} size="sm" />
          <div className="flex min-w-0 flex-col gap-1 text-right">
            <p title={userName} className="max-w-48 truncate text-xs font-semibold leading-5">{userName}</p>
            <p title={roleLabel(role)} className="max-w-48 truncate text-xs text-muted-foreground leading-5">{roleLabel(role)}</p>
          </div>
        </div>
      </div>
      {/* Rendered after the identity cluster so the switch sits at the opposite (left) end of the RTL header. */}
      <ThemeModeSwitch />
    </header>
  );
}


export { TopBar };
