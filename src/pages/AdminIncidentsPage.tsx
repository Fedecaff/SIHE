import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/app/useAuth";
import { Spinner } from "@/components/ui/Spinner";
import { notifyPendingIncidentsChanged } from "@/hooks/usePendingIncidentCount";
import { toUserMessage } from "@/lib/errorMessages";
import {
  formatDateTime,
  incidentStatusLabel,
  incidentTypeLabel,
} from "@/lib/incidentLabels";
import { statusLabel } from "@/lib/resourceLabels";
import {
  getIncidentPhotoUrl,
  listIncidentsForAdmin,
  resolveIncident,
  type AdminIncidentRow,
} from "@/services/admin";
import type { IncidentStatus } from "@/types/sihe";

const PAGE_SIZE = 25;

export function AdminIncidentsPage() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<IncidentStatus | "todas">("pendiente");
  const [trackedFilter, setTrackedFilter] = useState(filter);
  const [items, setItems] = useState<AdminIncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  // Al cambiar el filtro, la lista vuelve a cargarse en este render.
  if (trackedFilter !== filter) {
    setTrackedFilter(filter);
    setLoading(true);
    setError(null);
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = items.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const from = items.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const to = Math.min(currentPage * PAGE_SIZE, items.length);

  async function reload(status: IncidentStatus | "todas") {
    setLoading(true);
    setError(null);
    try {
      const data = await listIncidentsForAdmin(status);
      setItems(data);
      setPage((current) =>
        Math.min(current, Math.max(1, Math.ceil(data.length / PAGE_SIZE))),
      );
    } catch (err: unknown) {
      setError(toUserMessage(err, "Error al cargar"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void listIncidentsForAdmin(filter)
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(toUserMessage(err, "Error al cargar"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter]);

  async function handleResolve(row: AdminIncidentRow, approve: boolean) {
    if (!user) return;
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await resolveIncident({
        incidentId: row.id,
        resourceId: row.resource_id,
        reviewerId: user.id,
        approve,
        suggestedStatus: row.suggested_status,
        description: row.description,
        type: row.type,
      });
      setMessage(
        approve
          ? "Incidencia aprobada. La ficha se actualizó si había estado sugerido."
          : "Incidencia rechazada. La ficha no cambió.",
      );
      await reload(filter);
      notifyPendingIncidentsChanged();
    } catch (err: unknown) {
      setError(toUserMessage(err, "No se pudo resolver"));
    } finally {
      setBusyId(null);
    }
  }

  async function openPhoto(path: string) {
    const url = await getIncidentPhotoUrl(path);
    setPhotoUrl(url);
  }

  return (
    <div className="admin-page">
      <div className="list-header" style={{ paddingLeft: 0, paddingRight: 0 }}>
        <div>
          <h1>Revisión de incidencias</h1>
          <p className="list-subtitle">
            Aprobar aplica el estado sugerido a la ficha. Rechazar cierra sin
            cambiarla.
          </p>
        </div>
        <Link to="/admin" className="btn-toolbar">
          Volver al panel
        </Link>
      </div>

      <div className="filter-panel" style={{ border: "none", paddingLeft: 0 }}>
        <label className="filter-field">
          <span>Estado</span>
          <select
            value={filter}
            onChange={(e) =>
              setFilter(e.target.value as IncidentStatus | "todas")
            }
          >
            <option value="pendiente">Pendientes</option>
            <option value="aprobada">Aprobadas</option>
            <option value="rechazada">Rechazadas</option>
            <option value="todas">Todas</option>
          </select>
        </label>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="form-ok">{message}</p> : null}

      {loading ? <Spinner /> : null}

      <ul className="incident-list">
        {!loading && items.length === 0 ? (
          <li className="muted">No hay incidencias con ese filtro.</li>
        ) : null}
        {pageItems.map((row) => (
          <li key={row.id} className="incident-card">
            <div className="incident-card-head">
              <strong>{row.resource_name ?? "Recurso"}</strong>
              <span className={`status-pill status-${row.status === "pendiente" ? "observaciones" : row.status === "aprobada" ? "operativo" : "no_utilizable"}`}>
                {incidentStatusLabel(row.status)}
              </span>
            </div>
            <p>
              <strong>{incidentTypeLabel(row.type)}</strong>
              {row.suggested_status
                ? ` · Sugiere: ${statusLabel(row.suggested_status)}`
                : ""}
            </p>
            <p>{row.description}</p>
            <small className="muted">
              {formatDateTime(row.created_at)}
              {row.reporter_name ? ` · ${row.reporter_name}` : ""}
            </small>
            <div className="form-actions" style={{ marginTop: 10 }}>
              <Link
                to={`/recursos/${row.resource_id}`}
                className="btn-toolbar"
              >
                Ver ficha
              </Link>
              {row.photo_path ? (
                <button
                  type="button"
                  className="btn-toolbar"
                  onClick={() => void openPhoto(row.photo_path!)}
                >
                  Ver foto
                </button>
              ) : null}
              {row.status === "pendiente" ? (
                <>
                  <button
                    type="button"
                    className="btn-primary btn-inline"
                    disabled={busyId === row.id}
                    onClick={() => void handleResolve(row, true)}
                  >
                    Aplicar a la ficha
                  </button>
                  <button
                    type="button"
                    className="btn-toolbar"
                    disabled={busyId === row.id}
                    onClick={() => void handleResolve(row, false)}
                  >
                    Rechazar
                  </button>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {!loading && items.length > 0 ? (
        <div className="list-pagination">
          <button
            type="button"
            className="btn-toolbar"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Anterior
          </button>
          <span className="list-pagination-info">
            {from}–{to} de {items.length} · Página {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            className="btn-toolbar"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Siguiente
          </button>
        </div>
      ) : null}

      {photoUrl ? (
        <div className="photo-modal" role="dialog" aria-label="Foto">
          <button
            type="button"
            className="btn-toolbar"
            onClick={() => setPhotoUrl(null)}
          >
            Cerrar
          </button>
          <img src={photoUrl} alt="Foto de la incidencia" />
        </div>
      ) : null}
    </div>
  );
}

