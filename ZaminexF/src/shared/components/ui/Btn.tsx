import React from "react";
import { cx } from "../../lib/utils";
import { Building2, LayoutDashboard, FileText, CheckSquare, Users, BarChart3, Settings, Bell, Search, LogOut, Plus, ChevronLeft, ChevronDown, ChevronRight, Clock, CheckCircle2, AlertCircle, MoreHorizontal, MapPin, Eye, Edit2, Trash2, Archive, Phone, Mail, Calendar, TrendingUp, Activity, Command, Star, List, LayoutGrid, Download, Shield, User, Lock, Key, RefreshCw, Circle, Zap, Target, Award, Upload, Check, AlertTriangle, Info, XCircle, Loader2, CircleCheck, TriangleAlert, Columns, Send, BellRing, X, ChevronUp, SlidersHorizontal, ArrowUpRight, Layers, MessageSquare, Sparkles, GripVertical, MoreVertical, Building, History, Flame, Image } from "lucide-react";
import { BadgeV } from "../../lib/types";

function Btn({ children, variant = "primary", size = "md", onClick, disabled, type = "button", className, fullWidth }: {
  children: React.ReactNode; variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "xs" | "sm" | "md" | "lg"; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; disabled?: boolean;
  type?: "button" | "submit"; className?: string; fullWidth?: boolean; title?: string;
}) {
  const v: Record<string, string> = {
    primary: "bg-primary text-primary-foreground hover:opacity-90 shadow-sm dark:border dark:border-primary/60 dark:bg-primary/25 dark:text-foreground dark:hover:bg-primary/35",
    secondary: "bg-primary/[0.03] text-foreground hover:bg-primary/[0.07] border border-primary/15 hover:border-primary/30 shadow-sm dark:border-primary/25 dark:bg-primary/[0.07] dark:text-foreground dark:hover:border-primary/40 dark:hover:bg-primary/15",
    ghost: "bg-transparent text-foreground hover:bg-secondary",
    danger: "bg-destructive text-destructive-foreground hover:opacity-90 shadow-sm",
    outline: "bg-primary/[0.03] text-foreground border border-primary/15 hover:border-primary/30 hover:bg-primary/[0.07] shadow-sm dark:border-primary/25 dark:bg-primary/[0.07] dark:text-foreground dark:hover:border-primary/40 dark:hover:bg-primary/15",
  };
  const s: Record<string, string> = {
    xs: "min-h-10 px-2.5 py-1 text-xs gap-1.5 rounded-lg", sm: "min-h-11 px-3.5 py-1.5 text-xs gap-1.5 rounded-lg",
    md: "min-h-11 px-4 py-2 text-sm gap-2 rounded-xl", lg: "min-h-12 px-5 py-2.5 text-sm gap-2 rounded-xl",
  };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={cx("inline-flex items-center justify-center font-semibold transition-all duration-150 enabled:active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed", v[variant], s[size], fullWidth && "w-full", className)}>
      {children}
    </button>
  );
}

export { Btn };
