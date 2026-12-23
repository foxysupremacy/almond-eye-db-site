import { LEGACY_HASH_TO_V2_ROUTE } from "@/app/tabs";
import { extractShareCodeFromUrl } from "@/lib/share-link";

/**
 * Resolve legacy root `/` URLs (hashes and query params) to their canonical v2 route
 * while preserving share payloads (`#share=`, `?share=`, `#s=`, `?s=`), `#parenting=<deflate>`,
 * and legacy tab hashes (`#main`, `#parent-deck`, `#visualizer`, etc.).
 */
export function resolveLegacyRootRedirect(search: string, hash: string, fullHref?: string): string {
  const normalizedSearch = search || "";
  const normalizedHash = hash || "";
  const combined = fullHref || `/${normalizedSearch}${normalizedHash}`;

  // 1. Preserve build share payloads (#share=, ?share=, #s=, ?s=)
  if (extractShareCodeFromUrl(combined)) {
    return `/deck${normalizedSearch}${normalizedHash}`;
  }

  // 2. Preserve legacy compressed parenting links (#parenting=<deflate>)
  if (normalizedHash.startsWith("#parenting=")) {
    return `/parenting${normalizedSearch}${normalizedHash}`;
  }

  // 3. Map legacy root tab hashes (#main, #parent-deck, #visualizer, #stamina, #rankings, #veterans, #collection)
  const hashKey = normalizedHash.replace(/^#/, "").split("=")[0];
  if (hashKey && LEGACY_HASH_TO_V2_ROUTE[hashKey]) {
    return `${LEGACY_HASH_TO_V2_ROUTE[hashKey]}${normalizedSearch}`;
  }

  // 4. Default bare `/` (or unrecognized hash) -> `/deck`
  return `/deck${normalizedSearch}${normalizedHash}`;
}
