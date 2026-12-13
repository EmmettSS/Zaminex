import { setRequestAccess } from "./shared/lib/requestPermissions";
import { ToastContainer } from "./shared/components/ui/ToastContainer";
import { lazy, Suspense } from "react";
import { AppSplash } from "./shared/components/AppSplash";
import { createRoot } from "react-dom/client";

const RequestOffersPage = lazy(() => import("./features/propertyFiles/pages/RequestOffersPage"));
const App = lazy(() => import("./app/App.tsx"));
const PublicPropertyFilesPage = lazy(() =>
  import("./features/propertyFiles/pages/PublicPropertyFilesPage.tsx").then((module) => ({ default: module.PublicPropertyFilesPage })),
);
const PublicPropertyFileDetailPage = lazy(() =>
  import("./features/propertyFiles/pages/PublicPropertyFileDetailPage.tsx").then((module) => ({ default: module.PublicPropertyFileDetailPage })),
);
import { setSessionAuthenticated } from "./shared/lib/apiClient";
import "./styles/index.css";
import { AppThemeProvider } from "./shared/components/AppThemeProvider";
import { applySavedThemePreference } from "./shared/lib/appTheme";


const initialDataElement = document.getElementById("initial-data");
const initialData = initialDataElement
  ? JSON.parse(initialDataElement.textContent || "{}")
  : { isAuthenticated: false, role: null, userName: "", currentConsultantId: null, initialPage: "login" };

setSessionAuthenticated(Boolean(initialData.isAuthenticated));
setRequestAccess({ authenticated: Boolean(initialData.isAuthenticated), role: initialData.role, permissions: initialData.permissions ?? null });

const publicPropertyFilesRoot = document.getElementById("public-property-files-root");
const publicPropertyFileDetailRoot = document.getElementById("public-property-file-detail-root");
applySavedThemePreference(initialData.brandTheme);

if (document.getElementById("request-offers-root")) {
  createRoot(document.getElementById("request-offers-root")!).render(<AppThemeProvider><Suspense fallback={<AppSplash />}><RequestOffersPage /></Suspense><ToastContainer /></AppThemeProvider>);
} else if (publicPropertyFilesRoot) {
  createRoot(publicPropertyFilesRoot).render(
    <AppThemeProvider>
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری…</div>}>
        <PublicPropertyFilesPage />
      </Suspense>
      <ToastContainer />
    </AppThemeProvider>
  );
} else if (publicPropertyFileDetailRoot) {
  createRoot(publicPropertyFileDetailRoot).render(
    <AppThemeProvider>
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری…</div>}>
        <PublicPropertyFileDetailPage isAuthenticated={Boolean(initialData.isAuthenticated)} />
      </Suspense>
      <ToastContainer />
    </AppThemeProvider>
  );
} else {
  const appRoot = document.getElementById("root");
  if (appRoot) {
    createRoot(appRoot).render(
      <AppThemeProvider>
        <Suspense fallback={<AppSplash />}>
          <App initialData={initialData} />
        </Suspense>
        <ToastContainer />
      </AppThemeProvider>
    );
  }
}
