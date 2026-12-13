export function isPropertyCompletionReady(record: {status?: string; resulting_property?: number | string | null} | null | undefined): boolean {
  return record?.status === 'COMPLETED' && Number(record.resulting_property) > 0;
}
