import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";

const App = lazy(() => import("./app/App.tsx"));
const PublicListingsPage = lazy(() =>
  import("./features/listings/pages/PublicListingsPage.tsx").then((module) => ({ default: module.PublicListingsPage })),
);
const PublicListingDetailPage = lazy(() =>
  import("./features/listings/pages/PublicListingDetailPage.tsx").then((module) => ({ default: module.PublicListingDetailPage })),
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

const publicListingsRoot = document.getElementById("public-listings-root");
const publicListingDetailRoot = document.getElementById("public-listing-detail-root");
applySavedThemePreference(initialData.brandTheme);

if (publicListingsRoot) {
  createRoot(publicListingsRoot).render(
    <AppThemeProvider>
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری…</div>}>
        <PublicListingsPage />
      </Suspense>
    </AppThemeProvider>
  );
} else if (publicListingDetailRoot) {
  createRoot(publicListingDetailRoot).render(
    <AppThemeProvider>
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری…</div>}>
        <PublicListingDetailPage isAuthenticated={Boolean(initialData.isAuthenticated)} />
      </Suspense>
    </AppThemeProvider>
  );
} else {
  const appRoot = document.getElementById("root");
  if (appRoot) {
    createRoot(appRoot).render(
      <AppThemeProvider>
        <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">در حال بارگذاری برنامه…</div>}>
          <App initialData={initialData} />
        </Suspense>
      </AppThemeProvider>
    );
  }
}
