import { canRequestApi, setRequestAccess } from "../shared/lib/requestPermissions";
import {OverdueWorkReminder} from "../features/dashboard/OverdueWorkReminder";
import {useNavigationUsage} from "../features/dashboard/useNavigationUsage";
import { useMarketingChannels } from "../shared/lib/marketingChannels";
const MarketingChannelsPage = React.lazy(() => import("../features/settings/pages/MarketingChannelsPage").then(module => ({ default: module.MarketingChannelsPage })));
import { startAppointmentReminders } from "../shared/lib/appointmentReminders";
import { createNotificationAlerts } from "../shared/lib/notificationAlerts";
import { startInboxRealtime } from "../shared/lib/inboxRealtime";
import { createGuardedPopState, pushAppHistory, replaceAppHistory, requestAppNavigation } from "../shared/lib/appNavigationGuard";
import { LoadingState } from "../shared/components/LoadingState";
import { propertyFileNavigation } from "../features/propertyFiles/lib/propertyFileListState";
import { useErrorState } from "../shared/lib/useErrorState";
import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";

import { Sidebar } from "../features/auth/Sidebar";
import { TopBar } from "../features/auth/TopBar";

const LoginPage = React.lazy(() => import("../features/auth/LoginPage").then((module) => ({ default: module.LoginPage })));
const AdminDashboard = React.lazy(() => import("../features/dashboard/AdminDashboard").then((module) => ({ default: module.AdminDashboard })));
const ConsultantDashboard = React.lazy(() => import("../features/dashboard/pages/ConsultantDashboard").then((module) => ({ default: module.ConsultantDashboard })));
const PropertiesPage = React.lazy(() => import("../features/properties/PropertiesPage").then((module) => ({ default: module.PropertiesPage })));
const PropertyDetail = React.lazy(() => import("../features/properties/pages/PropertyDetail").then((module) => ({ default: module.PropertyDetail })));
const PropertyReportsPage = React.lazy(() => import("../features/properties/pages/PropertyReportsPage").then((module) => ({ default: module.PropertyReportsPage })));
const AddPropertyWizard = React.lazy(() => import("../features/properties/components/AddPropertyWizard").then((module) => ({ default: module.AddPropertyWizard })));
const EditPropertyWizard = React.lazy(() => import("../features/properties/components/EditPropertyWizard").then((module) => ({ default: module.EditPropertyWizard })));
const PropertyFilesPage = React.lazy(() => import("../features/propertyFiles/pages/PropertyFilesPage").then((module) => ({ default: module.PropertyFilesPage })));
const PropertyFileDetailPage = React.lazy(() => import("../features/propertyFiles/pages/PropertyFileDetailPage").then((module) => ({ default: module.PropertyFileDetailPage })));
const CreatePropertyFileWizard = React.lazy(() => import("../features/propertyFiles/components/CreatePropertyFileWizard").then((module) => ({ default: module.CreatePropertyFileWizard })));
const StatusChangeModal = React.lazy(() => import("../features/propertyFiles/components/StatusChangeModal").then((module) => ({ default: module.StatusChangeModal })));
const TasksWorkspacePage = React.lazy(() => import("../features/tasks/pages/TasksWorkspacePage"));
const ConsultantsPage = React.lazy(() => import("../features/consultants/pages/ConsultantsPage").then((module) => ({ default: module.ConsultantsPage })));
const ConsultantAnalyticsSection = React.lazy(() => import("../features/consultants/components/ConsultantAnalyticsSection").then((module) => ({ default: module.ConsultantAnalyticsSection })));
const AddConsultantPage = React.lazy(() => import("../features/consultants/components/AddConsultantPage").then((module) => ({ default: module.AddConsultantPage })));
const EditConsultantPage = React.lazy(() => import("../features/consultants/components/EditConsultantPage").then((module) => ({ default: module.EditConsultantPage })));
const FollowUpsPage = React.lazy(() => import("../features/followups/pages/FollowUpsPage").then((module) => ({ default: module.FollowUpsPage })));
const CreateFollowUp = React.lazy(() => import("../features/followups/components/CreateFollowUp").then((module) => ({ default: module.CreateFollowUp })));
const TicketsPage = React.lazy(() => import("../features/tickets/pages/TicketsPage").then((module) => ({ default: module.TicketsPage })));
const MyProfilePage = React.lazy(() => import("../features/profile/pages/MyProfilePage").then((module) => ({ default: module.MyProfilePage })));
const MyPropertiesPage = React.lazy(() => import("../features/properties/pages/MyPropertiesPage").then((module) => ({ default: module.MyPropertiesPage })));
const PropertyTypesPage = React.lazy(() => import("../features/property-types/pages/PropertyTypesPage").then(module => ({ default: module.PropertyTypesPage })));
const DistrictsPage = React.lazy(() => import("../features/districts/pages/DistrictsPage").then((module) => ({ default: module.DistrictsPage })));
const AttributesPage = React.lazy(() => import("../features/attributes/pages/AttributesPage").then((module) => ({ default: module.AttributesPage })));
const NotificationsRecordsPage = React.lazy(() => import("../features/activity/pages/NotificationsRecordsPage").then((module) => ({ default: module.NotificationsRecordsPage })));
const DocumentSearchPage = React.lazy(() => import("../features/crm/pages/DocumentSearchPage"));
const ContractTemplatesPage = React.lazy(() => import("../features/crm/pages/ContractTemplatesPage"));
const SettingsPage = React.lazy(() => import("../features/settings/pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const CrmPages = React.lazy(() => import("../features/crm/CrmPages"));

import { ConfirmModal } from "../shared/components/ConfirmModal";
import { CommandPalette } from "../shared/components/CommandPalette";
import { NotifDrawer } from "../shared/components/NotifDrawer";
import { ErrorPage } from "../shared/components/ErrorPage";

import type { Page, Role, Property, PropertyReportPayload, BadgeV, TaskHistoryEntry, ConsultantItem, FollowUp, FollowUpCreatePayload, PropertyFile } from "../shared/lib/types";
import { PAGE_SIZE, TRANSACTION_TYPES, PROPERTY_STATUSES, PROPERTY_STATUS_TO_BACKEND, PROPERTY_FILE_STATUSES, TASK_TYPES, TASK_STATUSES, TASK_PRIORITIES, DASH_AREA, CHANNEL_PIE, PIE_COLORS, SKILL_RADAR, CHART_COLORS, DELEGATION_COLORS } from "../shared/lib/constants";
import { fmtShort, cx, requiredFieldMsg, propertyStatusToUI, toPersianType, toPersianDeal, toPersianPropertyStatus, toPersianPropertyFileStatus, toPersianTaskType, toPersianTaskStatus, toPersianPriority, toPersianFollowupType, toPersianChannel, formatPriceDeviation, delegationLabel, toast, isFollowUpOverdue } from "../shared/lib/utils";
import { apiFetch, readJson, apiErrorMessage, onSessionExpired, notifySessionExpired, beginIntentionalLogout, cancelIntentionalLogout, SESSION_EXPIRED_MESSAGE } from "../shared/lib/apiClient";
import { buildAppPath, getPageTitle, parseAppLocation } from "../shared/lib/appRouting";
import { PermissionProvider, pageIsAllowed } from "../shared/lib/permissions";
import { subscribeSupplyCountersRefresh } from "../features/crm/lib/supplyDomain";

export type { Page, Role, Property, PropertyReportPayload, BadgeV };

type InitialData = {
  isAuthenticated: boolean;
  loginUrl: string;
  logoutUrl: string;
  csrfToken: string;
  role: Role | null;
  roleLabel?: string;
  roleCode?: string;
  permissions?: string[];
  rangeNames?: string[];
  userName: string;
  currentConsultantId: string | null;
  initialPage: string;
  next: string;
  pageProps?: {
    properties?: Property[];
    property?: Property;
    propertyData?: { id?: string | number };
    consultants?: any[];
    items?: any[];
    pagination?: {
      currentPage: number;
      totalPages: number;
      totalItems: number;
      hasNext: boolean;
      hasPrevious: boolean;
    };
    filters?: Record<string, string>;
  };
};

export default function AppRouter({ initialData }: { initialData: InitialData }) {
  useMarketingChannels(initialData.csrfToken, initialData.isAuthenticated);
  const fallbackPage: Page = initialData.initialPage && initialData.initialPage !== "login"
    ? initialData.initialPage === "dashboard"
      ? initialData.role === "consultant" ? "consultant-dashboard" : "admin-dashboard"
      : initialData.initialPage as Page
    : initialData.isAuthenticated
      ? initialData.role === "consultant" ? "consultant-dashboard" : "admin-dashboard"
      : "login";
  const initialRoute = parseAppLocation(window.location.pathname, window.location.search, fallbackPage);
  const legacyPropertyId = initialData.pageProps?.property?.id != null
    ? String(initialData.pageProps.property.id)
    : initialData.pageProps?.propertyData?.id != null
      ? String(initialData.pageProps.propertyData.id)
      : null;

  const [page, setPage] = useState<Page>(initialRoute.page);
  const [routeNotFound, setRouteNotFound] = useState(Boolean(initialRoute.notFound));

  const [currentConsultantId, setCurrentConsultantId] = useState<string | null>(
    initialData.currentConsultantId || null);

  const [role, setRole] = useState<Role>(
    initialData.role ?? "consultant"
  );
  const [permissions, setPermissions] = useState<string[] | null>(initialData.permissions ?? null);
  // Publish before child passive effects; every request reads the latest snapshot.
  useLayoutEffect(() => {
    setRequestAccess({ authenticated: Boolean(initialData.isAuthenticated), role, permissions });
  }, [initialData.isAuthenticated, role, permissions]);
  const [userName, setUserName] = useState(initialData.userName || "کاربر");
  const usageRoute = parseAppLocation(window.location.pathname, window.location.search, page);
  useNavigationUsage({page, role, permissions, userId: currentConsultantId,
    authenticated: initialData.isAuthenticated, notFound: routeNotFound,
    hasRecord: Boolean(usageRoute.crmRecordId || usageRoute.propertyId || usageRoute.propertyFileId || usageRoute.consultantId || usageRoute.followupId || usageRoute.ticketId),
    csrfToken: initialData.csrfToken});


  const [consultantFormSubmitting, setConsultantFormSubmitting] = useState(false);
  const [consultantFormError, setConsultantFormError] = useErrorState<string | null>(null);
  const [selectedConsultantId, setSelectedConsultantId] = useState<string | null>(initialRoute.consultantId ?? null);

  const [properties, setProperties] = useState<Property[]>(
    initialData.pageProps?.properties || initialData.pageProps?.items || []);
  const [propertiesLoading, setPropertiesLoading] = useState(false);
  const [propertiesError, setPropertiesError] = useErrorState<string | null>(null);
  const [locatedProperties, setLocatedProperties] = useState<Property[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    initialRoute.propertyId ?? initialRoute.preselectedPropertyId ?? legacyPropertyId
  );
  const [selectedProperty, setSelectedProperty] = useState<Property | undefined>(
    initialData.pageProps?.property
  );
  const [propertyDetailLoading, setPropertyDetailLoading] = useState(false);
  const [propertyDetailError, setPropertyDetailError] = useErrorState<string | null>(null);
  const [selectedPropertyIdForReport, setSelectedPropertyIdForReport] = useState<string | null>(initialRoute.propertyReportId ?? null);
  const [propertyFormSubmitting, setPropertyFormSubmitting] = useState(false);
  const [propertyFormError, setPropertyFormError] = useErrorState<string | null>(null);
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(
    initialRoute.page === "edit-property" ? initialRoute.propertyId ?? legacyPropertyId : null
  );

  const [propertyFiles, setPropertyFiles] = useState<PropertyFile[]>([]);
  const [selectedPropertyFileId, setSelectedPropertyFileId] = useState<string | null>(initialRoute.propertyFileId ?? null);
  const [selectedPropertyFile, setSelectedPropertyFile] = useState<PropertyFile | undefined>(undefined);
  const [propertyFileDetailLoading, setPropertyFileDetailLoading] = useState(false);
  const [propertyFileDetailError, setPropertyFileDetailError] = useErrorState<string | null>(null);
  const [propertyFileFormSubmitting, setPropertyFileFormSubmitting] = useState(false);
  const [propertyFileFormError, setPropertyFileFormError] = useErrorState<string | null>(null);

  const [consultants, setConsultants] = useState<ConsultantItem[]>(
    initialData.pageProps?.consultants || []);

  const [consultantsLoading, setConsultantsLoading] = useState(false);
  const [consultantsError, setConsultantsError] = useErrorState<string | null>(null);

  const [adminProfile, setAdminProfile] = useState<any | null>(null);
  const [ownStaffProfile, setOwnStaffProfile] = useState<ConsultantItem | null>(null);
  const staffRequest = useRef(0);

  const [followups, setFollowups] = useState<FollowUp[]>([]);
  const [followupsLoading, setFollowupsLoading] = useState(false);
  const [followupsError, setFollowupsError] = useErrorState<string | null>(null);
  const [selectedFollowupId, setSelectedFollowupId] = useState<string | null>(initialRoute.followupId ?? null);
  const [selectedFollowup, setSelectedFollowup] = useState<FollowUp | undefined>(undefined);

  const [tasks, setTasks] = useState<any[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useErrorState<string | null>(null);
  const [taskSummary, setTaskSummary] = useState<{ total: number; pending: number; in_progress: number; completed: number; cancelled: number; overdue: number } | null>(null);
  const [taskTypesList, setTaskTypesList] = useState<Array<{ value: string; label: string }>>([]);
  const [myTasksRefreshKey, setMyTasksRefreshKey] = useState(0);
  const bumpMyTasks = useCallback(() => setMyTasksRefreshKey((k) => k + 1), []);

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardLoaded, setDashboardLoaded] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const dashboardRequest = useRef(0);
  const [dashboardKpis, setDashboardKpis] = useState({
    totalProperties: 0,
    activePropertyFiles: 0,
    openTasks: 0,
    followUpsDue: 0,
    consultants: 0,
    consultantsActive: 0,
  });
  const [topConsultants, setTopConsultants] = useState<any[]>([]);
  const [revenueMonthly, setRevenueMonthly] = useState<any[]>([]);
  const [revenueDealTypes, setRevenueDealTypes] = useState<Array<{ name: string; label: string }>>([]);
  const [propertyComposition, setPropertyComposition] = useState<any[]>([]);
  const [hotProperties, setHotProperties] = useState<any[]>([]);
  const [myReport, setMyReport] = useState<any | null>(null);
  const [districtsList, setDistrictsList] = useState<string[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [ticketUnreadCount, setTicketUnreadCount] = useState(0);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(initialRoute.ticketId ?? null);
  const [selectedCrmRecordId, setSelectedCrmRecordId] = useState<string | null>(initialRoute.crmRecordId ?? null);

  const [collapsed, setCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileNavOpen]);
  useEffect(() => {
    if (mobileNavOpen) return;
    document.querySelector<HTMLButtonElement>('button[aria-label="منوی اصلی"]')?.focus();
  }, [mobileNavOpen]);
  const mobileNavButton = useRef<HTMLButtonElement | null>(null);

  const popNavigation = useRef<ReturnType<typeof createGuardedPopState> | null>(null);
  const navigate = useCallback(
    (p: Page, paramId?: string | number) => {
      requestAppNavigation(() => {
      const rawId = paramId == null ? "" : String(paramId).trim();
      let id = /^[1-9]\d{0,19}$/.test(rawId) ? rawId : undefined;
      let nextPage = p;
      if (!id) {
        if (p === "property-detail" || p === "edit-property" || p === "property-reports") nextPage = "properties";
        if (p === "property-file-detail" || p === "edit-property-file") nextPage = "property-files";
        if (p === "edit-consultant") nextPage = "consultants";
        if (p === "edit-followup") nextPage = "follow-ups";
      }

      if (nextPage === "create-property-file") {
        setSelectedPropertyId(id ?? null);
      } else if (nextPage === "edit-property-file" || nextPage === "property-file-detail") {
        setSelectedPropertyFileId(id ?? null);
        setSelectedPropertyFile((current) => current && String(current.id) === id ? current : undefined);
      } else if (nextPage === "property-detail" || nextPage === "edit-property") {
        setSelectedPropertyId(id ?? null);
        setSelectedProperty((current) => current && String(current.id) === id ? current : undefined);
        setEditingPropertyId(nextPage === "edit-property" ? id ?? null : null);
      } else if (nextPage === "property-reports") {
        setSelectedPropertyIdForReport(id ?? null);
      } else if (nextPage === "edit-followup") {
        setSelectedFollowupId(id ?? null);
        setSelectedFollowup(undefined);
      } else if (nextPage === "tickets-sent" || nextPage === "tickets-received" || nextPage === "tickets-all") {
        setSelectedTicketId(id ?? null);
      } else if (nextPage === "create-ticket") {
        setSelectedTicketId(null);
      } else if (nextPage === "consultants") {
        setSelectedConsultantId(id ?? null);
      } else if (nextPage === "edit-consultant") {
        setSelectedConsultantId(id ?? null);
      }

      setSelectedCrmRecordId(
        ["crm-property-register", "crm-property-cases", "crm-inquiries", "crm-inquiry-register", "crm-contacts", "crm-deals", "crm-contracts"].includes(nextPage)
          ? id ? String(id) : null
          : null,
      );
      const { destination, state: navigationState } = propertyFileNavigation(nextPage, id, window.location, window.history.state);
      const currentLocation = `${window.location.pathname}${window.location.search}`;
      if (currentLocation !== destination) {
        pushAppHistory(navigationState, destination);
        popNavigation.current?.acceptCurrent();
      }
      setRouteNotFound(false);
      setPage(nextPage);
      setNotifOpen(false);
      setCmdOpen(false);
      });
    },
    []
  );

  useEffect(() => {
    const applyPopState = () => {
      const nextRoute = parseAppLocation(window.location.pathname, window.location.search, fallbackPage);
      setRouteNotFound(Boolean(nextRoute.notFound));
      setPage(nextRoute.page);
      setSelectedPropertyId(nextRoute.propertyId ?? nextRoute.preselectedPropertyId ?? null);
      setSelectedPropertyIdForReport(nextRoute.propertyReportId ?? null);
      setEditingPropertyId(nextRoute.page === "edit-property" ? nextRoute.propertyId ?? null : null);
      setSelectedProperty((current) =>
        nextRoute.propertyId && current && String(current.id) === nextRoute.propertyId ? current : undefined
      );
      setSelectedPropertyFileId(nextRoute.propertyFileId ?? null);
      setSelectedPropertyFile((current) =>
        nextRoute.propertyFileId && current && String(current.id) === nextRoute.propertyFileId ? current : undefined
      );
      setSelectedConsultantId(nextRoute.consultantId ?? null);
      setSelectedFollowupId(nextRoute.followupId ?? null);
      setSelectedFollowup(undefined);
      setSelectedTicketId(nextRoute.ticketId ?? null);
      setSelectedCrmRecordId(nextRoute.crmRecordId ?? null);
      setNotifOpen(false);
      setCmdOpen(false);
    };

    const handlePopState = createGuardedPopState(applyPopState);
    popNavigation.current = handlePopState;
    window.addEventListener("popstate", handlePopState);
    return () => { window.removeEventListener("popstate", handlePopState); popNavigation.current = null; };
  }, [fallbackPage]);

  useEffect(() => {
    if (page === "add-property") {
      const target = buildAppPath("crm-property-register");
      if (`${window.location.pathname}${window.location.search}` !== target) {
        replaceAppHistory({ page: "crm-property-register" }, target);
      }
      setPage("crm-property-register");
    }
  }, [page]);

  const refreshSupplyCounters = useCallback(async () => {
    if (!initialData.isAuthenticated) return;
    if (["admin", "general_manager", "internal_manager", "range_manager"].includes(role) && canRequestApi("/crm/api/reviews/")) {
      try {
        const revRes = await apiFetch("/crm/api/reviews/?decision=PENDING&page_size=1", { method: "GET" }, initialData.csrfToken);
        if (revRes.ok) {
          const revBody = await readJson(revRes);
          const count = Array.isArray(revBody)
            ? revBody.length
            : typeof revBody?.count === "number"
              ? revBody.count
              : Array.isArray(revBody?.results)
                ? revBody.results.length
                : 0;
          setPendingReviewCount(count);
        }
      } catch {
      }
    } else {
      setPendingReviewCount(0);
    }
    try {
      const notifRes = await apiFetch("/common/api/notifications/", { method: "GET" }, initialData.csrfToken);
      if (notifRes.ok) {
        const notifData = await readJson(notifRes);
        const list = Array.isArray(notifData) ? notifData : (notifData?.notifications || notifData?.results || []);
        setNotifications(list);
        setUnreadCount(typeof notifData?.unreadCount === "number" ? notifData.unreadCount : list.filter((n: { isRead?: boolean; is_read?: boolean; read?: boolean }) => !(n.isRead ?? n.is_read ?? n.read)).length);
      }
    } catch {
    }
  }, [initialData.isAuthenticated, initialData.csrfToken, role, permissions]);

  useEffect(() => {
    void refreshSupplyCounters();
    return subscribeSupplyCountersRefresh(() => {
      void refreshSupplyCounters();
    });
  }, [refreshSupplyCounters, page]);

  useEffect(() => {
    if (!initialData.isAuthenticated) return;
    let cancelled = false;
    const refreshPermissions = async () => {
      try {
        const res = await apiFetch(
          "/crm/api/me/",
          { method: "GET" },
          initialData.csrfToken,
        );
        if (!res.ok) return;
        const data = await readJson(res);
        if (cancelled || !Array.isArray(data.permissions)) return;
        const next = [...data.permissions].sort();
        const refreshedRole = ({ ADMIN: "admin", AGENT: "consultant", RANGE_MANAGER: "range_manager", GENERAL_MANAGER: "general_manager", INTERNAL_MANAGER: "internal_manager", FINANCE: "finance" } as Record<string, Role>)[data.user?.role] || role;
        setRequestAccess({ authenticated: true, role: refreshedRole, permissions: next });
        setRole(refreshedRole);
        setPermissions((current) => {
          const currentSorted = current ? [...current].sort() : null;
          if (
            currentSorted
            && currentSorted.length === next.length
            && currentSorted.every((code, index) => code === next[index])
          ) {
            return current;
          }
          return next;
        });
      } catch {
      }
    };
    void refreshPermissions();
    const interval = window.setInterval(refreshPermissions, 20000);
    const handleFocus = () => {
      void refreshPermissions();
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("zaminex:permissions-changed", handleFocus);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("zaminex:permissions-changed", handleFocus);
    };
  }, [initialData.isAuthenticated, initialData.csrfToken, role]);

  useEffect(() => {
    if (!initialData.isAuthenticated) return;
    if (routeNotFound || pageIsAllowed(page, role, permissions)) return;
    const fallback: Page =
      ["admin", "general_manager", "internal_manager"].includes(role) || (role === "range_manager" && (!permissions || permissions.includes("analytics.view")))
        ? "admin-dashboard"
        : role === "range_manager"
          ? "properties"
          : role === "finance"
            ? "crm-finance"
            : "consultant-dashboard";
    const safePage = pageIsAllowed(fallback, role, permissions) ? fallback : "my-profile";
    if (page !== safePage) navigate(safePage);
  }, [page, role, permissions, navigate, initialData.isAuthenticated, routeNotFound]);

  useEffect(() => {
    const detailTitle = page === "property-detail" || page === "edit-property"
      ? selectedProperty?.title
      : page === "property-file-detail" || page === "edit-property-file"
        ? selectedPropertyFile?.title
        : undefined;
    document.title = routeNotFound ? "صفحه پیدا نشد | زمینکس" : getPageTitle(page, detailTitle);
  }, [page, selectedProperty?.title, selectedPropertyFile?.title, routeNotFound]);

  useEffect(() => {
    if (!initialData.isAuthenticated) return;
    onSessionExpired(() => {
      toast({ type: "error", message: SESSION_EXPIRED_MESSAGE });
      window.setTimeout(() => {
        window.location.assign(initialData.loginUrl || "/accounts/login/");
      }, 2000);
    });
    return () => onSessionExpired(null);
  }, [initialData.isAuthenticated, initialData.loginUrl]);

  const prevPageRef = useRef<Page>(page);
  useEffect(() => {
    const prev = prevPageRef.current;
    prevPageRef.current = page;

    if (prev === "add-property" || prev === "edit-property") {
      setPropertyFormError(null);
    }
    if (prev === "create-property-file" || prev === "edit-property-file") {
      setPropertyFileFormError(null);
    }
    if (prev === "add-consultant" || prev === "edit-consultant") {
      setConsultantFormError(null);
    }
    if (prev === "create-followup" || prev === "edit-followup") {
      setFollowupsError(null);
    }
  }, [page]);

  const isAuthenticated = initialData.isAuthenticated;

  useEffect(() => {
    if (!isAuthenticated || !canRequestApi("/tasks/api/tasks/types/")) { setTaskTypesList([]); return; }
    const fetchTaskTypes = async () => {
      try {
        const res = await apiFetch("/tasks/api/tasks/types/", { method: "GET" }, initialData.csrfToken);
        if (res.ok) {
          const data = await res.json();
          setTaskTypesList(data);
        }
      } catch (err) {
        console.error("Error fetching task types:", err);
      }
    };
    fetchTaskTypes();
  }, [isAuthenticated, initialData.csrfToken, permissions, role]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const fetchDistricts = async () => {
      try {
        const res = await apiFetch("/common/api/districts/", { method: "GET" }, initialData.csrfToken);
        if (res.ok) {
          const data = await res.json();
          setDistrictsList(data);
        }
      } catch (err) {
        console.error("Error fetching districts:", err);
      }
    };
    fetchDistricts();
  }, [isAuthenticated, initialData.csrfToken]);

  const notificationAlerts = useMemo(
    () => createNotificationAlerts(String(currentConsultantId ?? ""), toast, () => setNotifOpen(true)),
    [currentConsultantId, isAuthenticated],
  );
  const notificationSnapshot = useRef("");

  const fetchNotifications = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiFetch("/common/api/notifications/?fresh=1", { method: "GET", signal }, initialData.csrfToken);
      if (!res.ok) throw new Error(`Inbox snapshot failed (${res.status})`);
      if (res.ok) {
        const data = await res.json();
        if (signal?.aborted) return;
        const list = Array.isArray(data.notifications) ? data.notifications : [];
        setNotifications(list);
        setUnreadCount(data.unreadCount || 0);
        notificationAlerts(list);
        const fingerprint = JSON.stringify(list.map((note: any) => [note.id, note.isRead]));
        if (notificationSnapshot.current !== fingerprint) {
          notificationSnapshot.current = fingerprint;
          window.dispatchEvent(new Event("zaminex:notifications-updated"));
        }
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
      throw err;
    }
  }, [initialData.csrfToken, notificationAlerts]);

  const canViewTickets = permissions?.includes("ticket.view") ?? false;

  useEffect(() => {
    if (!canViewTickets) setTicketUnreadCount(0);
  }, [canViewTickets]);

  const fetchTicketUnreadCount = useCallback(async (signal?: AbortSignal) => {
    if (!canViewTickets) return;
    try {
      const res = await apiFetch("/tickets/api/unread-count/?fresh=1", { method: "GET", signal }, initialData.csrfToken);
      if (!res.ok) throw new Error(`Inbox snapshot failed (${res.status})`);
      if (res.ok) {
        const data = await res.json();
        if (signal?.aborted) return;
        setTicketUnreadCount(Number(data?.count || 0));
        window.dispatchEvent(new Event("zaminex:tickets-updated"));
      }
    } catch (err) {
      console.error("Error fetching ticket unread count:", err);
      throw err;
    }
  }, [initialData.csrfToken, canViewTickets]);

  useEffect(() => {
    if (isAuthenticated) {
      return startInboxRealtime(
        async (signal) => {
          const results = await Promise.allSettled([fetchNotifications(signal), fetchTicketUnreadCount(signal)]);
          if (results.some((result) => result.status === "rejected")) throw new Error("Inbox synchronization failed");
        },
        notifySessionExpired,
      );
    }
  }, [isAuthenticated, fetchNotifications, fetchTicketUnreadCount]);

  useEffect(() => {
    if (!isAuthenticated || !currentConsultantId) return;
    return startAppointmentReminders(String(currentConsultantId), initialData.csrfToken, () => navigate(role === "consultant" ? "consultant-dashboard" : "admin-dashboard"));
  }, [isAuthenticated, currentConsultantId, initialData.csrfToken, navigate, role]);

  const propertyFilesLoading = false;
  const propertyFilesError: string | null = null;

  useEffect(() => {
    if ((page !== "property-file-detail" && page !== "edit-property-file") || !selectedPropertyFileId) return;

    const controller = new AbortController();
    setPropertyFileDetailLoading(true);
    setPropertyFileDetailError(null);
    setSelectedPropertyFile((current) =>
      current && String(current.id) === String(selectedPropertyFileId) ? current : undefined
    );

    async function loadPropertyFileDetail() {
      try {
        const res = await apiFetch(
          `/property-files/api/property-files/${selectedPropertyFileId}/`,
          { method: "GET", signal: controller.signal, cache: "no-store" },
          initialData.csrfToken
        );
        const data = await readJson(res);
        if (!res.ok) throw new Error(apiErrorMessage(data, "خطا در دریافت جزئیات فایل"));
        setSelectedPropertyFile(data);
      } catch (error: any) {
        if (!controller.signal.aborted) {
          setSelectedPropertyFile(undefined);
          setPropertyFileDetailError(error?.message || "خطا در دریافت جزئیات فایل");
        }
      } finally {
        if (!controller.signal.aborted) setPropertyFileDetailLoading(false);
      }
    }

    void loadPropertyFileDetail();
    return () => controller.abort();
  }, [page, selectedPropertyFileId, initialData.csrfToken]);

  const submitPropertyFile = useCallback(
    async (payload: Record<string, any>, propertyFileId?: string | null) => {
      try {
        setPropertyFileFormSubmitting(true);
        setPropertyFileFormError(null);

        const isEdit = Boolean(propertyFileId);
        const url = isEdit
          ? `/property-files/api/property-files/${propertyFileId}/`
          : "/property-files/api/property-files/";
        const method = isEdit ? "PATCH" : "POST";

        const res = await apiFetch(url, { method, body: JSON.stringify(payload) }, initialData.csrfToken);

        const data = await readJson(res);

        if (!res.ok) {
          throw new Error(apiErrorMessage(data, "خطا در ثبت فایل"));
        }

        setSelectedPropertyFile(data);
        setSelectedPropertyFileId(String(data.id));

        setPropertyFiles((prev) => {
          const exists = prev.some((l) => String(l.id) === String(data.id));
          if (exists) {
            return prev.map((l) => (String(l.id) === String(data.id) ? data : l));
          }
          return [data, ...prev];
        });

        return { ok: true, data };
      } catch (error: any) {
        const message = error?.message || "خطا در ثبت اطلاعات فایل";
        setPropertyFileFormError(message);
        return { ok: false, error: message };
      } finally {
        setPropertyFileFormSubmitting(false);
      }
    },
    [initialData.csrfToken]
  );

  const refreshDashboard = useCallback(async () => {
    const request = ++dashboardRequest.current;
    if (!canRequestApi("/common/api/analytics/dashboard/")) {
      setDashboardLoading(false); setDashboardError(""); setDashboardLoaded(false);
      setRecentActivities([]);
      return;
    }
    setDashboardLoading(true);
    setDashboardError("");
    try {
      const [fres, tres, dashRes, actRes] = await Promise.allSettled([
        canRequestApi("/followups/api/followups/") ? apiFetch("/followups/api/followups/", { method: "GET" }, initialData.csrfToken) : Promise.resolve(null),
        canRequestApi("/tasks/api/tasks/summary/") ? apiFetch("/tasks/api/tasks/summary/", { method: "GET" }, initialData.csrfToken) : Promise.resolve(null),
        apiFetch("/common/api/analytics/dashboard/", { method: "GET" }, initialData.csrfToken),
        canRequestApi("/common/api/activity-log/?page_size=6&days=30") ? apiFetch("/common/api/activity-log/?page_size=6&days=30", { method: "GET" }, initialData.csrfToken) : Promise.resolve(null),
      ]);

      if (request !== dashboardRequest.current) return;
      if (fres.status === "fulfilled" && fres.value?.ok) {
        const data = await fres.value.json();
        const items = Array.isArray(data) ? data : (data.results ?? []);
        setFollowups(items);
      }

      if (tres.status === "fulfilled" && tres.value?.ok) {
        const data = await tres.value.json();
        setTaskSummary(data);
      }

      if (dashRes.status === "fulfilled" && dashRes.value.ok) {
        const dash = await dashRes.value.json();
        if (request !== dashboardRequest.current) return;
        if (!dash.kpis) throw new Error("آمار داشبورد کامل دریافت نشد.");
        setTopConsultants(dash.topConsultants || []);
        setRevenueMonthly(dash.revenueMonthly || []);
        setRevenueDealTypes(dash.revenueDealTypes || []);
        setPropertyComposition(dash.propertyComposition || []);
        setHotProperties(dash.hotProperties || []);
        setMyReport(dash.myReport || null);
        setLocatedProperties(dash.locatedProperties || []);
        setDashboardLoaded(true);
        if (dash.kpis) {
          setDashboardKpis({
            totalProperties: dash.kpis.totalProperties ?? 0,
            activePropertyFiles: dash.kpis.activePropertyFiles ?? 0,
            openTasks: dash.kpis.openTasks ?? 0,
            followUpsDue: dash.kpis.followUpsDue ?? 0,
            consultants: dash.kpis.consultants ?? 0,
            consultantsActive: dash.kpis.consultantsActive ?? 0,
          });
        }
      } else {
        throw new Error("دریافت آمار داشبورد ناموفق بود؛ دوباره تلاش کنید.");
      }

      if (actRes.status === "fulfilled" && actRes.value?.ok) {
        const actData = await actRes.value.json();
        setRecentActivities(actData.results || []);
      } else if (!canRequestApi("/common/api/activity-log/")) {
        setRecentActivities([]);
      }
    } catch (err) {
      if (request === dashboardRequest.current) setDashboardError(err instanceof Error ? err.message : "دریافت آمار داشبورد ناموفق بود.");
    } finally {
      if (request === dashboardRequest.current) setDashboardLoading(false);
    }
  }, [initialData.csrfToken, permissions, role]);

  const handlePropertyFileAction = useCallback(
    async (actionName: "approve" | "reject" | "pause" | "archive" | "unarchive" | "delete" | "sold" | "set_status", propertyFileId: string | number, status?: string, reason?: string) => {
      try {
        const isDelete = actionName === "delete";
        const isTransition = actionName === "approve" || actionName === "reject" || actionName === "set_status";
        const url = isTransition
          ? `/listings/api/listings/${propertyFileId}/transition/`
          : `/property-files/api/property-files/${propertyFileId}/${isDelete ? "" : actionName + "/"}`;
        const method = isDelete ? "DELETE" : "POST";
        const targetStatus = actionName === "approve" ? "ACTIVE" : actionName === "reject" ? "DRAFT" : status;
        const payload = isTransition
          ? { status: targetStatus, reason: reason || "" }
          : undefined;
        const body = payload ? JSON.stringify(payload) : undefined;

        const res = await apiFetch(url, { method, ...(body ? { body } : {}) }, initialData.csrfToken);

        if (!res.ok) {
          const data = await readJson(res);
          throw new Error(apiErrorMessage(data, `عملیات ${actionName} با خطا مواجه شد.`));
        }

        if (isDelete) {
          setPropertyFiles((prev) => prev.filter((l) => String(l.id) !== String(propertyFileId)));
          if (selectedPropertyFileId === String(propertyFileId)) {
            setSelectedPropertyFile(undefined);
            setSelectedPropertyFileId(null);
          }
          toast({ type: "success", message: "فایل با موفقیت حذف شد." });
          navigate("property-files");
        } else {
          const updated = await res.json();
          setPropertyFiles((prev) => prev.map((l) => (String(l.id) === String(propertyFileId) ? updated : l)));
          if (selectedPropertyFileId === String(propertyFileId)) {
            setSelectedPropertyFile(updated);
          }
          toast({ type: "success", message: "وضعیت فایل با موفقیت تغییر کرد." });
          refreshDashboard();
        }
      } catch (err: any) {
        toast({ type: "error", message: err.message || "خطایی رخ داد" });
      }
    },
    [initialData.csrfToken, selectedPropertyFileId, refreshDashboard, navigate]
  );

  const [followupsRefreshKey, setFollowupsRefreshKey] = useState(0);
  const bumpFollowups = useCallback(() => setFollowupsRefreshKey((k) => k + 1), []);

  const fetchFollowups = useCallback(async () => {
    if (!canRequestApi("/followups/api/followups/")) { setFollowups([]); setFollowupsError(null); setFollowupsLoading(false); return; }
    setFollowupsLoading(true);
    setFollowupsError(null);

    try {
      const res = await apiFetch("/followups/api/followups/", { method: "GET" }, initialData.csrfToken);

      if (!res.ok) throw new Error("خطا در دریافت پیگیری‌ها");

      const data = await res.json();
      const items = Array.isArray(data) ? data : (data.results ?? []);
      setFollowups(items);
    } catch (err) {
      setFollowupsError(
        err instanceof Error ? err.message : "خطای ناشناخته در بارگذاری پیگیری‌ها"
      );
    } finally {
      setFollowupsLoading(false);
    }
  }, [initialData.csrfToken, permissions, role]);

  const loadFollowups = useCallback(
    async (filters: {
      type?: string;
      consultantId?: string;
      propertyId?: string;
      scheduledDateFrom?: string;
      scheduledDateTo?: string;
      archived?: boolean; status?: string; origin?: string;
    }): Promise<FollowUp[]> => {
      if (!canRequestApi("/followups/api/followups/")) return [];
      const params = new URLSearchParams();
      params.set("archived", filters.archived ? "true" : "false");
      if (filters.status && filters.status !== "all") params.set("status", filters.status);
      if (filters.origin) params.set("origin", filters.origin);
      if (filters.type && filters.type !== "all") params.set("type", filters.type);
      if (filters.consultantId) params.set("consultantId", filters.consultantId);
      if (filters.propertyId) params.set("propertyId", filters.propertyId);
      if (filters.scheduledDateFrom) params.set("scheduledDateFrom", filters.scheduledDateFrom);
      if (filters.scheduledDateTo) params.set("scheduledDateTo", filters.scheduledDateTo);
      const rows: FollowUp[] = [];
      params.set("page_size", "100");
      for (let pageNumber = 1; ; pageNumber += 1) {
        params.set("page", String(pageNumber));
        const res = await apiFetch(`/followups/api/followups/?${params}`, {method: "GET"}, initialData.csrfToken);
        const data = await res.json();
        if (!res.ok) throw new Error(apiErrorMessage(data, "خطا در دریافت پیگیری‌ها"));
        const items = Array.isArray(data) ? data : (data.results ?? []);
        rows.push(...items);
        if (Array.isArray(data) || !data.next || items.length === 0) break;
      }
      return rows;
    },
    [initialData.csrfToken]
  );

  const createFollowup = useCallback(async (payload: FollowUpCreatePayload) => {
    setFollowupsLoading(true);
    setFollowupsError(null);

    try {
      const res = await apiFetch("/followups/api/followups/", { method: "POST", body: JSON.stringify(payload) }, initialData.csrfToken);

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const message = data && typeof data === "object" ? Object.values(data).flat().join(" / ") : "خطا در ثبت پیگیری";
        throw new Error(message);
      }
      await fetchFollowups(); bumpFollowups();
    } catch (err) {
      setFollowupsError(
        err instanceof Error ? err.message : "خطا در ثبت پیگیری"
      );
      throw err;
    } finally {
      setFollowupsLoading(false);
    }
  }, [initialData.csrfToken, fetchFollowups]);

  const archiveFollowup = useCallback(async (id: string) => {
    try {
      const res = await apiFetch(`/followups/api/followups/${id}/archive/`, { method: "POST" }, initialData.csrfToken);
      if (!res.ok) throw new Error("خطا در بایگانی پیگیری");
      toast({ type: "success", message: "پیگیری بایگانی شد." });
      await fetchFollowups(); bumpFollowups();
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
    }
  }, [initialData.csrfToken, fetchFollowups]);

  const deleteFollowup = useCallback(async (id: string) => {
    try {
      const res = await apiFetch(`/followups/api/followups/${id}/`, { method: "DELETE" }, initialData.csrfToken);
      if (!res.ok) throw new Error("خطا در حذف پیگیری");
      toast({ type: "success", message: "پیگیری حذف شد." });
      await fetchFollowups(); bumpFollowups();
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
    }
  }, [initialData.csrfToken, fetchFollowups]);

  const updateFollowup = useCallback(async (id: string, payload: FollowUpCreatePayload) => {
    setFollowupsLoading(true);
    setFollowupsError(null);
    try {
      const res = await apiFetch(`/followups/api/followups/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({...Object.fromEntries(Object.entries(payload).filter(([key]) => key !== "date")), version: selectedFollowup?.version}),
      }, initialData.csrfToken);
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const message = data && typeof data === "object" ? Object.values(data).flat().join(" / ") : "خطا در ویرایش پیگیری";
        throw new Error(message);
      }
      const updated = await res.json().catch(() => null);
      if (updated) {
        setFollowups((prev) => prev.map((f) => String(f.id) === String(id) ? updated : f));
        setSelectedFollowup(updated);
      }
      await fetchFollowups(); bumpFollowups();
    } catch (err) {
      setFollowupsError(
        err instanceof Error ? err.message : "خطا در ویرایش پیگیری"
      );
      throw err;
    } finally {
      setFollowupsLoading(false);
    }
  }, [initialData.csrfToken, fetchFollowups, selectedFollowup?.version]);

  const submitFollowup = useCallback(async (payload: FollowUpCreatePayload, followupId?: string | null) => {
    if (followupId) {
      await updateFollowup(followupId, payload);
      return;
    }
    await createFollowup(payload);
  }, [createFollowup, updateFollowup]);

  const editFollowup = useCallback((id: string) => {
    navigate("edit-followup", id);
  }, [navigate]);

  useEffect(() => {
    if (page !== "consultant-dashboard" && page !== "admin-dashboard") return;
    fetchFollowups();
  }, [page, fetchFollowups]);

  useEffect(() => {
    if (page !== "edit-followup" || !selectedFollowupId) return;
    const existing = followups.find((f) => String(f.id) === String(selectedFollowupId));
    if (existing && (!selectedFollowup || String(selectedFollowup.id) !== String(selectedFollowupId))) {
      setSelectedFollowup(existing);
    }
    if (selectedFollowup && String(selectedFollowup.id) === String(selectedFollowupId)) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await apiFetch(`/followups/api/followups/${selectedFollowupId}/`, { method: "GET", signal: controller.signal }, initialData.csrfToken);
        if (res.ok) {
          const data = await res.json();
          setSelectedFollowup(data);
        }
      } catch (err) {
        console.error("Error fetching follow-up detail:", err);
      }
    })();
    return () => controller.abort();
  }, [page, selectedFollowupId, followups, selectedFollowup, initialData.csrfToken]);

  const canViewStaff = pageIsAllowed("consultants", role, permissions);
  const needsStaffList = [
    "consultants", "edit-consultant", "properties", "edit-property",
    "property-files", "my-property-files", "property-files-explore", "crm-explore",
    "create-property-file", "edit-property-file", "follow-ups", "my-followups",
    "create-followup", "edit-followup", "my-properties", "all-properties",
    "my-tasks", "tasks-kanban", "tasks-calendar", "create-task",
  ].includes(page) && pageIsAllowed(page, role, permissions);

  const fetchConsultants = useCallback(async () => {
    if (!canViewStaff) return;
    const request = ++staffRequest.current;
    setConsultantsLoading(true);
    setConsultantsError(null);
    try {
      const res = await apiFetch("/accounts/staff/", { method: "GET", notifyErrors: false }, initialData.csrfToken);
      const data = await readJson(res, { notifyErrors: false });
      if (request !== staffRequest.current) return;
      if (!res.ok) throw new Error(apiErrorMessage(data, "خطا در دریافت لیست کارشناسان"));
      const items = Array.isArray(data) ? data : (data.results ?? []);
      setConsultants(items);
    } catch (error: any) {
      if (request === staffRequest.current) setConsultantsError(error.message || "خطا در بارگذاری");
    } finally {
      if (request === staffRequest.current) setConsultantsLoading(false);
    }
  }, [initialData.csrfToken, canViewStaff]);

  useEffect(() => {
    if (!isAuthenticated || !canViewStaff || !needsStaffList) {
      setConsultantsLoading(false);
      setConsultantsError(null);
      if (!canViewStaff) setConsultants([]);
      return;
    }
    void fetchConsultants();
    return () => { ++staffRequest.current; };
  }, [isAuthenticated, canViewStaff, needsStaffList, fetchConsultants]);

  const fetchAdminProfile = useCallback(async () => {
    try {
      const res = await apiFetch("/accounts/admins/me/", { method: "GET" }, initialData.csrfToken);
      if (res.ok) {
        const data = await res.json();
        setAdminProfile(data);
      }
    } catch {
    }
  }, [initialData.csrfToken]);

  useEffect(() => {
    if (isAuthenticated && role === "admin") {
      fetchAdminProfile();
    }
  }, [isAuthenticated, role, fetchAdminProfile]);

  useEffect(() => {
    if (!isAuthenticated || role === "admin") return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await apiFetch("/accounts/staff/me/", { method: "GET", signal: controller.signal, notifyErrors: false }, initialData.csrfToken);
        if (!res.ok) return;
        const profile = await res.json();
        if (!controller.signal.aborted) setOwnStaffProfile(profile);
      } catch {
        // An optional avatar must not block the workspace.
      }
    })();
    return () => controller.abort();
  }, [isAuthenticated, role, initialData.csrfToken]);

  const toggleConsultantActive = useCallback(async (id: string, isActive: boolean) => {
    try {
      const res = await apiFetch(`/accounts/staff/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: isActive }),
      }, initialData.csrfToken);
      if (!res.ok) throw new Error(isActive ? "خطا در فعال‌سازی مجدد کارشناس" : "خطا در بایگانی کارشناس");
      toast({ type: "success", message: isActive ? "کارشناس دوباره فعال شد." : "کارشناس بایگانی شد." });
      await fetchConsultants();
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
    }
  }, [initialData.csrfToken, fetchConsultants]);

  const deleteConsultant = useCallback(async (id: string) => {
    try {
      const res = await apiFetch(`/accounts/staff/${id}/`, { method: "DELETE" }, initialData.csrfToken);
      if (!res.ok) throw new Error("خطا در حذف کارشناس");
      toast({ type: "success", message: "کارشناس حذف شد." });
      await fetchConsultants();
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
    }
  }, [initialData.csrfToken, fetchConsultants]);

  const editConsultant = useCallback((id: string) => {
    navigate("edit-consultant", id);
  }, [navigate]);

  const submitConsultantUpdate = useCallback(
    async (id: string, payload: Record<string, any>) => {
      setConsultantFormSubmitting(true);
      setConsultantFormError(null);
      try {
        const hasImage = payload.profile_image instanceof File;
        let data: any;

        if (hasImage) {
          const formData = new FormData();
          if (payload.first_name) formData.append("first_name", payload.first_name);
          if (payload.last_name) formData.append("last_name", payload.last_name);
          if (payload.full_name) formData.append("full_name", payload.full_name);
          if (payload.email) formData.append("email", payload.email);
          if (payload.mobile) formData.append("mobile", payload.mobile);
          if (payload.branch) formData.append("branch", payload.branch);
          if (payload.notes !== undefined) formData.append("notes", payload.notes);
          formData.append("profile_image", payload.profile_image);

          const res = await apiFetch(
            `/accounts/staff/${id}/`,
            { method: "PATCH", body: formData },
            initialData.csrfToken
          );

          data = await readJson(res).catch(() => null);
          if (!res.ok) {
            throw new Error(apiErrorMessage(data, "خطا در ویرایش کارشناس"));
          }
        } else {
          const res = await apiFetch(
            `/accounts/staff/${id}/`,
            { method: "PATCH", body: JSON.stringify(payload) },
            initialData.csrfToken
          );
          data = await res.json().catch(() => null);
          if (!res.ok) {
            const message = data && typeof data === "object"
              ? Object.values(data).flat().join(" / ")
              : "خطا در ویرایش کارشناس";
            throw new Error(message);
          }
        }

        setConsultants((prev) => prev.map((c) => String(c.id) === String(data.id) ? data : c));
        await fetchConsultants();
        return { ok: true, data };
      } catch (error: any) {
        const message = error?.message || "خطا در ویرایش کارشناس";
        setConsultantFormError(message);
        return { ok: false, error: message };
      } finally {
        setConsultantFormSubmitting(false);
      }
    },
    [initialData.csrfToken, fetchConsultants]
  );

  const openPropertyDetail = useCallback((id: string) => {
    navigate("property-detail", id);
  }, [navigate]);

  const openPropertyEdit = useCallback((id: string) => {
    navigate("edit-property", id);
  }, [navigate]);

  const fetchProperties = useCallback(async () => {
    if (!canRequestApi("/properties/api/properties/options/")) { setProperties([]); setPropertiesError(null); setPropertiesLoading(false); return []; }
    setPropertiesLoading(true);
    setPropertiesError(null);
    try {
      const res = await apiFetch(
        "/properties/api/properties/options/",
        { method: "GET", cache: "no-store" },
        initialData.csrfToken
      );
      if (!res.ok) throw new Error("خطا در دریافت لیست املاک");
      const all: Property[] = await res.json();
      setProperties(all);
      return all;
    } catch (error: any) {
      setPropertiesError(error.message || "خطا در بارگذاری");
      return [];
    } finally {
      setPropertiesLoading(false);
    }
  }, [initialData.csrfToken, permissions, role]);

  useEffect(() => {
    const needsVisibleProperties = new Set([
      "admin-dashboard",
      "properties",
      "add-property",
      "edit-property",
      "property-files",
      "my-property-files",
      "create-property-file",
      "edit-property-file",
      "tasks-kanban",
      "create-task",
      "tasks-calendar",
      "follow-ups",
      "my-followups",
      "create-followup",
      "edit-followup",
    ]);
    if (!needsVisibleProperties.has(page)) return;
    fetchProperties();
  }, [page, fetchProperties]);

  useEffect(() => {
    const wantedId = page === "edit-property"
      ? (editingPropertyId || selectedPropertyId)
      : selectedPropertyId;
    if ((page !== "property-detail" && page !== "edit-property") || !wantedId) return;

    const controller = new AbortController();
    setPropertyDetailLoading(true);
    setPropertyDetailError(null);
    setSelectedProperty((current) =>
      current && String(current.id) === String(wantedId) ? current : undefined
    );

    async function loadDetail() {
      try {
        const res = await apiFetch(
          `/properties/api/properties/${wantedId}/`,
          { method: "GET", signal: controller.signal, cache: "no-store" },
          initialData.csrfToken
        );
        const data = await readJson(res);
        if (!res.ok) throw new Error(apiErrorMessage(data, "خطا در دریافت جزئیات ملک"));
        setSelectedProperty(data);
      } catch (error: any) {
        if (!controller.signal.aborted) {
          setSelectedProperty(undefined);
          setPropertyDetailError(error?.message || "خطا در دریافت جزئیات ملک");
        }
      } finally {
        if (!controller.signal.aborted) setPropertyDetailLoading(false);
      }
    }

    void loadDetail();
    return () => controller.abort();
  }, [page, selectedPropertyId, editingPropertyId, initialData.csrfToken]);

  const submitProperty = useCallback(
    async (payload: Record<string, any>, propertyId?: string | null) => {
      try {
        setPropertyFormSubmitting(true);
        setPropertyFormError(null);

        const isEdit = Boolean(propertyId);
        const isDraftCreation = !isEdit && payload.status === "DRAFT";
        const url = isEdit
          ? `/properties/api/properties/${propertyId}/`
          : isDraftCreation
            ? "/properties/api/properties/draft/"
            : "/properties/api/properties/";
        const method = isEdit ? "PATCH" : "POST";

        const res = await apiFetch(url, { method, body: JSON.stringify(payload) }, initialData.csrfToken);

        const data = await readJson(res);

        if (!res.ok) {
          throw new Error(apiErrorMessage(data, "خطا در ثبت ملک"));
        }

        setSelectedProperty(data);
        setSelectedPropertyId(String(data.id));
        setEditingPropertyId(null);

        setProperties((prev) => {
          const exists = prev.some((p) => String(p.id) === String(data.id));
          if (exists) {
            return prev.map((p) => (String(p.id) === String(data.id) ? data : p));
          }
          return [data, ...prev];
        });

        return { ok: true, data };
      } catch (error: any) {
        const message = error?.message || "خطا در ثبت اطلاعات ملک";
        setPropertyFormError(message);
        return { ok: false, error: message };
      } finally {
        setPropertyFormSubmitting(false);
      }
    },
    [initialData.csrfToken]
  );

  const uploadPropertyImages = useCallback(
    async (propertyId: string, files: File[]) => {
      if (!files.length) {
        return { ok: true, data: [] };
      }

      const uploadedImages: any[] = [];
      for (let offset = 0; offset < files.length; offset += 10) {
        const formData = new FormData();
        files.slice(offset, offset + 10).forEach((file) => {
          formData.append("images", file);
        });

        const res = await apiFetch(
          `/properties/api/properties/${propertyId}/images/`,
          { method: "POST", body: formData },
          initialData.csrfToken
        );
        const data = await readJson(res);
        if (!res.ok) {
          const error: any = new Error(apiErrorMessage(data, "خطا در آپلود تصاویر"));
          error.uploadedImages = uploadedImages;
          throw error;
        }
        if (Array.isArray(data)) uploadedImages.push(...data);
      }

      return { ok: true, data: uploadedImages };
    },
    [initialData.csrfToken]
  );

  const deletePropertyImage = useCallback(
    async (propertyId: string, imageId: string) => {
      const res = await apiFetch(
        `/properties/api/properties/${propertyId}/images/${imageId}/`,
        { method: "DELETE" },
        initialData.csrfToken
      );
      if (!res.ok && res.status !== 204) {
        const data = await readJson(res);
        throw new Error(apiErrorMessage(data, "خطا در حذف تصویر"));
      }
      setSelectedProperty((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          images: (prev.images || []).filter((img: any) => String(img.id) !== String(imageId)),
        };
      });
    },
    [initialData.csrfToken]
  );

  const reorderPropertyImages = useCallback(
    async (propertyId: string, order: { id: string | number; sort_order: number }[]) => {
      const res = await apiFetch(
        `/properties/api/properties/${propertyId}/images-reorder/`,
        { method: "PATCH", body: JSON.stringify(order) },
        initialData.csrfToken
      );
      const data = await readJson(res);
      if (!res.ok) {
        throw new Error(apiErrorMessage(data, "خطا در تغییر ترتیب تصاویر"));
      }
      if (Array.isArray(data)) {
        setSelectedProperty((prev) => {
          if (!prev) return prev;
          return { ...prev, images: data };
        });
      }
    },
    [initialData.csrfToken]
  );

  const uploadAppraisalReport = useCallback(
    async (propertyId: string, file: File) => {
      const formData = new FormData();
      formData.append("file", file);

      const res = await apiFetch(
        `/properties/api/properties/${propertyId}/appraisal-report/`,
        { method: "POST", body: formData },
        initialData.csrfToken
      );

      const data = await readJson(res);

      if (!res.ok) {
        throw new Error(apiErrorMessage(data, "خطا در بارگذاری گزارش کارشناسی"));
      }

      setSelectedProperty((prev) =>
        prev && String(prev.id) === String(propertyId)
          ? { ...prev, appraisalReport: data }
          : prev
      );
      return { ok: true, data };
    },
    [initialData.csrfToken]
  );

  const deleteAppraisalReport = useCallback(
    async (propertyId: string) => {
      const res = await apiFetch(
        `/properties/api/properties/${propertyId}/appraisal-report/`,
        { method: "DELETE" },
        initialData.csrfToken
      );
      if (!res.ok && res.status !== 204) {
        const data = await readJson(res);
        throw new Error(apiErrorMessage(data, "خطا در حذف گزارش کارشناسی"));
      }
      setSelectedProperty((prev) =>
        prev && String(prev.id) === String(propertyId)
          ? { ...prev, appraisalReport: null }
          : prev
      );
    },
    [initialData.csrfToken]
  );

  const archiveProperty = useCallback(async (id: string) => {
    try {
      const res = await apiFetch(`/properties/api/properties/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ status: "INACTIVE" }),
      }, initialData.csrfToken);
      if (!res.ok) throw new Error("خطا در بایگانی ملک");
      toast({ type: "success", message: "ملک بایگانی شد." });
      await fetchProperties();
      navigate("properties");
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
    }
  }, [initialData.csrfToken, fetchProperties, navigate]);

  const deleteProperty = useCallback(async (id: string): Promise<boolean> => {
    try {
      const res = await apiFetch(`/properties/api/properties/${id}/`, { method: "DELETE" }, initialData.csrfToken);
      if (!res.ok) {
        const data = await readJson(res);
        throw new Error(apiErrorMessage(data, "خطا در حذف ملک"));
      }
      toast({ type: "success", message: "ملک حذف شد." });
      setProperties((prev) => prev.filter((p) => String(p.id) !== String(id)));
      await fetchProperties();
      navigate("properties");
      return true;
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطای ناشناخته" });
      return false;
    }
  }, [initialData.csrfToken, fetchProperties, navigate]);

  const updatePropertyStatus = useCallback(async (id: string, status: string): Promise<boolean> => {
    try {
      const res = await apiFetch(`/properties/api/properties/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }, initialData.csrfToken);
      const data = await readJson(res);
      if (!res.ok) throw new Error(apiErrorMessage(data, "خطا در تغییر وضعیت ملک"));

      setSelectedProperty(data);
      setProperties((prev) => prev.map((p) => (String(p.id) === String(id) ? data : p)));
      toast({ type: "success", message: "وضعیت ملک بروزرسانی شد." });
      return true;
    } catch (err: any) {
      toast({ type: "error", message: err?.message || "خطا در تغییر وضعیت ملک" });
      return false;
    }
  }, [initialData.csrfToken]);

  const reviewProperty = useCallback(async (id: string, action: "approve" | "reject", reason?: string): Promise<boolean> => {
    try {
      const payload = action === "reject" ? JSON.stringify({ reason }) : undefined;
      const res = await apiFetch(
        `/properties/api/properties/${id}/${action}/`,
        { method: "POST", ...(payload ? { body: payload } : {}) },
        initialData.csrfToken
      );
      const data = await readJson(res);
      if (!res.ok) throw new Error(apiErrorMessage(data, "بازبینی ملک انجام نشد."));
      setSelectedProperty(data);
      setProperties((previous) => previous.map((property) => String(property.id) === String(id) ? data : property));
      toast({
        type: "success",
        message: action === "approve" ? "ملک تأیید و منتشر شد." : "ملک برای اصلاح به کارشناس بازگردانده شد.",
      });
      return true;
    } catch (error: any) {
      toast({ type: "error", message: error?.message || "بازبینی ملک انجام نشد." });
      return false;
    }
  }, [initialData.csrfToken]);

  const submitConsultant = useCallback(
    async (payload: Record<string, any>) => {
      try {
        setConsultantFormSubmitting(true);
        setConsultantFormError(null);

        const hasImage = payload.profile_image instanceof File;

        if (hasImage) {
          const formData = new FormData();
          formData.append("first_name", payload.first_name || "");
          formData.append("last_name", payload.last_name || "");
          formData.append("username", payload.username || payload.email || "");
          formData.append("email", payload.email || "");
          formData.append("password", payload.password || "");
          formData.append("mobile", payload.mobile || "");
          formData.append("branch", payload.branch || "");
          formData.append("full_name", `${payload.first_name || ""} ${payload.last_name || ""}`.trim());
          formData.append("is_active", "true");
          formData.append("role", payload.role || "AGENT");
          formData.append("profile_image", payload.profile_image);

          const res = await apiFetch(
            "/accounts/staff/",
            { method: "POST", body: formData },
            initialData.csrfToken
          );

          const data = await readJson(res).catch(() => null);

          if (!res.ok) {
            throw new Error(apiErrorMessage(data, "خطا در ثبت کارشناس"));
          }

          setConsultants((prev) => [data, ...prev]);
          await fetchConsultants();

          return { ok: true, data };
        } else {
          const normalizedPayload = {
            first_name: payload.first_name,
            last_name: payload.last_name,
            username: payload.username || payload.email || "",
            email: payload.email,
            password: payload.password,
            mobile: payload.mobile,
            branch: payload.branch,
            full_name: `${payload.first_name || ""} ${payload.last_name || ""}`.trim(),
            role: payload.role || "AGENT",
            is_active: true,
          };

          const res = await apiFetch("/accounts/staff/", {
            method: "POST",
            body: JSON.stringify(normalizedPayload),
          }, initialData.csrfToken);

          const data = await res.json().catch(() => null);

          if (!res.ok) {
            const message = data && typeof data === "object"
              ? Object.values(data).flat().join(" / ")
              : "خطا در ثبت کارشناس";
            throw new Error(message);
          }

          setConsultants((prev) => [data, ...prev]);
          await fetchConsultants();

          return { ok: true, data };
        }
      } catch (error: any) {
        const message = error?.message || "خطا در ثبت کارشناس";
        setConsultantFormError(message);
        return { ok: false, error: message };
      } finally {
        setConsultantFormSubmitting(false);
      }
    },
    [initialData.csrfToken, fetchConsultants]
  );

  const fetchTasks = useCallback(async (filters?: { status?: string; dueDateFrom?: string; dueDateTo?: string }) => {
    if (!canRequestApi("/tasks/api/tasks/")) { setTasks([]); setTasksError(null); setTasksLoading(false); return []; }
    setTasksLoading(true);
    setTasksError(null);
    try {
      const params = new URLSearchParams({ page_size: "1000" });
      if (role === "consultant") params.set("scope", "mine");
      if (filters?.status && filters.status !== "all") params.set("status", filters.status);
      if (filters?.dueDateFrom) params.set("dueDateFrom", filters.dueDateFrom);
      if (filters?.dueDateTo) params.set("dueDateTo", filters.dueDateTo);

      const allTasks: any[] = [];
      let pageNumber = 1;
      while (true) {
        params.set("page", String(pageNumber));
        const res = await apiFetch(`/tasks/api/tasks/?${params.toString()}`, { method: "GET" }, initialData.csrfToken);
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(apiErrorMessage(data, "خطا در دریافت وظایف"));
        }
        const data = await res.json();
        const items = Array.isArray(data) ? data : (data.results ?? []);
        allTasks.push(...items);
        if (Array.isArray(data) || !data.next || items.length === 0) break;
        pageNumber += 1;
      }
      // List filters own their returned rows; board and calendar keep the full authorized set.
      if ((!filters?.status || filters.status === "all") && !filters?.dueDateFrom && !filters?.dueDateTo) {
        setTasks(allTasks);
      }
      return allTasks;
    } catch (err: any) {
      setTasksError(err?.message || "خطا در بارگذاری وظایف");
      throw err;
    } finally {
      setTasksLoading(false);
    }
  }, [initialData.csrfToken, role, currentConsultantId, permissions]);

  useEffect(() => {
    const refreshWorkItems = () => {
      void fetchTasks().catch(() => undefined);
      void fetchFollowups(); bumpFollowups();
      void refreshDashboard();
    };
    window.addEventListener("work-items-changed", refreshWorkItems);
    return () => window.removeEventListener("work-items-changed", refreshWorkItems);
  }, [fetchTasks, fetchFollowups, refreshDashboard, bumpFollowups]);

  const fetchTaskSummary = useCallback(async () => {
    if (!canRequestApi("/tasks/api/tasks/summary/")) return;
    try {
      const res = await apiFetch("/tasks/api/tasks/summary/", { method: "GET" }, initialData.csrfToken);
      if (res.ok) {
        const data = await res.json();
        setTaskSummary(data);
      }
    } catch (err) {
      console.error("Error fetching task summary:", err);
    }
  }, [initialData.csrfToken, permissions, role]);

  useEffect(() => {
    if (page !== "tasks-kanban" && page !== "create-task" && page !== "tasks-calendar" && page !== "my-tasks" && page !== "consultant-dashboard" && page !== "admin-dashboard") return;
    void fetchTasks().catch(() => undefined);
  }, [page, fetchTasks]);

  const createTask = useCallback(async (payload: Record<string, any>) => {
    const res = await apiFetch("/tasks/api/tasks/", { method: "POST", body: JSON.stringify(payload) }, initialData.csrfToken);
    const data = await readJson(res);
    if (!res.ok) {
      throw new Error(apiErrorMessage(data, "خطا در ایجاد وظیفه"));
    }
    setTasks((prev) => [data, ...prev]);
    bumpMyTasks();
    fetchTaskSummary();
    return data;
  }, [initialData.csrfToken, fetchTaskSummary, bumpMyTasks]);

  const updateTaskStatus = useCallback(async (id: string, status: string) => {
    const res = await apiFetch(`/tasks/api/tasks/${id}/`, { method: "PATCH", body: JSON.stringify({ status }) }, initialData.csrfToken);
    const data = await readJson(res);
    if (!res.ok) {
      throw new Error(apiErrorMessage(data, "خطا در تغییر وضعیت وظیفه"));
    }
    setTasks((prev) => prev.map((t) => String(t.id) === String(id) ? data : t));
    bumpMyTasks();
    fetchTaskSummary();
    return data;
  }, [initialData.csrfToken, fetchTaskSummary, bumpMyTasks]);

  const saveTask = useCallback(async (id: string, patch: Record<string, any>) => {
    const res = await apiFetch(`/tasks/api/tasks/${id}/`, { method: "PATCH", body: JSON.stringify(patch) }, initialData.csrfToken);
    const data = await readJson(res);
    if (!res.ok) {
      throw new Error(apiErrorMessage(data, "خطا در ذخیره وظیفه"));
    }
    setTasks((prev) => prev.map((t) => String(t.id) === String(id) ? data : t));
    bumpMyTasks();
    return data;
  }, [initialData.csrfToken, bumpMyTasks]);
  
  const deleteTask = useCallback(async (id: string) => {
    const res = await apiFetch(`/tasks/api/tasks/${id}/`, { method: "DELETE" }, initialData.csrfToken);
    if (!res.ok) {
      const data = await readJson(res);
      throw new Error(apiErrorMessage(data, "خطا در حذف وظیفه"));
    }
    setTasks((prev) => prev.filter((t) => String(t.id) !== String(id)));
    bumpMyTasks();
    fetchTaskSummary();
  }, [initialData.csrfToken, fetchTaskSummary, bumpMyTasks]);

  useEffect(() => {
    if (page === "admin-dashboard" || page === "consultant-dashboard" || page === "crm-dashboard") {
      refreshDashboard();
    }
  }, [page, refreshDashboard]);

  const upcomingFollowups = useMemo(() => {
    const activity = (f: FollowUp) =>
      new Date(f.updatedAt || f.createdAt || f.date || 0).getTime();

    return followups
      .filter((f) => f.status === "scheduled")
      .slice()
      .sort((a, b) => {
        const overdue = Number(isFollowUpOverdue(b)) - Number(isFollowUpOverdue(a));
        if (overdue !== 0) return overdue;

        const recency = activity(b) - activity(a);
        if (recency !== 0) return recency;

        return String(b.id).localeCompare(String(a.id));
      })
      .slice(0, 5);
  }, [followups]);

  const dashboardState = () => dashboardError ? (
    <div className="m-6 rounded-xl border border-border bg-card p-6" role="alert">
      <p>{dashboardError}</p>
      <button type="button" disabled={dashboardLoading} onClick={() => void refreshDashboard()} className="mt-3 cursor-pointer rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">تلاش مجدد</button>
    </div>
  ) : !dashboardLoaded ? <LoadingState label="در حال دریافت آمار داشبورد…" layout="dashboard" className="m-6" onRetry={refreshDashboard} /> : null;

  const renderAdminDashboard = () => dashboardState() || (
    <AdminDashboard role={role} userId={currentConsultantId} csrfToken={initialData.csrfToken} kpis={dashboardKpis} navigate={navigate} onRefresh={refreshDashboard} topConsultants={topConsultants} recentActivities={recentActivities} tasks={tasks} upcomingFollowups={upcomingFollowups} revenueMonthly={revenueMonthly} revenueDealTypes={revenueDealTypes} propertyComposition={propertyComposition} hotProperties={hotProperties} located={locatedProperties} properties={properties} onSaveTask={saveTask} onDeleteTask={deleteTask} />
  );
  const renderConsultantDashboard = () => dashboardState() || (
    <ConsultantDashboard
      role={role}
      csrfToken={initialData.csrfToken}
      navigate={navigate}
      tasks={tasks}
      followups={followups}
      userName={userName}
      consultantId={currentConsultantId}
      recentActivities={recentActivities}
      onSaveTask={saveTask}
      onDeleteTask={deleteTask}
      myReport={myReport}
      propertyComposition={propertyComposition}
      located={locatedProperties}
      kpis={{
        properties: dashboardKpis.totalProperties,
        propertyFiles: dashboardKpis.activePropertyFiles,
        openTasks: dashboardKpis.openTasks,
      }}
    />
  );

  const renderCrmPage = () => <CrmPages csrfToken={initialData.csrfToken} page={page} role={role} currentUserId={currentConsultantId} navigate={navigate} recordId={selectedCrmRecordId} />;

  const renderPage = () => {
    if (!pageIsAllowed(page, role, permissions)) return null;
    if (routeNotFound) return <ErrorPage status={404} />;
    const pageRegistry: Partial<Record<Page, () => React.ReactNode>> = {
      "admin-dashboard": renderAdminDashboard,
      "consultant-dashboard": renderConsultantDashboard,
      "crm-dashboard": () => (role === "consultant" ? renderConsultantDashboard() : renderAdminDashboard()),
      "properties": () => {
        return (
          <PropertiesPage
            navigate={navigate}
            role={role}
            properties={properties}
            loading={propertiesLoading}
            openPropertyDetail={openPropertyDetail}
            openPropertyEdit={openPropertyEdit}
            onArchive={archiveProperty}
            onDelete={deleteProperty}
            consultants={consultants}
            districtsList={districtsList}
            csrfToken={initialData.csrfToken}
          />
        );
      },
      "property-detail": () => {
        if (!selectedProperty || String(selectedProperty.id) !== String(selectedPropertyId)) {
          return (
            <div className="flex min-h-full items-center justify-center p-8" role={propertyDetailError ? "alert" : "status"} aria-live="polite">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">{propertyDetailError || (propertyDetailLoading || selectedPropertyId ? "در حال دریافت اطلاعات ملک…" : "شناسه ملک معتبر نیست.")}</p>
                {propertyDetailError && <button type="button" onClick={() => navigate("properties")} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">بازگشت به املاک</button>}
              </div>
            </div>
          );
        }
return (
          <PropertyDetail
            key={String(selectedProperty.id)}
            navigate={navigate}
            role={role}
            property={selectedProperty}
            currentUserId={currentConsultantId}
            csrfToken={initialData.csrfToken}
            onArchive={archiveProperty}
            onDelete={deleteProperty}
            onUpdateStatus={updatePropertyStatus}
            onApprove={(id) => reviewProperty(id, "approve")}
            onReject={(id, reason) => reviewProperty(id, "reject", reason)}
            openPropertyEdit={openPropertyEdit}
            openPropertyReport={(id) => navigate("property-reports", id)}
            onDeleteImage={deletePropertyImage}
            onUploadImages={uploadPropertyImages}
            onReorderImages={reorderPropertyImages}
            onUploadAppraisalReport={uploadAppraisalReport}
            onDeleteAppraisalReport={deleteAppraisalReport}
          />
        );
      },
      "property-reports": () => {
        const pid = selectedPropertyIdForReport || selectedPropertyId;
const prop = (properties || []).find((p) => String(p.id) === String(pid)) || selectedProperty;
return (
          <PropertyReportsPage
            csrfToken={initialData.csrfToken}
            propertyId={pid ? String(pid) : null}
            propertyPreview={prop}
            onBack={() => {
              if (pid) navigate("property-detail", pid); else navigate("properties");
            }}
          />
        );
      },
      "edit-property": () => {
        const editTargetId = editingPropertyId || selectedPropertyId;
if (!selectedProperty || String(selectedProperty.id) !== String(editTargetId)) {
          return (
            <div className="flex min-h-full items-center justify-center p-8" role={propertyDetailError ? "alert" : "status"} aria-live="polite">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">{propertyDetailError || (propertyDetailLoading || selectedPropertyId ? "در حال دریافت اطلاعات ملک…" : "شناسه ملک معتبر نیست.")}</p>
                {propertyDetailError && <button type="button" onClick={() => navigate("properties")} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">بازگشت به املاک</button>}
              </div>
            </div>
          );
        }
return (
          <EditPropertyWizard
            navigate={(targetPage) => navigate(targetPage, targetPage === "property-detail" || targetPage === "edit-property" ? editTargetId ?? undefined : undefined)}
            role={role}
            property={selectedProperty}
            propertyId={editTargetId}
            onSubmit={submitProperty}
            isSubmitting={propertyFormSubmitting}
            submitError={propertyFormError}
            consultants={consultants}
            districtsList={districtsList}
            properties={properties}
            csrfToken={initialData.csrfToken}
          />
        );
      },
      "property-files": () => {
        return (
          <PropertyFilesPage
            navigate={navigate}
            initialTab={page === "property-files-explore" || page === "crm-explore" ? "explore" : "mine"}
            role={role}
            currentConsultantId={currentConsultantId}
            consultants={consultants}
            properties={properties}
            propertyFiles={propertyFiles}
            onAction={handlePropertyFileAction}
            loading={propertyFilesLoading}
          />
        );
      },
      "create-property-file": () => <CreatePropertyFileWizard navigate={navigate} role={role} preselectedPropertyId={selectedPropertyId || undefined} currentConsultantId={currentConsultantId} currentConsultant={consultants.find(c=>String(c.user?.id||c.id)===String(currentConsultantId))} consultants={consultants} properties={properties} onSubmit={submitPropertyFile} isSubmitting={propertyFileFormSubmitting} submitError={propertyFileFormError} csrfToken={initialData.csrfToken}/>,
      "edit-property-file": () => {
        if (!selectedPropertyFile || String(selectedPropertyFile.id) !== String(selectedPropertyFileId)) {
          return (
            <div className="flex min-h-full items-center justify-center p-8" role={propertyFileDetailError ? "alert" : "status"} aria-live="polite">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">{propertyFileDetailError || (propertyFileDetailLoading || selectedPropertyFileId ? "در حال دریافت اطلاعات فایل…" : "شناسه فایل معتبر نیست.")}</p>
                {propertyFileDetailError && <button type="button" onClick={() => navigate("property-files")} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">بازگشت به فایل‌ها</button>}
              </div>
            </div>
          );
        }
return (
          <CreatePropertyFileWizard
            key={`edit-propertyFile-${selectedPropertyFile.id}`}
            navigate={navigate}
            role={role}
            editingPropertyFile={selectedPropertyFile}
            currentConsultantId={currentConsultantId}
            currentConsultant={consultants.find(c => String(c.user?.id || c.id) === String(currentConsultantId))}
            consultants={consultants}
            properties={properties}
            onSubmit={submitPropertyFile}
            isSubmitting={propertyFileFormSubmitting}
            submitError={propertyFileFormError}
            csrfToken={initialData.csrfToken}
          />
        );
      },
      "property-file-detail": () => {
        if (!selectedPropertyFile || String(selectedPropertyFile.id) !== String(selectedPropertyFileId)) {
          return (
            <div className="flex min-h-full items-center justify-center p-8" role={propertyFileDetailError ? "alert" : "status"} aria-live="polite">
              <div className="text-center">
                <p className="text-sm text-muted-foreground">{propertyFileDetailError || (propertyFileDetailLoading || selectedPropertyFileId ? "در حال دریافت جزئیات فایل…" : "شناسه فایل معتبر نیست.")}</p>
                {propertyFileDetailError && <button type="button" onClick={() => navigate("property-files")} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">بازگشت به فایل‌ها</button>}
              </div>
            </div>
          );
        }
return (
          <PropertyFileDetailPage
            navigate={(p, id) => navigate(p as Page, id)}
            role={role}
            propertyFile={selectedPropertyFile}
            onAction={handlePropertyFileAction}
          />
        );
      },
      "consultants": () => {
        return (
          <ConsultantsPage
            navigate={navigate}
            consultants={consultants}
            loading={consultantsLoading}
            error={consultantsError}
            onToggleActive={toggleConsultantActive}
            onDelete={deleteConsultant}
            onEdit={editConsultant}
            csrfToken={initialData.csrfToken}
            initialConsultantId={selectedConsultantId}
          />
        );
      },
      "add-consultant": () => {
        return (
          <AddConsultantPage
            navigate={navigate}
            onSubmit={submitConsultant}
            isSubmitting={consultantFormSubmitting}
            submitError={consultantFormError}
            districtsList={districtsList}
            role={role}
          />
        );
      },
      "edit-consultant": () => {
        return (
          <EditConsultantPage
            navigate={navigate}
            consultant={consultants.find((c) => String(c.id) === String(selectedConsultantId))}
            onSubmit={submitConsultantUpdate}
            isSubmitting={consultantFormSubmitting}
            submitError={consultantFormError}
            districtsList={districtsList}
            role={role}
          />
        );
      },
      "follow-ups": () => {
        return (
          <FollowUpsPage
            key={page}
            navigate={navigate}
            followups={followups}
            onArchive={archiveFollowup}
            onDelete={deleteFollowup}
            csrfToken={initialData.csrfToken}
            onChanged={() => { void fetchFollowups(); bumpFollowups(); void fetchTasks().catch(() => undefined); void refreshDashboard(); }}
            onEdit={editFollowup}
            onLoad={loadFollowups}
            refreshKey={followupsRefreshKey}
            currentUserId={currentConsultantId}
            page={page}
            role={role}
            consultants={consultants}
            properties={properties}
          />
        );
      },
      "create-followup": () => {
        return (
          <CreateFollowUp
            csrfToken={initialData.csrfToken}
            navigate={navigate}
            role={role}
            onSubmit={submitFollowup}
            isSubmitting={followupsLoading}
            submitError={followupsError}
            currentUserId={currentConsultantId}
            consultants={consultants}
            properties={properties}
            userName={userName}
          />
        );
      },
      "edit-followup": () => {
        const editing = selectedFollowup && String(selectedFollowup.id) === String(selectedFollowupId)
          ? selectedFollowup
          : undefined;
if (!editing) {
          return <LoadingState label="در حال بارگذاری پیگیری…" className="m-6" />;
        }
return (
          <CreateFollowUp
            csrfToken={initialData.csrfToken}
            navigate={navigate}
            role={role}
            onSubmit={submitFollowup}
            isSubmitting={followupsLoading}
            submitError={followupsError}
            currentUserId={currentConsultantId}
            consultants={consultants}
            properties={properties}
            userName={userName}
            editingFollowup={editing}
          />
        );
      },
      "tickets-sent": () => {
        return (
          <TicketsPage
            page={page}
            role={role}
            navigate={navigate}
            csrfToken={initialData.csrfToken}
            currentUserId={currentConsultantId}
            initialTicketId={selectedTicketId}
            onUnreadChanged={() => { void fetchTicketUnreadCount().catch(() => {}); }}
          />
        );
      },
      "crm-inbox": renderCrmPage,
      "activity": () => {
        return <NotificationsRecordsPage csrfToken={initialData.csrfToken} />;
      },
      "manage-attributes": () => {
        return <AttributesPage csrfToken={initialData.csrfToken} />;
      },
      "manage-property-types": () => <PropertyTypesPage csrfToken={initialData.csrfToken} />,
      "manage-channels": () => <MarketingChannelsPage csrfToken={initialData.csrfToken} />,
      "manage-districts": () => {
        return <DistrictsPage csrfToken={initialData.csrfToken} onDistrictsChanged={() => {
        apiFetch("/common/api/districts/", { method: "GET" }, initialData.csrfToken)
          .then(res => res.ok ? res.json() : [])
          .then(data => setDistrictsList(data))
          .catch(() => {});
      }} />;
      },
      "settings-workspace": () => {
        return <SettingsPage page={page} navigate={navigate} role={role} csrfToken={initialData.csrfToken} />;
      },
      "my-properties": () => {
        return (
          <MyPropertiesPage
            navigate={navigate}
            consultants={consultants}
            consultantId={currentConsultantId}
            openPropertyDetail={openPropertyDetail}
            openPropertyEdit={openPropertyEdit}
            onArchive={archiveProperty}
            csrfToken={initialData.csrfToken}
            userName={userName}
          />
        );
      },
      "all-properties": () => {
        return (
          <MyPropertiesPage
            navigate={navigate}
            consultants={consultants}
            consultantId={currentConsultantId}
            openPropertyDetail={openPropertyDetail}
            openPropertyEdit={openPropertyEdit}
            onArchive={archiveProperty}
            csrfToken={initialData.csrfToken}
            userName={userName}
          />
        );
      },
      "my-tasks": () => {
        return (
          <TasksWorkspacePage
            page={page}
            error={tasksError}
            list={{
              tasks,
              consultantId: currentConsultantId,
              role,
              onLoad: fetchTasks,
              refreshKey: myTasksRefreshKey,
              onSave: saveTask,
              onStatusChange: updateTaskStatus,
              onDelete: deleteTask,
            }}
            board={{
              key: page,
              tasks,
              loading: tasksLoading,
              consultants,
              properties,
              onCreate: createTask,
              onStatusChange: updateTaskStatus,
              onSave: saveTask,
              onDelete: deleteTask,
              currentUserId: currentConsultantId,
              role,
              taskTypesList,
              initialCreateOpen: page === "create-task",
              onCreateDismiss: page === "create-task" ? () => navigate("my-tasks") : undefined,
            }}
            calendar={{ tasks }}
          />
        );
      },
      "my-profile": () => {
        return <MyProfilePage page={page} navigate={navigate} userName={userName} role={role} csrfToken={initialData.csrfToken} onProfileUpdated={(newName) => { setUserName(newName); if (role === "admin") { fetchAdminProfile(); } }} districtsList={districtsList} />;
      }
    };
    pageRegistry["my-property-files"] = pageRegistry["property-files"];
    pageRegistry["property-files-explore"] = pageRegistry["property-files"];
    pageRegistry["crm-explore"] = pageRegistry["property-files"];
    pageRegistry["guide"] = pageRegistry["settings-workspace"];
    pageRegistry["tasks-kanban"] = pageRegistry["my-tasks"];
    pageRegistry["tasks-calendar"] = pageRegistry["my-tasks"];
    pageRegistry["create-task"] = pageRegistry["my-tasks"];
    pageRegistry["my-followups"] = pageRegistry["follow-ups"];
    pageRegistry["tickets-received"] = pageRegistry["tickets-sent"];
    pageRegistry["tickets-all"] = pageRegistry["tickets-sent"];
    pageRegistry["create-ticket"] = pageRegistry["tickets-sent"];
    pageRegistry["crm-property-register"] = pageRegistry["crm-inbox"];
    pageRegistry["add-property"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-property-cases"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-reviews"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-inquiries"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-inquiry-register"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-introductions"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-viewings"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-contacts"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-pipelines"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-deals"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-contracts"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-finance"] = pageRegistry["crm-inbox"];
    pageRegistry["crm-reports"] = pageRegistry["crm-inbox"];
    pageRegistry["document-search"] = () => <DocumentSearchPage role={role} csrfToken={initialData.csrfToken} navigate={navigate} />;
    pageRegistry["settings-contract-templates"] = () => <ContractTemplatesPage csrfToken={initialData.csrfToken} />;
    pageRegistry["settings-ai"] = pageRegistry["settings-workspace"];
    pageRegistry["settings-numbering"] = pageRegistry["settings-workspace"];
    pageRegistry["settings-permissions"] = pageRegistry["settings-workspace"];
    pageRegistry["settings-ranges"] = pageRegistry["settings-workspace"];
    pageRegistry["settings-notifications"] = pageRegistry["settings-workspace"];
    pageRegistry["settings-login-options"] = pageRegistry["settings-workspace"];
    pageRegistry["crm-settings"] = pageRegistry["settings-workspace"];
    pageRegistry["crm-deal-types"] = renderCrmPage;
    pageRegistry["my-profile-edit"] = pageRegistry["my-profile"];
    pageRegistry["my-profile-security"] = pageRegistry["my-profile"];
    const renderer = pageRegistry[page];
    return renderer ? renderer() : <ErrorPage status={404} />;
  };

  const handleLogout = () => {
    setLogoutConfirm(false);

    beginIntentionalLogout();

    void (async () => {
      const logoutUrl = initialData.logoutUrl || "/accounts/logout/";
      const loginUrl = initialData.loginUrl || "/accounts/login/";

      try {
        try {
          await fetch(loginUrl, {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          });
        } catch {
        }

        const res = await apiFetch(logoutUrl, { method: "POST" });

        if (!res.ok) {
          cancelIntentionalLogout();
          return;
        }

        window.location.assign(loginUrl);
      } catch {
        cancelIntentionalLogout();
      }
    })();
  };

  const currentUserImageUrl = role === "admin"
    ? (adminProfile?.profile_image ?? null)
    : (ownStaffProfile?.profile_image ?? null);

  if (!initialData.isAuthenticated) {
    return (
      <>
        <React.Suspense fallback={<LoadingState label="در حال بارگذاری صفحه ورود…" className="m-6" />}>
          <LoginPage initialData={initialData} navigate={navigate} />
        </React.Suspense>
      </>
    );
  }

  return (
    <PermissionProvider permissions={permissions} role={role}>
    <div className="fixed inset-0 flex min-h-0 overflow-hidden bg-background">
      <div className="hidden md:flex h-full">
        <Sidebar userId={initialData.currentConsultantId || undefined} role={role} page={page} navigate={navigate} collapsed={collapsed} setCollapsed={setCollapsed} userName={userName} userImageUrl={currentUserImageUrl} ticketUnreadCount={ticketUnreadCount} pendingReviewCount={pendingReviewCount} onLogout={() => setLogoutConfirm(true)} />
      </div>
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 flex h-full shadow-xl" role="dialog" aria-modal="true" aria-label="منوی اصلی">
            <Sidebar userId={initialData.currentConsultantId || undefined} role={role} page={page} navigate={(target, id) => { setMobileNavOpen(false); navigate(target, id); }} collapsed={false} setCollapsed={() => undefined} userName={userName} userImageUrl={currentUserImageUrl} ticketUnreadCount={ticketUnreadCount} pendingReviewCount={pendingReviewCount} onLogout={() => { setMobileNavOpen(false); setLogoutConfirm(true); }} />
          </div>
        </div>
      ) : null}
      <div className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
        <TopBar collapsed={collapsed} onToggleSidebar={() => setCollapsed((value) => !value)} userName={userName} userImageUrl={currentUserImageUrl} role={role} onCmd={() => setCmdOpen(true)} onNotif={() => setNotifOpen((p) => !p)} onMenu={() => setMobileNavOpen(true)} notifOpen={notifOpen} unreadCount={unreadCount} />
        <main dir="rtl" className="min-h-0 min-w-0 w-full flex-1 overflow-y-auto">
          <div className="mx-auto h-full min-w-0 w-full max-w-[80rem]">
            <React.Suspense fallback={<LoadingState label="در حال بارگذاری بخش…" className="m-6" />}>
              {renderPage()}
            </React.Suspense>
          </div>
        </main>
        <div id="page-actions" className="shrink-0 empty:hidden" />
      </div>
      <OverdueWorkReminder userId={currentConsultantId} role={role} />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} navigate={navigate} role={role} permissions={permissions} />
      <NotifDrawer canViewActivity={pageIsAllowed("activity", role, permissions)} currentUserId={currentConsultantId} canViewTasks={pageIsAllowed("my-tasks", role, permissions)} canViewFollowups={pageIsAllowed("my-followups", role, permissions)} onRead={(id) => { setNotifications(prev => prev.map(n => String(n.id) === String(id) ? {...n, isRead: true, is_read: true, read: true} : n)); setUnreadCount(prev => Math.max(0, prev - 1)); }} open={notifOpen} onClose={() => setNotifOpen(false)} notifications={notifications} csrfToken={initialData.csrfToken} onOpenTicket={(id, folder) => navigate(folder === "sent" ? "tickets-sent" : "tickets-received", id)} onOpenProperty={(id) => navigate("property-detail", id)} onOpenPropertyFile={(id) => navigate("property-file-detail", id)} />
      <ConfirmModal open={logoutConfirm} title="خروج از حساب؟" message="به صفحه ورود بازگردانده می‌شوید." onConfirm={handleLogout} onCancel={() => setLogoutConfirm(false)} />
    </div>
    </PermissionProvider>
  );
}
