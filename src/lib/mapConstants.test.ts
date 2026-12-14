import { describe, expect, it } from "vitest";
import { GIBS_MODIS_721, GIBS_WMS_LAYERS } from "@/lib/mapConstants";

describe("capas GIBS activas", () => {
  it("la imagen MODIS 7-2-1 usa Aqua", () => {
    expect(GIBS_MODIS_721).toBe("MODIS_Aqua_CorrectedReflectance_Bands721");
    expect(GIBS_MODIS_721).not.toContain("Terra");
  });

  it("las anomalías térmicas no piden la capa retirada de S-NPP", () => {
    expect(GIBS_WMS_LAYERS).toBe(
      "VIIRS_NOAA21_Thermal_Anomalies_375m_All,VIIRS_NOAA20_Thermal_Anomalies_375m_All,MODIS_Combined_Thermal_Anomalies_All",
    );
    expect(GIBS_WMS_LAYERS).not.toContain("SNPP");
    expect(GIBS_WMS_LAYERS).not.toContain("Terra");
  });
});
