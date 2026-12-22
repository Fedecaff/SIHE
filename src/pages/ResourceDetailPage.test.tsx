import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResourceDetailPage } from "@/pages/ResourceDetailPage";
import type { ResourceDetail, ResourceHistoryItem } from "@/types/sihe";

const {
  fetchResourceDetail,
  fetchResourceHistory,
  fetchResourcePendingIncidents,
} = vi.hoisted(() => ({
  fetchResourceDetail: vi.fn(),
  fetchResourceHistory: vi.fn(),
  fetchResourcePendingIncidents: vi.fn(),
}));

vi.mock("@/app/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "admin-1",
      email: "admin@sihe.test",
      name: "Admin",
      institution: "Cuartel",
      role: "administrador",
    },
  }),
}));

vi.mock("@/hooks/useRoute", () => ({
  useRoute: () => ({ startTo: vi.fn() }),
}));

vi.mock("@/services/resources", () => ({
  fetchResourceDetail,
  fetchResourceHistory,
  fetchResourcePendingIncidents,
}));

const RESOURCE_ID = "11111111-1111-4111-8111-111111111111";

const resource: ResourceDetail = {
  id: RESOURCE_ID,
  type: "hidrante",
  name: "Hidrante Centro",
  address: "San Martín 100",
  status: "operativo",
  accessibility: null,
  capacity: null,
  observations: null,
  last_verified_at: null,
  last_verified_by_id: null,
  lat: -28.47,
  lng: -65.78,
  verifier_name: null,
};

function makeHistory(count: number): ResourceHistoryItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `hist-${i + 1}`,
    action: "actualizacion_ficha",
    payload: {},
    created_at: `2024-06-${String((i % 28) + 1).padStart(2, "0")}T12:00:00.000Z`,
    user_name: `Cambio ${String(i + 1).padStart(2, "0")}`,
  }));
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/recursos/${RESOURCE_ID}`]}>
      <Routes>
        <Route path="/recursos/:id" element={<ResourceDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ResourceDetailPage historial", () => {
  beforeEach(() => {
    fetchResourceDetail.mockReset();
    fetchResourceHistory.mockReset();
    fetchResourcePendingIncidents.mockReset();
    fetchResourceDetail.mockResolvedValue(resource);
    fetchResourcePendingIncidents.mockResolvedValue([]);
  });

  it("la primera página muestra como máximo 25 cambios y Siguiente muestra los siguientes", async () => {
    fetchResourceHistory.mockResolvedValue(makeHistory(30));
    renderPage();

    expect(await screen.findByText("Hidrante Centro")).toBeTruthy();
    expect(screen.getByText(/Cambio 01/)).toBeTruthy();
    expect(screen.getByText(/Cambio 25/)).toBeTruthy();
    expect(screen.queryByText(/Cambio 26/)).toBeNull();
    expect(screen.getByText(/1–25 de 30 · Página 1 \/ 2/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(screen.getByText(/Cambio 26/)).toBeTruthy();
    expect(screen.getByText(/Cambio 30/)).toBeTruthy();
    expect(screen.queryByText(/Cambio 01/)).toBeNull();
    expect(screen.getByText(/26–30 de 30 · Página 2 \/ 2/)).toBeTruthy();
  });
});
