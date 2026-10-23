import { usePermissions } from "../../shared/lib/permissions";
import type { CrmPageProps } from "./types";
import { CrmDashboard } from "./pages/DashboardPage";
import { Contacts } from "./pages/ContactsPage";
import { Inbox } from "./pages/InboxPage";
import { PropertyRegister } from "./pages/PropertyRegisterPage";
import { PropertyCases } from "./pages/PropertyCasesPage";
import { Inquiries } from "./pages/InquiriesPage";
import { Pipelines } from "./pages/PipelinesPage";
import { Deals } from "./pages/DealsPage";
import { Contracts } from "./pages/ContractsPage";
import { Finance } from "./pages/FinancePage";
import { Scopes } from "./pages/ScopesPage";
import { DealTypes } from "./pages/DealTypesPage";
import { Reports } from "./pages/ReportsPage";
import { CrmSettings } from "./pages/CrmSettingsPage";

export default function CrmPages({ csrfToken, page, role, navigate, recordId, embedded = false }: CrmPageProps) {
  const { can } = usePermissions();
  const canManageCases = role === "admin" || (role === "range_manager" && can("scope.manage"));
  if (page === "crm-contacts") return <Contacts csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} />;
  if (page === "crm-inbox") return <Inbox csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-property-register") return <PropertyRegister csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-property-cases") return <PropertyCases csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} canManageCases={canManageCases} />;
  if (page === "crm-inquiries") return <Inquiries csrfToken={csrfToken} navigate={navigate} initialRecordId={recordId} canManageCases={canManageCases} />;
  if (page === "crm-pipelines") return <Pipelines csrfToken={csrfToken} navigate={navigate} />;
  if (page === "crm-deals") return <Deals csrfToken={csrfToken} />;
  if (page === "crm-contracts") return <Contracts csrfToken={csrfToken} role={role} />;
  if (page === "crm-finance") return <Finance csrfToken={csrfToken} />;
  if (page === "crm-scopes") return <Scopes csrfToken={csrfToken} />;
  if (page === "crm-deal-types") return <DealTypes csrfToken={csrfToken} embedded={embedded} />;
  if (page === "crm-reports") return <Reports csrfToken={csrfToken} />;
  if (page === "crm-settings") return <CrmSettings csrfToken={csrfToken} navigate={navigate} embedded={embedded} />;
  return <CrmDashboard csrfToken={csrfToken} navigate={navigate} />;
}
