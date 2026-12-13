import { setMarketingChannelLabels } from "./marketingChannelLabels";
import { useEffect, useSyncExternalStore } from "react";
import { apiFetch, apiErrorMessage, readJson } from "./apiClient";

export type MarketingChannel = { id: number; code: string; label: string; kind: "publish" | "incoming"; is_active: boolean; retired: boolean };
let snapshot: { rows: MarketingChannel[]; loading: boolean; error: string } = { rows: [], loading: true, error: "" };
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
const emit = () => listeners.forEach(notify => notify());
export function refreshMarketingChannels(csrfToken?: string): Promise<void> {
  if (pending) return pending;
  pending = (async () => {
    try {
      const response = await apiFetch("/basics/api/marketing-channels/?all=1&include_retired=1", {}, csrfToken);
      const data = await readJson(response);
      if (!response.ok || !Array.isArray(data)) throw new Error(apiErrorMessage(data, "دریافت کانال‌ها انجام نشد."));
      setMarketingChannelLabels(data);
      snapshot = { rows: data, loading: false, error: "" };
    } catch (error) {
      snapshot = { ...snapshot, loading: false, error: error instanceof Error ? error.message : "دریافت کانال‌ها انجام نشد." };
    } finally { pending = null; emit(); }
  })();
  return pending;
}
export function useMarketingChannels(csrfToken?: string, enabled = true) {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  useEffect(() => { if (enabled && snapshot.loading) void refreshMarketingChannels(csrfToken); }, [csrfToken, enabled]);
  return state;
}
export function channelOptions(rows: MarketingChannel[], kind: "publish" | "incoming", current?: string | null) {
  return rows.filter(row => row.kind === kind && ((row.is_active && !row.retired) || row.code === current));
}
