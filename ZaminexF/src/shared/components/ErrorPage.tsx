import { Component, useEffect, type ReactNode } from 'react';
import { Home, RefreshCw } from 'lucide-react';

import zaminexLogo from '../../assets/zaminex-logo.svg';

const errors = {
  403: ['۴۰۳', 'اجازه ورود به این بخش را ندارید', 'برای دسترسی به این بخش، با مسئول سامانه هماهنگ کنید یا به خانه برگردید.'],
  404: ['۴۰۴', 'صفحه پیدا نشد', 'شاید آدرس تغییر کرده یا این صفحه دیگر وجود ندارد. از خانه مسیرتان را دوباره پیدا کنید.'],
  500: ['۵۰۰', 'در نمایش صفحه مشکلی پیش آمد', 'در حال حاضر امکان نمایش این صفحه نیست. کمی بعد دوباره تلاش کنید.'],
  503: ['۵۰۳', 'سرویس موقتاً در دسترس نیست', 'فعلاً امکان پاسخ‌گویی وجود ندارد. لطفاً چند لحظه دیگر دوباره تلاش کنید.'],
};

export function ErrorPage({ status = 500, onRetry }: { status?: keyof typeof errors; onRetry?: () => void }) {
  const [code, title, description] = errors[status];
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} | زمینکس`;
    return () => { document.title = previousTitle; };
  }, [title]);
  return (
    <section dir="rtl" aria-labelledby="error-page-title" className="flex min-h-[70vh] items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b border-border px-8 py-5 text-lg font-bold"><img src={zaminexLogo} alt="" className="h-16 w-16 shrink-0 object-contain" />زمینکس</div>
        <div className="grid items-center gap-10 p-8 md:grid-cols-2 md:p-12">
          <div aria-hidden="true" className="flex min-h-64 flex-col items-center justify-center rounded-2xl bg-primary/5 py-6 text-primary">
            <div className="text-6xl font-bold leading-tight tracking-widest">{code}</div>
            <svg viewBox="0 0 320 160" fill="none" className="mt-4 h-36 w-full"><path d="M24 142h272" stroke="currentColor" strokeOpacity=".2" strokeWidth="2"/><path d="M84 140V75l76-49 76 49v65" fill="currentColor" fillOpacity=".06" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/><path d="m68 80 92-60 92 60" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><rect x="141" y="91" width="38" height="50" rx="4" stroke="currentColor" strokeWidth="2"/><rect x="103" y="83" width="22" height="25" rx="3" stroke="currentColor" strokeWidth="2"/><rect x="195" y="83" width="22" height="25" rx="3" stroke="currentColor" strokeWidth="2"/><circle cx="271" cy="39" r="13" fill="currentColor" fillOpacity=".12"/></svg>
          </div>
          <div><p className="mb-3 text-xs text-muted-foreground">یک توقف کوتاه در مسیر شما</p><h1 id="error-page-title" className="mb-4 text-page-title font-bold leading-relaxed">{title}</h1><p className="mb-7 text-sm leading-8 text-muted-foreground">{description}</p>
            <div className="flex flex-wrap gap-3">
              <a href="/" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"><Home size={17} aria-hidden="true" />بازگشت به خانه</a>
              {status >= 500 && <button type="button" onClick={onRetry ?? (() => window.location.reload())} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-5 py-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"><RefreshCw size={17} aria-hidden="true" />تلاش دوباره</button>}
            </div>
          </div>
        </div>
        <div className="border-t border-border px-8 py-4 text-xs text-muted-foreground">اگر مشکل ادامه داشت، با مسئول سامانه در ارتباط باشید.</div>
      </div>
    </section>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <ErrorPage /> : this.props.children; }
}
