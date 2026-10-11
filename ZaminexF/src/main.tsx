import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import { PublicListingsPage } from "./features/listings/pages/PublicListingsPage.tsx";
import { PublicListingDetailPage } from "./features/listings/pages/PublicListingDetailPage.tsx";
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
applySavedThemePreference();

if (publicListingsRoot) {
  createRoot(publicListingsRoot).render(
    <AppThemeProvider>
      <PublicListingsPage />
    </AppThemeProvider>
  );
} else if (publicListingDetailRoot) {
  createRoot(publicListingDetailRoot).render(
    <AppThemeProvider>
      <PublicListingDetailPage isAuthenticated={Boolean(initialData.isAuthenticated)} />
    </AppThemeProvider>
  );
} else {
  const appRoot = document.getElementById("root");
  if (appRoot) {
    createRoot(appRoot).render(
      <AppThemeProvider>
        <App initialData={initialData} />
      </AppThemeProvider>
    );
  }
}
