import React, { useState, useCallback, useEffect, useRef } from "react";
import { cx } from "../lib/utils";
import { BadgeV } from "../lib/types";
import { ChevronLeft, ChevronRight, ChevronDown, Check, X, Archive, Trash2, Download, RefreshCw, Clock, Building2, Eye, Edit2, CheckCircle2, MoreVertical, MapPin, User, Lock, Key, Send, Loader2, Shield, Filter, Plus, CheckSquare, BellRing, LayoutDashboard, FileText, Users, Activity, Settings, LogOut } from "lucide-react";
import { Badge } from "./ui/Badge";
import { Btn } from "./ui/Btn";
import { Card } from "./ui/Card";
import { ProfileAvatar } from "./ui/ProfileAvatar";
import { Input } from "./ui/Input";
import { SelectField } from "./ui/SelectField";
import { KpiCard } from "./ui/KpiCard";
import { PageHeader } from "./ui/PageHeader";
import { EmptyState } from "./ui/EmptyState";
import { toast } from "../lib/utils";
import { createPortal } from "react-dom";
function ActionMenu({ actions, label = "عملیات بیشتر" }: { actions: { label: string; icon: React.ReactNode; onClick: () => void; danger?: boolean }[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: string; left: string }>({ top: "0rem", left: "0rem" });

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const menuWidth = menuRef.current?.offsetWidth || 12 * rootSize;
    const menuHeight = menuRef.current?.offsetHeight || (actions.length * 2.625 + 0.5) * rootSize;

    let top = rect.bottom + 0.25 * rootSize;
    if (top + menuHeight > window.innerHeight - 0.5 * rootSize) {
      top = rect.top - menuHeight - 0.25 * rootSize;
    }

    let left = rect.right - menuWidth;
    if (left < 0.5 * rootSize) left = 0.5 * rootSize;

    setCoords({ top: `${Math.max(0, top) / rootSize}rem`, left: `${left / rootSize}rem` });
  }, [actions.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleScroll = () => setOpen(false);
    const handleResize = () => setOpen(false);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target as Node) &&
        menuRef.current && !menuRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
      >
        <MoreVertical size="1rem" />
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          style={{ position: "fixed", top: coords.top, left: coords.left, zIndex: 9999 }}
          className="w-48 bg-card rounded-xl border border-border shadow-lg py-1 overflow-hidden"
        >
          {actions.map((a) => (
            <button
              key={a.label}
              onClick={(e) => { e.stopPropagation(); triggerRef.current?.focus(); a.onClick(); setOpen(false); }}
              className={cx(
                "w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-right transition-colors",
                a.danger ? "text-destructive hover:bg-red-50 dark:hover:bg-red-500/12" : "text-foreground hover:bg-secondary"
              )}
            >
              <span className="flex-1 text-right">{a.label}</span>{a.icon}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}


export { ActionMenu };
