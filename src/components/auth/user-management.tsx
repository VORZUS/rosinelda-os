"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { fetchCsrfToken } from "@/lib/auth/csrf";

type UserRole = "ADMIN" | "CASHIER";

interface ManagedUser {
  id: string;
  loginIdentifier: string;
  role: UserRole;
  active: boolean;
  createdAt: number;
}

interface ApiResult {
  data?: {
    users?: ManagedUser[];
    user?: ManagedUser;
  };
  error?: {
    message?: string;
  };
}

async function readJson(response: Response): Promise<ApiResult> {
  const result: unknown = await response.json();
  if (typeof result !== "object" || result === null) {
    throw new Error("Respuesta inválida del servidor.");
  }
  return result as ApiResult;
}

export function UserManagement() {
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const visibleUsers = users.filter((user) => user.active !== showArchived);

  useEffect(() => {
    let active = true;
    async function loadUsers() {
      try {
        const response = await fetch("/api/v1/admin/users", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (response.status === 401) {
          router.replace("/auth/login");
          return;
        }
        const result = await readJson(response);
        if (!response.ok || !result.data?.users) {
          throw new Error(result.error?.message ?? "No se pudo cargar la lista.");
        }
        if (active) setUsers(result.data.users);
      } catch (error) {
        if (active) {
          setPageError(
            error instanceof Error
              ? error.message
              : "No se pudo cargar la lista de usuarios.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadUsers();
    return () => {
      active = false;
    };
  }, [router]);

  async function mutateUser(
    userId: string,
    changes: { role?: UserRole; active?: boolean; password?: string },
  ): Promise<boolean> {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      const csrfToken = await fetchCsrfToken();
      const response = await fetch(`/api/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify(changes),
      });
      const result = await readJson(response);
      if (!response.ok || !result.data?.user) {
        throw new Error(result.error?.message ?? "No se pudo actualizar el usuario.");
      }
      const updatedUser = result.data.user;
      setUsers((current) =>
        current.map((user) => (user.id === userId ? updatedUser : user)),
      );
      setNotice(
        changes.active === false
          ? "Usuario archivado. Se cerraron sus sesiones y se conservó el historial."
          : changes.active === true
            ? "Usuario restaurado. Ya puede iniciar una nueva sesión."
            : "Cambios guardados.",
      );
      return true;
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el usuario.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      const csrfToken = await fetchCsrfToken();
      const response = await fetch("/api/v1/admin/users", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          loginIdentifier: formData.get("loginIdentifier"),
          role: formData.get("role"),
          password: formData.get("password"),
        }),
      });
      const result = await readJson(response);
      if (!response.ok || !result.data?.user) {
        throw new Error(result.error?.message ?? "No se pudo crear el usuario.");
      }
      const createdUser = result.data.user;
      setUsers((current) => [...current, createdUser]);
      form.reset();
      setNotice("Usuario agregado.");
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "No se pudo crear el usuario.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link
            className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            href="/admin"
          >
            Volver al panel
          </Link>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground">
            Gestión de usuarios
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Crea cuentas, asigna roles y controla su acceso. Las
            contraseñas no aparecen en la lista ni en el registro de auditoría.
          </p>
        </div>
      </header>

      {pageError ? (
        <p
          aria-live="assertive"
          className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger"
          role="alert"
        >
          {pageError}
        </p>
      ) : null}
      {notice ? (
        <p
          aria-live="polite"
          className="rounded-control border border-success/30 bg-success/5 p-3 text-sm text-success"
          role="status"
        >
          {notice}
        </p>
      ) : null}

      <section
        aria-labelledby="create-user-title"
        className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-7"
      >
        <h2 className="text-xl font-semibold text-foreground" id="create-user-title">
          Agregar usuario
        </h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createUser}>
          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-foreground"
              htmlFor="new-login"
            >
              Usuario o correo
            </label>
            <input
              autoComplete="off"
              className="min-h-12 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
              id="new-login"
              maxLength={254}
              name="loginIdentifier"
              required
            />
          </div>
          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-foreground"
              htmlFor="new-role"
            >
              Rol
            </label>
            <select
              className="min-h-12 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
              id="new-role"
              name="role"
            >
              <option value="CASHIER">CASHIER · Caja y consulta</option>
              <option value="ADMIN">ADMIN · Administración</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label
              className="mb-1.5 block text-sm font-medium text-foreground"
              htmlFor="new-password"
            >
              Contraseña inicial (12 a 128 caracteres)
            </label>
            <input
              autoComplete="new-password"
              className="min-h-12 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
              id="new-password"
              maxLength={128}
              minLength={12}
              name="password"
              required
              type="password"
            />
          </div>
          <button
            className="inline-flex min-h-12 items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 sm:col-span-2 sm:w-fit"
            disabled={saving}
            type="submit"
          >
            {saving ? "Guardando…" : "Crear cuenta"}
          </button>
        </form>
      </section>

      <section aria-labelledby="users-list-title" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-foreground" id="users-list-title">
              {showArchived ? "Usuarios archivados" : "Usuarios activos"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {showArchived
                ? "Restaura un usuario para devolverle el acceso."
                : "Archivar quita el acceso y conserva el historial de ventas."}
            </p>
          </div>
          <button
            aria-pressed={showArchived}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
            disabled={loading || saving}
            onClick={() => setShowArchived((current) => !current)}
            type="button"
          >
            {showArchived ? "Ver usuarios activos" : "Ver usuarios archivados"}
          </button>
        </div>
        {loading ? (
          <p aria-live="polite" className="text-sm text-muted">
            Cargando usuarios…
          </p>
        ) : visibleUsers.length === 0 ? (
          <p className="rounded-control border border-dashed border-border p-6 text-sm text-muted">
            {showArchived ? "No hay usuarios archivados." : "No hay usuarios activos."}
          </p>
        ) : (
          <ul className="space-y-3">
            {visibleUsers.map((user) => (
              <UserRow
                key={user.id}
                onChange={mutateUser}
                saving={saving}
                user={user}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function UserRow({
  user,
  saving,
  onChange,
}: {
  user: ManagedUser;
  saving: boolean;
  onChange: (
    id: string,
    changes: { role?: UserRole; active?: boolean; password?: string },
  ) => Promise<boolean>;
}) {
  const [role, setRole] = useState(user.role);
  const [password, setPassword] = useState("");

  return (
    <li className="rounded-card border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <p className="break-all font-medium text-foreground">
            {user.loginIdentifier}
          </p>
          <p className="mt-1 text-sm text-muted">
            {user.role} · {user.active ? "Activa" : "Archivada"}
          </p>
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
          disabled={saving}
          onClick={() => {
            if (
              user.active &&
              !window.confirm(
                `¿Archivar a ${user.loginIdentifier}? Perderá el acceso, pero se conservará su historial. Podrás restaurar la cuenta después.`,
              )
            ) return;
            void onChange(user.id, { active: !user.active });
          }}
          type="button"
        >
          {user.active ? "Archivar usuario" : "Restaurar usuario"}
        </button>
      </div>
      <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div>
          <label
            className="mb-1 block text-xs font-medium text-muted"
            htmlFor={`role-${user.id}`}
          >
            Cambiar rol
          </label>
          <select
            className="min-h-11 w-full rounded-control border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-focus"
            id={`role-${user.id}`}
            onChange={(event) => setRole(event.target.value as UserRole)}
            value={role}
          >
            <option value="ADMIN">ADMIN</option>
            <option value="CASHIER">CASHIER</option>
          </select>
        </div>
        <div>
          <label
            className="mb-1 block text-xs font-medium text-muted"
            htmlFor={`password-${user.id}`}
          >
            Restablecer contraseña
          </label>
          <input
            autoComplete="new-password"
            className="min-h-11 w-full rounded-control border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-focus"
            id={`password-${user.id}`}
            maxLength={128}
            minLength={12}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Dejar vacío para conservarla"
            type="password"
            value={password}
          />
        </div>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-control bg-secondary px-3 text-sm font-semibold text-secondary-foreground hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
          disabled={
            saving ||
            (role === user.role && password.length === 0) ||
            (password.length > 0 && password.length < 12)
          }
          onClick={() => {
            const changes: { role?: UserRole; password?: string } = {};
            if (role !== user.role) changes.role = role;
            if (password) changes.password = password;
            void onChange(user.id, changes).then((success) => {
              if (success) setPassword("");
            });
          }}
          type="button"
        >
          Guardar cambios
        </button>
      </div>
    </li>
  );
}
