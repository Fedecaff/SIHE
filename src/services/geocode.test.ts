import { afterEach, describe, expect, it, vi } from "vitest";
import { geocodeCityAddress, reverseGeocodeCity } from "@/services/geocode";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function decodeFetchUrl(input: RequestInfo | URL): string {
  return decodeURIComponent(String(input).replace(/\+/g, " "));
}

function normalizeFetchUrl(input: RequestInfo | URL): string {
  return decodeFetchUrl(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function nominatimHit(overrides: Record<string, unknown> = {}) {
  return {
    lat: "-28.4696",
    lon: "-65.7795",
    display_name:
      "Rivadavia 500, San Fernando del Valle de Catamarca, Catamarca, Argentina",
    name: "Rivadavia",
    category: "place",
    addresstype: "building",
    address: {
      road: "Rivadavia",
      house_number: "500",
      city: "San Fernando del Valle de Catamarca",
      state: "Catamarca",
    },
    ...overrides,
  };
}

function photonHit(overrides: Record<string, unknown> = {}) {
  return {
    geometry: { coordinates: [-65.78, -28.47] },
    properties: {
      name: "Rivadavia",
      housenumber: "500",
      city: "Catamarca",
      state: "Catamarca",
      type: "house",
      osm_key: "place",
    },
    ...overrides,
  };
}

describe("geocodeCityAddress", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("usa Nominatim como principal y no llama a Photon si hay resultado", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("nominatim.openstreetmap.org/search");
      expect(url).not.toContain("photon.komoot.io");
      return jsonResponse([nominatimHit()]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCityAddress("Rivadavia 500");

    expect(result).toEqual({
      lat: -28.4696,
      lng: -65.7795,
      label:
        "Rivadavia 500, San Fernando del Valle de Catamarca, Catamarca",
    });
    expect(fetchMock).toHaveBeenCalled();
    for (const call of fetchMock.mock.calls) {
      expect(String(call[0])).toContain("nominatim.openstreetmap.org");
      expect(String(call[0])).not.toContain("photon.komoot.io");
    }
  });

  it("cae a Photon cuando Nominatim falla por red", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("nominatim.openstreetmap.org")) {
        throw new TypeError("Failed to fetch");
      }
      expect(url).toContain("photon.komoot.io/api");
      return jsonResponse({ features: [photonHit()] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCityAddress("Rivadavia 500");

    expect(result.lat).toBe(-28.47);
    expect(result.lng).toBe(-65.78);
    expect(result.label).toContain("Rivadavia");
    expect(
      fetchMock.mock.calls.some((call) =>
        String(call[0]).includes("photon.komoot.io"),
      ),
    ).toBe(true);
  });

  it("cae a Photon cuando Nominatim responde HTTP 500", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("nominatim.openstreetmap.org")) {
        return jsonResponse({ error: "server" }, 500);
      }
      return jsonResponse({ features: [photonHit()] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCityAddress("Rivadavia 500");

    expect(result.lat).toBe(-28.47);
    expect(result.lng).toBe(-65.78);
  });

  it("lanza error de conexión cuando fallan ambos proveedores", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(geocodeCityAddress("Rivadavia 500")).rejects.toThrow(
      "Sin conexión al servicio de direcciones. Revisá internet o bloqueadores.",
    );
  });

  it("lanza «No se encontró» cuando ambos responden vacío", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("nominatim.openstreetmap.org")) {
        return jsonResponse([]);
      }
      return jsonResponse({ features: [] });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(geocodeCityAddress("Calle Inventada 999")).rejects.toThrow(
      'No se encontró. Probá "San Martín y Junín" o "Rivadavia 500".',
    );
  });

  it("resuelve intersecciones con Nominatim directo", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("nominatim.openstreetmap.org/search");
      expect(decodeFetchUrl(input)).toMatch(/San Mart[ií]n y Jun[ií]n/i);
      return jsonResponse([
        nominatimHit({
          lat: "-28.4701",
          lon: "-65.7802",
          name: "San Martín y Junín",
          address: {
            road: "San Martín",
            city: "San Fernando del Valle de Catamarca",
            state: "Catamarca",
          },
        }),
      ]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCityAddress("San Martín y Junín");

    expect(result).toEqual({
      lat: -28.4701,
      lng: -65.7802,
      label: "San Martín y Junín, Catamarca",
    });
    expect(
      fetchMock.mock.calls.every(
        (call) => !String(call[0]).includes("photon.komoot.io"),
      ),
    ).toBe(true);
  });

  it("resuelve intersecciones por tramos cuando el cruce directo no aparece", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const decoded = decodeFetchUrl(input);
      const normalized = normalizeFetchUrl(input);

      if (!url.includes("nominatim.openstreetmap.org")) {
        throw new Error(`URL inesperada: ${url}`);
      }

      if (decoded.includes(" y ")) {
        return jsonResponse([]);
      }

      if (normalized.includes("san martin")) {
        return jsonResponse([
          nominatimHit({
            lat: "-28.4690",
            lon: "-65.7810",
            name: "San Martín",
            category: "highway",
            type: "residential",
            addresstype: "road",
            // south, north, west, east → calle E-O
            boundingbox: ["-28.4695", "-28.4685", "-65.7850", "-65.7770"],
            address: { road: "San Martín", city: "Catamarca", state: "Catamarca" },
          }),
        ]);
      }

      if (normalized.includes("junin")) {
        return jsonResponse([
          nominatimHit({
            lat: "-28.4710",
            lon: "-65.7795",
            name: "Junín",
            category: "highway",
            type: "residential",
            addresstype: "road",
            // calle N-S
            boundingbox: ["-28.4750", "-28.4670", "-65.7798", "-65.7792"],
            address: { road: "Junín", city: "Catamarca", state: "Catamarca" },
          }),
        ]);
      }

      return jsonResponse([]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await geocodeCityAddress("San Martín y Junín");

    expect(result.label).toBe("San Martín y Junín, Catamarca");
    expect(result.lat).toBeCloseTo(-28.469, 3);
    expect(result.lng).toBeCloseTo(-65.7795, 3);
  });
});

describe("reverseGeocodeCity", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("prioriza Nominatim reverse y no llama a Photon si hay dirección", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("nominatim.openstreetmap.org/reverse");
      return jsonResponse(
        nominatimHit({
          address: {
            road: "Belgrano",
            house_number: "120",
            city: "Catamarca",
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(reverseGeocodeCity(-28.47, -65.78)).resolves.toBe(
      "Belgrano 120, Catamarca",
    );
    expect(
      fetchMock.mock.calls.every(
        (call) => !String(call[0]).includes("photon.komoot.io"),
      ),
    ).toBe(true);
  });

  it("cae a Photon reverse si Nominatim falla", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("nominatim.openstreetmap.org")) {
        throw new TypeError("Failed to fetch");
      }
      expect(url).toContain("photon.komoot.io/reverse");
      return jsonResponse({
        features: [
          photonHit({
            properties: {
              street: "Sarmiento",
              housenumber: "10",
              city: "Catamarca",
            },
          }),
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(reverseGeocodeCity(-28.47, -65.78)).resolves.toBe(
      "Sarmiento 10, Catamarca",
    );
  });
});
