import zaminexLogo from "../../assets/zaminex-logo.svg";

export function AppSplash() {
  return (
    <div className="fixed inset-0 flex min-h-dvh items-center justify-center bg-background px-6 text-foreground" dir="rtl" role="status" aria-live="polite" aria-busy="true">
      <div className="flex w-64 max-w-full flex-col items-center">
        <img src={zaminexLogo} alt="" className="h-20 w-20" />
        <span className="mt-4 text-3xl font-bold">زمینکس</span>
        <p className="mt-6 text-sm text-muted-foreground">در حال بارگذاری</p>
        <div role="progressbar" aria-label="در حال بارگذاری" className="mt-4 h-1 w-full overflow-hidden rounded-full bg-muted" dir="ltr">
          <div className="zaminex-splash-progress h-full w-1/3 rounded-full bg-primary" />
        </div>
      </div>
    </div>
  );
}
