import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminUsersPage } from "@/pages/AdminUsersPage";
import type { ProfileAdmin } from "@/types/sihe";
import { UserRole } from "@/types/sihe";

const { listProfiles } = vi.hoisted(() => ({
  listProfiles: vi.fn(),
}));

vi.mock("@/services/resources", () => ({
  listProfiles,
  createUserAccount: vi.fn(),
  updateProfileAdmin: vi.fn(),
}));

function makeUsers(count: number): ProfileAdmin[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `user-${i + 1}`,
    email: `user${i + 1}@sihe.test`,
    name: `Usuario ${String(i + 1).padStart(2, "0")}`,
    institution: "Cuartel",
    app_role: UserRole.Operador,
    active: true,
    created_at: "2024-01-01T00:00:00.000Z",
  }));
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminUsersPage />
    </MemoryRouter>,
  );
}

describe("AdminUsersPage paginación", () => {
  beforeEach(() => {
    listProfiles.mockReset();
  });

  it("la primera página muestra como máximo 25 usuarios y Siguiente pasa a los siguientes", async () => {
    listProfiles.mockResolvedValue(makeUsers(30));
    renderPage();

    expect(await screen.findByText("Usuario 01")).toBeTruthy();
    expect(screen.getByText("Usuario 25")).toBeTruthy();
    expect(screen.queryByText("Usuario 26")).toBeNull();
    expect(screen.getByText(/1–25 de 30 · Página 1 \/ 2/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));

    expect(screen.getByText("Usuario 26")).toBeTruthy();
    expect(screen.getByText("Usuario 30")).toBeTruthy();
    expect(screen.queryByText("Usuario 01")).toBeNull();
    expect(screen.getByText(/26–30 de 30 · Página 2 \/ 2/)).toBeTruthy();
  });
});
