import type { ResourceMapItem } from "@/types/sihe";

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function filterResourcesBySearch(
  items: ResourceMapItem[],
  query: string,
): ResourceMapItem[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return items;

  return items.filter((item) => {
    const name = normalizeSearchText(item.name);
    const address = normalizeSearchText(item.address ?? "");
    return name.includes(normalizedQuery) || address.includes(normalizedQuery);
  });
}
