import type { CrmPageProps } from "./types";
import { Contacts } from "./pages/ContactsPage";
import { Inbox } from "./pages/InboxPage";
import { PropertyRegisterPage } from "./pages/PropertyRegisterPage";
import { PropertyCasesPage } from "./pages/PropertyCasesPage";
import { ReviewsQueuePage } from "./pages/ReviewsQueuePage";
import { Inquiries } from "./pages/InquiriesPage";
import { Pipelines } from "./pages/PipelinesPage";
import { Deals } from "./pages/DealsPage";
import { Contracts } from "./pages/ContractsPage";
import { Finance } from "./pages/FinancePage";
import { DealTypes } from "./pages/DealTypesPage";
import { Reports } from "./pages/ReportsPage";
import { CrmSettings } from "./pages/CrmSettingsPage";
import { usePermissions } from "../../shared/lib/permissions";

export default function CrmPages({ csrfToken, page, role, currentUserId, navigate, recordId, embedded = false }: CrmPageProps) {
  const { can } = usePermissions();
  const canManageCases = role === "admin" || (role === "range_manager" && can("scope.manage"));
  if (page === "crm-contacts") return <Contacts csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} />;
  if (page === "crm-inbox") return <Inbox csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-property-register") {
    return (
      <PropertyRegisterPage
        csrfToken={csrfToken}
        page={page}
        role={role}
        currentUserId={currentUserId}
        recordId={recordId}
        embedded={embedded}
        navigate={navigate}
      />
    );
  }
  if (page === "crm-property-cases") {
    return (
      <PropertyCasesPage
        csrfToken={csrfToken}
        page={page}
        role={role}
        currentUserId={currentUserId}
        recordId={recordId}
        embedded={embedded}
        navigate={navigate}
      />
    );
  }
  if (page === "crm-reviews") {
    return (
      <ReviewsQueuePage
        csrfToken={csrfToken}
        page={page}
        role={role}
        currentUserId={currentUserId}
        recordId={recordId}
        embedded={embedded}
        navigate={navigate}
      />
    );
  }
  if (page === "crm-inquiries") return <Inquiries csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} canManageCases={canManageCases} />;
  if (page === "crm-pipelines") return <Pipelines csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-deals") return <Deals csrfToken={csrfToken} />;
  if (page === "crm-contracts") return <Contracts csrfToken={csrfToken} role={role} />;
  if (page === "crm-finance") return <Finance csrfToken={csrfToken} />;
  if (page === "crm-deal-types") return <DealTypes csrfToken={csrfToken} embedded={embedded} />;
  if (page === "crm-reports") return <Reports csrfToken={csrfToken} />;
  if (page === "crm-settings") return <CrmSettings csrfToken={csrfToken} navigate={navigate} embedded={embedded} />;
  return null;
}
