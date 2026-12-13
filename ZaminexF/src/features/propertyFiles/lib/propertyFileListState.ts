import { useMemo } from "react";
import type { SetStateAction } from "react";
import type { Page, Role } from "../../../shared/lib/types";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { buildAppPath } from "../../../shared/lib/appRouting";
import { PAGE_SIZE_OPTIONS } from "../../../shared/lib/constants";

const filterKeys = [
  "status",
  "consultant",
  "property",
  "dealType",
  "rentMin",
  "rentMax",
  "depositMin",
  "depositMax",
  "saleMin",
  "saleMax",
  "propertyTypeRef",
  "city",
  "district",
  "areaMin",
  "areaMax",
] as const;
type Filters = Record<string, string>;
const isAttributeFilter = (key: string) =>
  key.startsWith("attr_") || key.startsWith("fileattr_");
export function readPropertyFileListState(query: URLSearchParams, role?: Role, canDelegate=false) {
  void role;
  const requestedScope = query.get("responsibility");
  const responsibilityScope: "mine" | "range" | "all" = canDelegate
    ? requestedScope === "mine" ? "mine" : requestedScope === "range" ? "range" : "all"
    : "mine";
  const filters = Object.fromEntries(
    filterKeys.map((key) => [key, query.get(key) || ""]),
  ) as Filters;
  for (const [key, value] of query.entries()) {
    if (isAttributeFilter(key)) filters[key] = value;
  }
  if (
    !["", "DRAFT", "ACTIVE", "PAUSED", "SOLD", "EXPIRED", "ARCHIVED"].includes(
      filters.status,
    )
  )
    filters.status = "";
  if (!canDelegate) filters.consultant = "";
  const page = Number(query.get("page"));
  const size = Number(query.get("page_size"));
  return {
    responsibilityScope,
    filters,
    view:
      query.get("view") === "table" ? ("table" as const) : ("card" as const),
    search: query.get("q") || "",
    showSoldOnly: query.get("show_sold") === "1",
    currentPage: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : 20,
    sortCol: [
      "status",
      "title",
      "dealType",
      "channels",
      "created_at",
      "consultant",
    ].includes(query.get("sort") || "")
      ? query.get("sort")
      : null,
    sortDir:
      query.get("direction") === "desc" ? ("desc" as const) : ("asc" as const),
  };
}

/** Only list display state is shareable; selected records and modal state stay in memory. */
export function usePropertyFileListState(role?: Role, canDelegate=false) {
  const { query, update } = usePageQuery();
  const queryString = query.toString();
  const state = useMemo(
    () => readPropertyFileListState(new URLSearchParams(queryString), role, canDelegate),
    [queryString, role, canDelegate],
  );
  function setter<K extends keyof typeof state>(key: K, queryKey: string) {
    return (action: SetStateAction<(typeof state)[K]>) => {
      const current = readPropertyFileListState(
        new URLSearchParams(window.location.search),
        role, canDelegate,
      );
      const value =
        typeof action === "function"
          ? (action as (previous: (typeof state)[K]) => (typeof state)[K])(
              current[key],
            )
          : action;
      if (key === "filters") {
        const next = value as Filters;
        const cleared = Object.fromEntries(
          Object.keys(current.filters)
            .filter((filterKey) => !(filterKey in next))
            .map((filterKey) => [filterKey, null]),
        );
        update({ ...cleared, ...next }, true);
      } else
        update(
          {
            [queryKey]:
              value === null || value === false
                ? null
                : value === true
                  ? "1"
                  : String(value),
          },
          true,
        );
    };
  }
  return {
    ...state,
    setResponsibilityScope: setter("responsibilityScope", "responsibility"),
    setFilters: setter("filters", ""),
    setView: setter("view", "view"),
    setSearch: setter("search", "q"),
    setShowSoldOnly: setter("showSoldOnly", "show_sold"),
    setCurrentPage: setter("currentPage", "page"),
    setPageSize: setter("pageSize", "page_size"),
    setSortCol: setter("sortCol", "sort"),
    setSortDir: setter("sortDir", "direction"),
  };
}

const listPages: Page[] = [
  "property-files",
  "my-property-files",
  "property-files-explore",
  "crm-explore",
];
function safeListReturn(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !value.startsWith("/app/") ||
    value.includes("#")
  )
    return null;
  const path = value.split("?")[0];
  return listPages.some((page) => buildAppPath(page) === path) ? value : null;
}

/** Retain a local list URL through detail/edit; never use arbitrary history URLs as destinations. */
export function propertyFileNavigation(
  nextPage: Page,
  id: string | number | undefined,
  location: { pathname: string; search: string },
  historyState: unknown,
) {
  let destination = buildAppPath(nextPage, id);
  const prior =
    historyState && typeof historyState === "object"
      ? safeListReturn(
          (historyState as Record<string, unknown>).propertyFileListReturn,
        )
      : null;
  const currentList = safeListReturn(`${location.pathname}${location.search}`);
  let returnTo: string | null = null;
  if (
    [
      "property-file-detail",
      "edit-property-file",
      "create-property-file",
    ].includes(nextPage)
  )
    returnTo = currentList || prior;
  if (
    listPages.includes(nextPage) &&
    prior &&
    prior.split("?")[0] === destination
  )
    destination = prior;
  return {
    destination,
    state: {
      page: nextPage,
      ...(returnTo ? { propertyFileListReturn: returnTo } : {}),
    },
  };
}

export function propertyFileReturnPage(role?: Role): Page {
  if (typeof window !== "undefined") {
    const prior = safeListReturn(window.history.state?.propertyFileListReturn);
    const page = listPages.find(
      (page) => prior?.split("?")[0] === buildAppPath(page),
    );
    if (page) return page;
  }
  return role === "consultant" ? "my-property-files" : "property-files";
}
