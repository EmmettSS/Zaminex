type LocalDateTimeParts = { date: string; time: string };

// CRM wall-clock values always belong to Tehran, independently of the device.
function localDateTimeParts(value: string): LocalDateTimeParts {
  if (!value) return { date: "", time: "09:00" };
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return { date: value, time: "09:00" };
  const normalized = value.replace(" ", "T");
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const parsed = new Date(zoned ? normalized : `${normalized}+03:30`);
  if (Number.isNaN(parsed.getTime())) return { date: "", time: "09:00" };
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(parsed).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function localDateTimeToIso(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return "";
  // Tehran has used UTC+03:30 without DST since 2023. Derive the offset from
  // Intl so historical dates retain their actual timezone rules as well.
  const wall = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) return "";
  let instant = wall;
  for (let i = 0; i < 3; i += 1) {
    const parts = localDateTimeParts(new Date(instant).toISOString());
    const shown = Date.parse(`${parts.date}T${parts.time}:00Z`);
    const delta = wall - shown;
    if (!delta) return new Date(instant).toISOString();
    instant += delta;
  }
  return "";
}

export { localDateTimeParts, localDateTimeToIso };
export type { LocalDateTimeParts };
