import type { Page, Role } from "./types";
import { getNavigationGroups } from "./navigation";

export type NavPageItem = {
  page: Page;
  label: string;
  section: string;
  keywords?: string;
};

export function getRoleNavPages(role?: Role, permissions?: string[] | null): NavPageItem[] {
  return getNavigationGroups(role, permissions).flatMap((group) => group.items.map((item) => ({
    page: item.page,
    label: item.label,
    section: group.heading,
    keywords: item.keywords,
  })));
}
