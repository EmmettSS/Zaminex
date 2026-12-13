import React from "react";
import { cx } from "../../lib/utils";
import { Building2, LayoutDashboard, FileText, CheckSquare, Users, BarChart3, Settings, Bell, Search, LogOut, Plus, ChevronLeft, ChevronDown, ChevronRight, Clock, CheckCircle2, AlertCircle, MoreHorizontal, MapPin, Eye, Edit2, Trash2, Archive, Phone, Mail, Calendar, TrendingUp, Activity, Command, Star, List, LayoutGrid, Download, Shield, User, Lock, Key, RefreshCw, Circle, Zap, Target, Award, Upload, Check, AlertTriangle, Info, XCircle, Loader2, CircleCheck, TriangleAlert, Columns, Send, BellRing, X, ChevronUp, SlidersHorizontal, ArrowUpRight, Layers, MessageSquare, Sparkles, GripVertical, MoreVertical, Building, History, Flame, Image } from "lucide-react";
import { BadgeV } from "../../lib/types";

function Card({ children, className, onClick, hover, variant = "panel" }: { children: React.ReactNode; className?: string; onClick?: (e: React.MouseEvent<HTMLDivElement>) => void; hover?: boolean; variant?: "panel" | "layout" }) {
  return (
    <div data-surface={variant} onClick={onClick} className={cx(variant === "layout" ? "min-w-0" : "bg-card rounded-2xl border border-border", hover && "cursor-pointer hover:shadow-md transition-shadow duration-200", className)} style={variant === "layout" ? undefined : { boxShadow: "var(--shadow-md)" }}>
      {children}
    </div>
  );
}

export { Card };
