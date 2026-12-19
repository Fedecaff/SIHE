import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, signUpMain, setSession, upsert, signUp, createEphemeralAuthClient } =
  vi.hoisted(() => ({
    getSession: vi.fn(),
    signUpMain: vi.fn(),
    setSession: vi.fn(),
    upsert: vi.fn(),
    signUp: vi.fn(),
    createEphemeralAuthClient: vi.fn(),
  }));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getSession, signUp: signUpMain, setSession },
    from: vi.fn(() => ({ upsert })),
  },
  createEphemeralAuthClient,
}));

import { supabase } from "@/lib/supabase";
import { createUserAccount } from "@/services/resources";

const input = {
  email: "  nuevo@ejemplo.com ",
  password: "secreto123",
  name: "  Ana Operadora ",
  institution: "  Defensa Civil ",
  role: "operador" as const,
};

describe("createUserAccount", () => {
  beforeEach(() => {
    getSession.mockReset();
    signUpMain.mockReset();
    setSession.mockReset();
    upsert.mockReset();
    signUp.mockReset();
    createEphemeralAuthClient.mockReset();
    vi.mocked(supabase.from).mockClear();

    createEphemeralAuthClient.mockReturnValue({
      auth: { signUp },
    });
    getSession.mockResolvedValue({
      data: {
        session: {
          access_token: "admin-access",
          refresh_token: "admin-refresh",
        },
      },
    });
    signUp.mockResolvedValue({
      data: { user: { id: "user-nuevo-id" } },
      error: null,
    });
    upsert.mockResolvedValue({ error: null });
  });

  it("crea el usuario con un cliente efímero y no pisa la sesión del cliente principal", async () => {
    await createUserAccount(input);

    expect(createEphemeralAuthClient).toHaveBeenCalledTimes(1);
    expect(signUp).toHaveBeenCalledWith({
      email: "nuevo@ejemplo.com",
      password: "secreto123",
      options: {
        data: {
          name: "Ana Operadora",
          institution: "Defensa Civil",
          app_role: "operador",
        },
      },
    });
    expect(signUpMain).not.toHaveBeenCalled();
    expect(setSession).not.toHaveBeenCalled();
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("hace upsert del perfil con la sesión del cliente principal intacta", async () => {
    await createUserAccount(input);

    expect(supabase.from).toHaveBeenCalledWith("profiles");
    expect(upsert).toHaveBeenCalledWith({
      id: "user-nuevo-id",
      email: "nuevo@ejemplo.com",
      name: "Ana Operadora",
      institution: "Defensa Civil",
      app_role: "operador",
      active: true,
    });
  });

  it("falla si no hay sesión de administrador", async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    await expect(createUserAccount(input)).rejects.toThrow(
      "Sesión de administrador no válida",
    );
    expect(createEphemeralAuthClient).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("traduce el error cuando Supabase bloquea signups", async () => {
    signUp.mockResolvedValue({
      data: { user: null },
      error: { message: "Signups not allowed for this instance" },
    });

    await expect(createUserAccount(input)).rejects.toThrow(
      /Activá "Allow new users"/,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it("propaga el error del upsert de perfil", async () => {
    upsert.mockResolvedValue({
      error: { message: "permission denied for table profiles" },
    });

    await expect(createUserAccount(input)).rejects.toThrow(
      "permission denied for table profiles",
    );
  });
});
