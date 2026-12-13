import type { Role } from "./types";

export function canOverrideTitle(role?: Role): boolean {
  return role === "admin" || role === "general_manager" || role === "internal_manager" || role === "range_manager";
}
