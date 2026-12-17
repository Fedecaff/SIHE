import { describe, expect, it } from "vitest";
import type { ResourceMapItem } from "@/types/sihe";
import {
  filterResourcesBySearch,
  normalizeSearchText,
} from "@/lib/resourceSearch";

function item(
  partial: Pick<ResourceMapItem, "id" | "name" | "address">,
): ResourceMapItem {
  return {
    type: "hidrante",
    status: "operativo",
    accessibility: null,
    capacity: null,
    observations: null,
    last_verified_at: null,
    last_verified_by_id: null,
    lat: 0,
    lng: 0,
    ...partial,
  };
}

const items: ResourceMapItem[] = [
  item({ id: "1", name: "Hidrante Esquiú", address: "Av. Esquiú 120" }),
  item({ id: "2", name: "Tanque Centro", address: "San Martín 50" }),
  item({ id: "3", name: "Espejo Norte", address: "Belgrano 200" }),
];

describe("normalizeSearchText", () => {
  it("minúsculas, sin tildes, trim y espacios colapsados", () => {
    expect(normalizeSearchText("  Esquiú   Norte  ")).toBe("esquiu norte");
  });
});

describe("filterResourcesBySearch", () => {
  it("query vacía devuelve todos los ítems", () => {
    expect(filterResourcesBySearch(items, "")).toEqual(items);
    expect(filterResourcesBySearch(items, "   ")).toEqual(items);
  });

  it("filtra por nombre", () => {
    expect(filterResourcesBySearch(items, "Tanque")).toEqual([items[1]]);
  });

  it("filtra por dirección", () => {
    expect(filterResourcesBySearch(items, "Belgrano")).toEqual([items[2]]);
  });

  it("no distingue mayúsculas ni tildes", () => {
    expect(filterResourcesBySearch(items, "esquiu")).toEqual([items[0]]);
    expect(filterResourcesBySearch(items, "ESQUIÚ")).toEqual([items[0]]);
  });

  it("sin resultados", () => {
    expect(filterResourcesBySearch(items, "inexistente")).toEqual([]);
  });
});
