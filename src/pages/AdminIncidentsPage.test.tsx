import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminIncidentsPage } from "@/pages/AdminIncidentsPage";
import type { AdminIncidentRow } from "@/services/admin";

const { listIncidentsForAdmin } = vi.hoisted(() => ({
  listIncidentsForAdmin: vi.fn(),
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

vi.mock("@/services/admin", () => ({
  listIncidentsForAdmin,
  resolveIncident: vi.fn(),
  getIncidentPhotoUrl: vi.fn(),
}));

function makeIncidents(
  count: number,
  status: AdminIncidentRow["status"],
  prefix: string,
): AdminIncidentRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    resource_id: `res-${i + 1}`,
    resource_name: `${prefix} ${String(i + 1).padStart(2, "0")}`,
    type: "dano",
    description: `Descripción ${prefix} ${i + 1}`,
    suggested_status: "observaciones",
    status,
    photo_path: null,
    created_at: `2024-06-${String((i % 28) + 1).padStart(2, "0")}T12:00:00.000Z`,
    reporter_name: "Operador",
    reviewed_at: null,
  }));
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminIncidentsPage />
    </MemoryRouter>,
  );
}

describe("AdminIncidentsPage paginación", () => {
  beforeEach(() => {
    listIncidentsForAdmin.mockReset();
    listIncidentsForAdmin.mockImplementation(
      async (status: AdminIncidentRow["status"] | "todas") => {
        if (status === "aprobada") return makeIncidents(8, "aprobada", "Aprobada");
        if (status === "rechazada") return makeIncidents(3, "rechazada", "Rechazada");
        if (status === "todas") {
          return [
            ...makeIncidents(30, "pendiente", "Pendiente"),
            ...makeIncidents(8, "aprobada", "Aprobada"),
          ];
        }
        return makeIncidents(30, "pendiente", "Pendiente");
      },
    );
  });

  it("cambiar el filtro vuelve a la página 1", async () => {
    renderPage();

    expect(await screen.findByText("Pendiente 01")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(await screen.findByText("Pendiente 26")).toBeTruthy();
    expect(screen.getByText(/26–30 de 30 · Página 2 \/ 2/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Estado"), {
      target: { value: "aprobada" },
    });

    expect(await screen.findByText("Aprobada 01")).toBeTruthy();
    expect(screen.queryByText("Pendiente 26")).toBeNull();
    expect(screen.getByText(/1–8 de 8 · Página 1 \/ 1/)).toBeTruthy();
  });
});
