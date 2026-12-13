/**
 * OSM requires a Referer for web tiles. Private CRM pages suppress it by default.
 * Override only tile images: send the origin, never a private path or share token.
 * Keep the provider's normal URL/caching and visible licence attribution.
 */
export const mapTileOptions = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  referrerPolicy: "strict-origin",
} as const;
