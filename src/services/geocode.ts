import { CATAMARCA_CENTER } from "@/lib/mapConstants";

export type GeocodeResult = {
  lat: number;
  lng: number;
  label: string;
};

/** Photon / Nominatim extent: [minLon, maxLat, maxLon, minLat] */
type Extent = [number, number, number, number];

type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    state?: string;
    type?: string;
    osm_key?: string;
    extent?: Extent;
  };
};

type PhotonResponse = { features?: PhotonFeature[] };

type NominatimAddress = {
  road?: string;
  pedestrian?: string;
  footway?: string;
  path?: string;
  house_number?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  suburb?: string;
  state?: string;
  county?: string;
};

type NominatimResult = {
  lat: string;
  lon: string;
  display_name?: string;
  name?: string;
  category?: string;
  type?: string;
  addresstype?: string;
  class?: string;
  boundingbox?: [string, string, string, string];
  address?: NominatimAddress;
};

type StreetSample = {
  lat: number;
  lng: number;
  orientation: "ew" | "ns";
  name: string;
};

type ProviderOutcome = {
  ok: boolean;
  result: GeocodeResult | null;
};

const CITY_SUFFIX = "Catamarca Argentina";
const NOMINATIM_TIMEOUT_MS = 8000;
const PHOTON_TIMEOUT_MS = 6000;
const VIEWBOX_DELTA = 0.15;

const CONNECTION_ERROR =
  "Sin conexión al servicio de direcciones. Revisá internet o bloqueadores.";
const NOT_FOUND_ERROR =
  'No se encontró. Probá "San Martín y Junín" o "Rivadavia 500".';

function catamarcaViewbox(): string {
  const minLon = CATAMARCA_CENTER.lng - VIEWBOX_DELTA;
  const maxLon = CATAMARCA_CENTER.lng + VIEWBOX_DELTA;
  const minLat = CATAMARCA_CENTER.lat - VIEWBOX_DELTA;
  const maxLat = CATAMARCA_CENTER.lat + VIEWBOX_DELTA;
  return `${minLon},${maxLat},${maxLon},${minLat}`;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseIntersection(raw: string): { a: string; b: string } | null {
  const q = raw.trim();
  const match = q.match(/^(?:esquina\s+)?(.+?)\s+(?:y|&|\/|e)\s+(.+)$/i);
  if (!match) return null;
  const a = match[1].trim();
  const b = match[2].trim();
  if (!a || !b || a.length < 2 || b.length < 2) return null;
  return { a, b };
}

function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function nameMatches(featureName: string | undefined, query: string): boolean {
  if (!featureName) return false;
  const f = normalizeName(featureName);
  const q = normalizeName(query);
  return f.includes(q) || q.includes(f);
}

function shortenDisplayName(displayName: string): string {
  return displayName
    .split(",")
    .slice(0, 4)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}

function labelFromNominatim(item: NominatimResult): string {
  const address = item.address;
  if (address) {
    const road =
      address.road ||
      address.pedestrian ||
      address.footway ||
      address.path ||
      item.name;
    const streetLine = [road, address.house_number].filter(Boolean).join(" ");
    const locality =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.suburb;
    const province = address.state || address.county;
    const parts = [streetLine, locality, province].filter(Boolean);
    if (parts.length) return parts.join(", ");
  }
  if (item.display_name) return shortenDisplayName(item.display_name);
  if (item.name) return item.name;
  return "Ubicación encontrada";
}

function labelFromFeature(f: PhotonFeature): string {
  const p = f.properties;
  const parts = [
    [p.name, p.housenumber].filter(Boolean).join(" "),
    p.street,
    p.city,
    p.state,
  ].filter(Boolean);
  return parts.join(", ") || "Ubicación encontrada";
}

function nominatimBoundingBoxToExtent(
  bbox: [string, string, string, string],
): Extent | null {
  const south = Number(bbox[0]);
  const north = Number(bbox[1]);
  const west = Number(bbox[2]);
  const east = Number(bbox[3]);
  if (
    ![south, north, west, east].every((value) => Number.isFinite(value))
  ) {
    return null;
  }
  return [west, north, east, south];
}

function isNominatimStreet(item: NominatimResult): boolean {
  return (
    item.category === "highway" ||
    item.class === "highway" ||
    item.addresstype === "road" ||
    item.type === "street" ||
    item.type === "residential" ||
    item.type === "primary" ||
    item.type === "secondary" ||
    item.type === "tertiary" ||
    item.type === "unclassified"
  );
}

async function nominatimSearch(
  query: string,
  limit: number,
  bounded: boolean,
  status: { ok: boolean },
): Promise<NominatimResult[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "ar");
  url.searchParams.set("accept-language", "es");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("viewbox", catamarcaViewbox());
  if (bounded) url.searchParams.set("bounded", "1");

  const res = await fetchWithTimeout(url.toString(), NOMINATIM_TIMEOUT_MS);
  if (!res.ok) {
    throw new Error(`Nominatim HTTP ${res.status}`);
  }
  status.ok = true;
  const data = (await res.json()) as NominatimResult[];
  return Array.isArray(data) ? data : [];
}

async function nominatimSearchWithFallback(
  query: string,
  limit = 5,
  status: { ok: boolean },
): Promise<NominatimResult[]> {
  const bounded = await nominatimSearch(query, limit, true, status);
  if (bounded.length) return bounded;
  return nominatimSearch(query, limit, false, status);
}

function resultFromNominatim(item: NominatimResult): GeocodeResult | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    label: labelFromNominatim(item),
  };
}

function nominatimStreetSamples(
  items: NominatimResult[],
  streetName: string,
): StreetSample[] {
  const out: StreetSample[] = [];
  for (const item of items) {
    const name = item.name || item.address?.road || item.display_name;
    if (!isNominatimStreet(item) || !nameMatches(name, streetName)) continue;

    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    let orientation: "ew" | "ns" = "ew";
    let sampleLat = lat;
    let sampleLng = lng;

    if (item.boundingbox) {
      const extent = nominatimBoundingBoxToExtent(item.boundingbox);
      if (extent) {
        const dLon = Math.abs(extent[2] - extent[0]);
        const dLat = Math.abs(extent[1] - extent[3]);
        orientation = dLon >= dLat ? "ew" : "ns";
        sampleLng = (extent[0] + extent[2]) / 2;
        sampleLat = (extent[1] + extent[3]) / 2;
      }
    }

    out.push({
      lat: sampleLat,
      lng: sampleLng,
      orientation,
      name: item.name ?? streetName,
    });
  }
  return out;
}

async function geocodeAddressNominatim(
  query: string,
  status: { ok: boolean },
): Promise<GeocodeResult | null> {
  const variants = [
    `${query}, ${CITY_SUFFIX}`,
    `${query}, San Fernando del Valle de Catamarca, Catamarca, Argentina`,
  ];

  for (const search of variants) {
    const items = await nominatimSearchWithFallback(search, 5, status);
    if (!items.length) continue;

    const preferred =
      items.find((item) => Boolean(item.address?.house_number)) ??
      items.find((item) => item.addresstype === "building") ??
      items.find((item) => item.category !== "highway") ??
      items[0];

    const hit = resultFromNominatim(preferred);
    if (hit) return hit;
  }
  return null;
}

async function geocodeIntersectionNominatim(
  streetA: string,
  streetB: string,
  status: { ok: boolean },
): Promise<GeocodeResult | null> {
  const direct = await nominatimSearchWithFallback(
    `${streetA} y ${streetB}, San Fernando del Valle de Catamarca, Catamarca, Argentina`,
    5,
    status,
  );
  if (direct.length) {
    const hit = resultFromNominatim(direct[0]);
    if (hit) {
      return {
        ...hit,
        label: `${streetA} y ${streetB}, Catamarca`,
      };
    }
  }

  const [featsA, featsB] = await Promise.all([
    nominatimSearchWithFallback(`${streetA}, ${CITY_SUFFIX}`, 10, status),
    nominatimSearchWithFallback(`${streetB}, ${CITY_SUFFIX}`, 10, status),
  ]);

  const samplesA = nominatimStreetSamples(featsA, streetA);
  const samplesB = nominatimStreetSamples(featsB, streetB);
  return gridCrossing(samplesA, samplesB, streetA, streetB);
}

async function tryNominatim(query: string): Promise<ProviderOutcome> {
  const status = { ok: false };
  try {
    const cross = parseIntersection(query);
    const result = cross
      ? await geocodeIntersectionNominatim(cross.a, cross.b, status)
      : await geocodeAddressNominatim(query, status);
    return { ok: status.ok, result };
  } catch {
    return { ok: status.ok, result: null };
  }
}

async function photonRaw(
  search: string,
  limit = 10,
  status?: { ok: boolean },
): Promise<PhotonFeature[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", search);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("lat", String(CATAMARCA_CENTER.lat));
  url.searchParams.set("lon", String(CATAMARCA_CENTER.lng));
  url.searchParams.set(
    "bbox",
    `${CATAMARCA_CENTER.lng - VIEWBOX_DELTA},${CATAMARCA_CENTER.lat - VIEWBOX_DELTA},${CATAMARCA_CENTER.lng + VIEWBOX_DELTA},${CATAMARCA_CENTER.lat + VIEWBOX_DELTA}`,
  );

  const res = await fetchWithTimeout(url.toString(), PHOTON_TIMEOUT_MS);
  if (!res.ok) {
    throw new Error(`Photon HTTP ${res.status}`);
  }
  if (status) status.ok = true;
  const data = (await res.json()) as PhotonResponse;
  return data.features ?? [];
}

function streetSamples(
  features: PhotonFeature[],
  streetName: string,
): StreetSample[] {
  const out: StreetSample[] = [];
  for (const f of features) {
    const isStreet =
      f.properties.osm_key === "highway" || f.properties.type === "street";
    if (!isStreet || !nameMatches(f.properties.name, streetName)) continue;

    const [lng, lat] = f.geometry.coordinates;
    const extent = f.properties.extent;
    let orientation: "ew" | "ns" = "ew";
    let sampleLat = lat;
    let sampleLng = lng;

    if (extent) {
      const dLon = Math.abs(extent[2] - extent[0]);
      const dLat = Math.abs(extent[1] - extent[3]);
      orientation = dLon >= dLat ? "ew" : "ns";
      sampleLng = (extent[0] + extent[2]) / 2;
      sampleLat = (extent[1] + extent[3]) / 2;
    }

    out.push({
      lat: sampleLat,
      lng: sampleLng,
      orientation,
      name: f.properties.name ?? streetName,
    });
  }
  return out;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * En damero (Catamarca): calle E-O aporta latitud, N-S aporta longitud.
 * Corrige el desfase típico de usar el centro de una sola calle.
 */
function gridCrossing(
  samplesA: StreetSample[],
  samplesB: StreetSample[],
  labelA: string,
  labelB: string,
): GeocodeResult | null {
  const all = [...samplesA, ...samplesB];
  if (!all.length) return null;

  const ew = all.filter((s) => s.orientation === "ew");
  const ns = all.filter((s) => s.orientation === "ns");

  if (ew.length && ns.length) {
    return {
      lat: median(ew.map((s) => s.lat)),
      lng: median(ns.map((s) => s.lng)),
      label: `${labelA} y ${labelB}, Catamarca`,
    };
  }

  if (samplesA.length && samplesB.length) {
    return {
      lat:
        (median(samplesA.map((s) => s.lat)) +
          median(samplesB.map((s) => s.lat))) /
        2,
      lng:
        (median(samplesA.map((s) => s.lng)) +
          median(samplesB.map((s) => s.lng))) /
        2,
      label: `${labelA} y ${labelB}, Catamarca`,
    };
  }

  return null;
}

async function geocodeIntersectionPhoton(
  streetA: string,
  streetB: string,
  status: { ok: boolean },
): Promise<GeocodeResult | null> {
  const [featsA, featsB] = await Promise.all([
    photonRaw(`${streetA} ${CITY_SUFFIX}`, 10, status),
    photonRaw(`${streetB} ${CITY_SUFFIX}`, 10, status),
  ]);

  const samplesA = streetSamples(featsA, streetA);
  const samplesB = streetSamples(featsB, streetB);
  return gridCrossing(samplesA, samplesB, streetA, streetB);
}

async function geocodeAddressPhoton(
  query: string,
  status: { ok: boolean },
): Promise<GeocodeResult | null> {
  const variants = [
    `${query} ${CITY_SUFFIX}`,
    `${query} San Fernando del Valle de Catamarca`,
  ];

  for (const search of variants) {
    const features = await photonRaw(search, 5, status);
    if (!features.length) continue;

    const preferred =
      features.find(
        (f) =>
          Boolean(f.properties.housenumber) ||
          f.properties.type === "house" ||
          f.properties.osm_key === "place",
      ) ??
      features.find((f) => f.properties.osm_key !== "highway") ??
      features[0];

    const [lng, lat] = preferred.geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    return {
      lat,
      lng,
      label: labelFromFeature(preferred),
    };
  }
  return null;
}

async function tryPhoton(query: string): Promise<ProviderOutcome> {
  const status = { ok: false };
  try {
    const cross = parseIntersection(query);
    if (cross) {
      const hit = await geocodeIntersectionPhoton(cross.a, cross.b, status);
      if (hit) return { ok: status.ok, result: hit };
      const fallback = await geocodeAddressPhoton(
        `${cross.a} y ${cross.b}`,
        status,
      );
      return { ok: status.ok, result: fallback };
    }
    const hit = await geocodeAddressPhoton(query, status);
    return { ok: status.ok, result: hit };
  } catch {
    return { ok: status.ok, result: null };
  }
}

/** Dirección (Nominatim → Photon) o intersección en damero (lat E-O + lng N-S). */
export async function geocodeCityAddress(
  query: string,
): Promise<GeocodeResult> {
  const q = query.trim();
  if (!q) {
    throw new Error("Escribí una dirección o intersección");
  }

  const nominatim = await tryNominatim(q);
  if (nominatim.result) return nominatim.result;

  const photon = await tryPhoton(q);
  if (photon.result) return photon.result;

  if (nominatim.ok || photon.ok) {
    throw new Error(NOT_FOUND_ERROR);
  }
  throw new Error(CONNECTION_ERROR);
}

export function formatMapCoords(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function addressFromFeature(f: PhotonFeature): string | null {
  const p = f.properties;
  const streetLine = [p.street || p.name, p.housenumber]
    .filter(Boolean)
    .join(" ")
    .trim();
  const city = p.city || "Catamarca";
  if (streetLine) return `${streetLine}, ${city}`;
  if (p.name) return `${p.name}, ${city}`;
  return null;
}

function addressFromNominatim(item: NominatimResult): string | null {
  const address = item.address;
  if (!address) {
    if (item.display_name) return shortenDisplayName(item.display_name);
    return null;
  }
  const road =
    address.road ||
    address.pedestrian ||
    address.footway ||
    address.path ||
    item.name;
  const streetLine = [road, address.house_number].filter(Boolean).join(" ").trim();
  const city =
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    "Catamarca";
  if (streetLine) return `${streetLine}, ${city}`;
  if (item.name) return `${item.name}, ${city}`;
  if (item.display_name) return shortenDisplayName(item.display_name);
  return null;
}

/** Dirección de un clic en el mapa. Si no hay calle, devuelve coordenadas. */
export async function reverseGeocodeCity(
  lat: number,
  lng: number,
): Promise<string> {
  const coords = formatMapCoords(lat, lng);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("accept-language", "es");
    const res = await fetchWithTimeout(url.toString(), NOMINATIM_TIMEOUT_MS);
    if (res.ok) {
      const data = (await res.json()) as NominatimResult & {
        error?: string;
      };
      if (!data.error) {
        const label = addressFromNominatim(data);
        if (label) return label;
      }
    }
  } catch {
    // cae a Photon
  }

  try {
    const url = new URL("https://photon.komoot.io/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lng));
    url.searchParams.set("limit", "1");
    const res = await fetchWithTimeout(url.toString(), PHOTON_TIMEOUT_MS);
    if (!res.ok) return coords;
    const data = (await res.json()) as PhotonResponse;
    const feature = data.features?.[0];
    if (!feature) return coords;
    return addressFromFeature(feature) ?? coords;
  } catch {
    return coords;
  }
}
