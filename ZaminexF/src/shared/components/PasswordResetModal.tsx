import { useErrorState } from "../lib/useErrorState";
import { apiFetch } from "../lib/apiClient";
import React, { useState, useCallback, useEffect, useRef } from "react";
import { cx } from "../lib/utils";
import { BadgeV } from "../lib/types";
import { ChevronLeft, ChevronRight, ChevronDown, Check, X, Archive, Trash2, Download, RefreshCw, Clock, Building2, Eye, Edit2, MoreVertical, MapPin, User, Lock, Key, Send, Loader2, Shield, Filter, Plus, CheckSquare, BellRing, LayoutDashboard, FileText, Users, Activity, Settings, LogOut } from "lucide-react";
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
import { getCsrfToken, readJson, apiErrorMessage } from "../lib/apiClient";
import { createPortal } from "react-dom";
function PasswordResetModal({ open, onClose, csrfToken }: { open: boolean; onClose: () => void; csrfToken?: string }) {
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useErrorState("");

  const handleSubmit = async () => {
    if (!username.trim()) {
      setError("نام کاربری الزامی است");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await apiFetch("/common/api/password-reset-request/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCsrfToken(csrfToken),
        },
        credentials: "include",
        body: JSON.stringify({ username: username.trim() }),
      });

      const data = await readJson(res).catch(() => null);
      if (res.ok) {
        setSuccess(true);
        toast({type: 'success', message: 'درخواست شما با موفقیت ثبت شد. مدیران سیستم به زودی با شما تماس خواهند گرفت.'});
        setTimeout(() => {
          onClose();
          setSuccess(false);
          setUsername("");
        }, 2000);
      } else {
        setError(apiErrorMessage(data, "خطا در ارسال درخواست"));
      }
    } catch (err) {
      setError("خطا در ارتباط با سرور");
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <Card className="w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/18 flex items-center justify-center flex-shrink-0">
              <Lock size="1.125rem" className="text-amber-600 dark:text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-bold">فراموشی رمز عبور</h3>
              <p className="text-xs text-muted-foreground mt-0.5">درخواست تغییر رمز عبور حساب کاربری</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-secondary rounded-lg transition-colors flex-shrink-0">
            <X size="1rem" />
          </button>
        </div>

        {success ? null : (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-2 block">
                نام کاربری خود را وارد کنید <span className="text-primary">*</span>
              </label>
              <div className="relative">
                <User size="1rem" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError("");
                  }}
                  placeholder="مثال: ali_mohammadi"
                  className="w-full rounded-xl border border-input bg-input-background pr-10 pl-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-all focus:ring-2 focus:ring-ring focus:border-primary"
                />
              </div>
              {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
            </div>

            <div className="rounded-xl bg-blue-50 dark:bg-blue-500/12 border border-blue-200 dark:border-blue-500/35 p-3">
              <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
                <strong>توجه:</strong> پس از ارسال درخواست، مدیران سیستم رمز عبور جدیدی برای شما تنظیم خواهند کرد.
              </p>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <Btn variant="secondary" size="sm" onClick={onClose}>انصراف</Btn>
              <Btn variant="primary" size="sm" onClick={handleSubmit} disabled={loading || !username.trim()}>
                {loading ? <><Loader2 size="1rem" className="animate-spin" />در حال ارسال...</> : <><Send size="1rem" />ارسال درخواست</>}
              </Btn>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}


export { PasswordResetModal };
