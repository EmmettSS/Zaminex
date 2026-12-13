import { UnifiedSelect } from "./UnifiedSelect";
import React from "react";
import { cx } from "../../lib/utils";
import {
  Building2,
  LayoutDashboard,
  FileText,
  CheckSquare,
  Users,
  BarChart3,
  Settings,
  Bell,
  Search,
  LogOut,
  Plus,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  MoreHorizontal,
  MapPin,
  Eye,
  Edit2,
  Trash2,
  Archive,
  Phone,
  Mail,
  Calendar,
  TrendingUp,
  Activity,
  Command,
  Star,
  List,
  LayoutGrid,
  Download,
  Shield,
  User,
  Lock,
  Key,
  RefreshCw,
  Circle,
  Zap,
  Target,
  Award,
  Upload,
  Check,
  AlertTriangle,
  Info,
  XCircle,
  Loader2,
  CircleCheck,
  TriangleAlert,
  Columns,
  Send,
  BellRing,
  X,
  ChevronUp,
  SlidersHorizontal,
  ArrowUpRight,
  Layers,
  MessageSquare,
  Sparkles,
  GripVertical,
  MoreVertical,
  Building,
  History,
  Flame,
  Image,
} from "lucide-react";
import { BadgeV } from "../../lib/types";
import { FieldHint } from "./FieldHint";

function SelectField({
  label,
  value,
  onChange,
  options,
  required,
  placeholder,
  error,
  disabled,
  hint,
  hideLabel = false,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { label: string; value: string }[];
  required?: boolean;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  hint?: string;
  hideLabel?: boolean;
}) {
  const id = React.useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label
          htmlFor={id}
          className={cx(
            hideLabel ? "sr-only" : "text-sm font-medium text-foreground",
            disabled && "text-muted-foreground",
          )}
        >
          {label}
          {required && <span className="text-primary mr-1">*</span>}
        </label>
      )}
      <UnifiedSelect
        id={id}
        aria-label={label || placeholder}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={cx(
          "w-full rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring focus:border-primary",
          disabled && "opacity-50 cursor-not-allowed",
        )}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </UnifiedSelect>
      {hint ? <FieldHint id={hintId}>{hint}</FieldHint> : null}
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export { SelectField };
