let labels: Record<string, string> = {};
export function setMarketingChannelLabels(rows: {kind: string; code: string; label: string}[]) {
  labels = Object.fromEntries(rows.map(row => [`${row.kind}:${row.code}`, row.label]));
}
export function marketingChannelLabel(code: string, kind = "publish") {
  return labels[`${kind}:${code}`];
}
