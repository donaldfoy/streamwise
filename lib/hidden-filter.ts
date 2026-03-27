export type FilterContext =
  | "home_feed"
  | "discovery_rail"
  | "search_browse"
  | "search_exact_title"
  | "person_credits"
  | "title_detail";

const DISCOVERY_CONTEXTS = new Set<FilterContext>(["home_feed", "discovery_rail", "search_browse"]);

export function makeTitleKey(id: number, mediaType: string): string {
  return `${mediaType}-${id}`;
}

export function shouldFilterHiddenTitle(
  itemId: number,
  mediaType: string,
  hiddenKeys: Set<string>,
  context: FilterContext
): boolean {
  if (!hiddenKeys.has(makeTitleKey(itemId, mediaType))) return false;
  return DISCOVERY_CONTEXTS.has(context);
}

export function isExactTitleSearch(query: string, itemTitle: string): boolean {
  if (!query || !itemTitle) return false;
  const q = query.toLowerCase().trim();
  const t = itemTitle.toLowerCase().trim();
  return t.startsWith(q) || q.startsWith(t) || t === q;
}
