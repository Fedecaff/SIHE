import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  BASE_LAYER_ESRI_SAT,
  BASE_LAYER_OSM,
  OVERLAY_FIRMS,
  OVERLAY_MODIS,
  OVERLAY_VIIRS,
  OVERLAY_WMS,
} from "@/lib/mapConstants";
import { ControlledMapLayers } from "@/components/map/ControlledMapLayers";

const tileLayers: Array<{ pane?: string; url?: string }> = [];
const wmsLayers: Array<{ pane?: string }> = [];
const createdPanes: Array<{ name: string; zIndex: string }> = [];

const mapApi = {
  getPane: (name: string) => {
    const found = createdPanes.find((pane) => pane.name === name);
    return found ? { style: { zIndex: found.zIndex } } : null;
  },
  createPane: (name: string) => {
    const pane = { name, zIndex: "" };
    createdPanes.push(pane);
    return {
      style: {
        set zIndex(value: string) {
          pane.zIndex = value;
        },
        get zIndex() {
          return pane.zIndex;
        },
      },
    };
  },
};

vi.mock("react-leaflet", () => ({
  TileLayer: (props: { pane?: string; url?: string }) => {
    tileLayers.push({ pane: props.pane, url: props.url });
    return null;
  },
  WMSTileLayer: (props: { pane?: string }) => {
    wmsLayers.push({ pane: props.pane });
    return null;
  },
  LayerGroup: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  CircleMarker: () => null,
  Popup: () => null,
  useMap: () => mapApi,
}));

describe("ControlledMapLayers", () => {
  it("pone MODIS, VIIRS y WMS en el pane satellite por encima del mapa base", () => {
    tileLayers.length = 0;
    wmsLayers.length = 0;
    createdPanes.length = 0;

    render(
      <ControlledMapLayers
        baseLayer={BASE_LAYER_OSM}
        overlays={[OVERLAY_MODIS, OVERLAY_VIIRS, OVERLAY_WMS, OVERLAY_FIRMS]}
        date="2026-10-10"
        opacity={0.8}
        hotspots={[]}
        onTileError={() => undefined}
      />,
    );

    const base = tileLayers.find((layer) => !layer.pane);
    const modis = tileLayers.find((layer) => layer.url?.includes("MODIS"));
    const viirs = tileLayers.find((layer) => layer.url?.includes("VIIRS"));

    expect(base).toBeTruthy();
    expect(base?.pane).toBeUndefined();
    expect(modis?.pane).toBe("satellite");
    expect(viirs?.pane).toBe("satellite");
    expect(wmsLayers[0]?.pane).toBe("satellite");
    expect(createdPanes.some((pane) => pane.name === "satellite" && pane.zIndex === "250")).toBe(
      true,
    );
  });

  it("al cambiar el mapa base los overlays satelitales siguen en pane satellite", () => {
    tileLayers.length = 0;
    wmsLayers.length = 0;
    createdPanes.length = 0;

    const { rerender } = render(
      <ControlledMapLayers
        baseLayer={BASE_LAYER_OSM}
        overlays={[OVERLAY_MODIS]}
        date="2026-10-10"
        opacity={1}
        hotspots={[]}
        onTileError={() => undefined}
      />,
    );

    rerender(
      <ControlledMapLayers
        baseLayer={BASE_LAYER_ESRI_SAT}
        overlays={[OVERLAY_MODIS]}
        date="2026-10-10"
        opacity={1}
        hotspots={[]}
        onTileError={() => undefined}
      />,
    );

    const modisAfter = tileLayers.filter((layer) => layer.url?.includes("MODIS"));
    expect(modisAfter.length).toBeGreaterThan(0);
    expect(modisAfter.every((layer) => layer.pane === "satellite")).toBe(true);
    expect(tileLayers.some((layer) => !layer.pane)).toBe(true);
  });
});
