import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { MapPage } from "@/pages/MapPage";

const { closeRoute, mockRoute } = vi.hoisted(() => {
  const closeRoute = vi.fn();
  const mockRoute = {
    destination: {
      lat: -28.47,
      lng: -65.78,
      label: "Cuartel",
      kind: "direccion" as const,
    } as {
      lat: number;
      lng: number;
      label: string;
      kind: "direccion" | "punto" | "recurso";
    } | null,
    origin: { lat: -28.5, lng: -65.8 } as { lat: number; lng: number } | null,
    route: {
      geometry: [] as unknown[],
      distanceM: 1200,
      durationS: 240,
      steps: [] as unknown[],
    } as {
      geometry: unknown[];
      distanceM: number;
      durationS: number;
      steps: unknown[];
    } | null,
    loading: false,
    error: null as string | null,
    needsOrigin: false,
    pickingOriginOnMap: false,
    pickingDestinationOnMap: false,
    markedPoint: null as { lat: number; lng: number } | null,
    followLive: false,
    startTo: vi.fn(),
    setOriginFromAddress: vi.fn(),
    beginPickOriginOnMap: vi.fn(),
    setOriginFromMap: vi.fn(),
    beginPickDestinationOnMap: vi.fn(),
    setDestinationFromMap: vi.fn(),
    startRouteToMarkedPoint: vi.fn(),
    clearMarkedPoint: vi.fn(),
    cancelPickDestination: vi.fn(),
    closeRoute,
    setFollowLive: vi.fn(),
  };
  return { closeRoute, mockRoute };
});

vi.mock("leaflet", () => ({
  default: {
    divIcon: () => ({}),
    latLngBounds: () => ({}),
  },
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children?: unknown }) => children,
  TileLayer: () => null,
  WMSTileLayer: () => null,
  Marker: () => null,
  Circle: () => null,
  CircleMarker: () => null,
  Popup: ({ children }: { children?: unknown }) => children,
  LayerGroup: ({ children }: { children?: unknown }) => children,
  Polyline: () => null,
  useMap: () => ({
    setView: vi.fn(),
    panInside: vi.fn(),
    fitBounds: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    getPane: () => ({}),
    createPane: () => ({ style: {} }),
  }),
  useMapEvents: () => null,
}));

vi.mock("react-leaflet-cluster", () => ({
  default: ({ children }: { children?: unknown }) => children,
}));

vi.mock("@/app/useAuth", () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock("@/services/resources", () => ({
  fetchResourcesMap: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/services/fires", () => ({
  fetchFireEventsMap: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/services/geocode", () => ({
  geocodeCityAddress: vi.fn(),
}));

vi.mock("@/hooks/useSatelliteLayers", () => ({
  useSatelliteLayers: () => ({
    baseLayer: "Mapa (OSM)",
    overlays: [] as string[],
    date: "2026-10-10",
    windowMode: "24h",
    source: "VIIRS_SNPP_NRT",
    confidence: "todas",
    minFrp: "",
    opacity: 1,
    hotspots: [],
    firmsError: null,
    firmsLabel: null,
    tileWarning: null,
    setDate: vi.fn(),
    setWindowMode: vi.fn(),
    setSource: vi.fn(),
    setConfidence: vi.fn(),
    setMinFrp: vi.fn(),
    setOpacity: vi.fn(),
    changeBase: vi.fn(),
    changeOverlay: vi.fn(),
    reportTileError: vi.fn(),
  }),
}));

vi.mock("@/hooks/useRoute", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useRoute")>();
  return {
    ...actual,
    useRoute: () => mockRoute,
  };
});

function setDesktopMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: query.includes("1024") || query.includes("1280"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

function resetRouteMock() {
  mockRoute.destination = {
    lat: -28.47,
    lng: -65.78,
    label: "Cuartel",
    kind: "direccion",
  };
  mockRoute.origin = { lat: -28.5, lng: -65.8 };
  mockRoute.route = {
    geometry: [],
    distanceM: 1200,
    durationS: 240,
    steps: [],
  };
  mockRoute.loading = false;
  mockRoute.error = null;
  mockRoute.needsOrigin = false;
  mockRoute.pickingOriginOnMap = false;
  mockRoute.pickingDestinationOnMap = false;
  mockRoute.markedPoint = null;
  mockRoute.followLive = false;
}

describe("MapPage", () => {
  beforeEach(() => {
    closeRoute.mockReset();
    resetRouteMock();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  });

  it("con una ruta activa, abrir Filtros muestra Volver a la ruta y no cierra la ruta", () => {
    render(
      <MemoryRouter>
        <MapPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("button", { name: "← Volver a la ruta" })).toBeTruthy();
    expect(closeRoute).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Mostrar panel" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ocultar panel" })).toBeNull();
  });

  it("en escritorio el botón del panel no queda dentro del buscador", () => {
    setDesktopMatchMedia();
    render(
      <MemoryRouter>
        <MapPage />
      </MemoryRouter>,
    );

    const hide = screen.getByRole("button", { name: "Ocultar panel" });
    const dock = screen.getByRole("complementary", { name: "Herramientas del mapa" });
    expect(dock.contains(hide)).toBe(true);
    expect(screen.getByRole("search").contains(hide)).toBe(false);
    expect(screen.getByPlaceholderText("Dirección o intersección")).toBeTruthy();

    fireEvent.click(hide);
    const show = screen.getByRole("button", { name: "Mostrar panel" });
    expect(show.parentElement?.classList.contains("map-search-row")).toBe(true);
    expect(show.parentElement?.contains(screen.getByRole("search"))).toBe(true);
    expect(screen.getByRole("search").contains(show)).toBe(false);
    expect(screen.queryByRole("complementary", { name: "Herramientas del mapa" })).toBeNull();
  });

  it("en /mapa hay exactamente un main", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/mapa"]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="mapa" element={<MapPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const mains = container.querySelectorAll("main");
    expect(mains).toHaveLength(1);
    expect(mains[0]?.classList.contains("app-main")).toBe(true);
    expect(mains[0]?.querySelector(".map-page")).toBeTruthy();
  });

  it("en escritorio, al marcar punto muestra la indicación para marcar destino", () => {
    setDesktopMatchMedia();
    mockRoute.destination = null;
    mockRoute.origin = null;
    mockRoute.route = null;
    mockRoute.pickingDestinationOnMap = true;
    mockRoute.markedPoint = null;

    render(
      <MemoryRouter>
        <MapPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("complementary", { name: "Marcar punto en el mapa" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Marcar punto en el mapa", level: 2 })).toBeTruthy();
    expect(screen.getByText("Tocá el mapa para marcar el destino")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
  });

  it("en escritorio, con punto marcado muestra Cómo llegar y Quitar punto", () => {
    setDesktopMatchMedia();
    mockRoute.destination = null;
    mockRoute.origin = null;
    mockRoute.route = null;
    mockRoute.pickingDestinationOnMap = false;
    mockRoute.markedPoint = { lat: -28.47, lng: -65.78 };

    render(
      <MemoryRouter>
        <MapPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("complementary", { name: "Punto marcado" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Punto marcado", level: 2 })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Punto marcado" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cómo llegar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Quitar punto" })).toBeTruthy();
  });
});
