import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useRoute } from "@/hooks/useRoute";
import { useAuth } from "@/app/useAuth";
import { Spinner } from "@/components/ui/Spinner";
import { toUserMessage } from "@/lib/errorMessages";
import {
  formatDateTime,
  historyActionLabel,
  incidentStatusLabel,
  incidentTypeLabel,
} from "@/lib/incidentLabels";
import { statusLabel, typeLabel } from "@/lib/resourceLabels";
import {
  fetchResourceDetail,
  fetchResourceHistory,
  fetchResourcePendingIncidents,
} from "@/services/resources";
import type {
  ResourceDetail,
  ResourceHistoryItem,
  ResourceIncidentItem,
} from "@/types/sihe";

const PAGE_SIZE = 25;

export function ResourceDetailPage() {
  const { id = "" } = useParams();
  return <ResourceDetail key={id} />;
}

function ResourceDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { startTo } = useRoute();
  const [resource, setResource] = useState<ResourceDetail | null>(null);
  const [history, setHistory] = useState<ResourceHistoryItem[]>([]);
  const [pending, setPending] = useState<ResourceIncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void Promise.all([
      fetchResourceDetail(id),
      fetchResourceHistory(id),
      fetchResourcePendingIncidents(id),
    ])
      .then(([detail, history, pendingIncidents]) => {
        if (cancelled) return;
        setResource(detail);
        setHistory(history);
        setPending(pendingIncidents);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(toUserMessage(err, "Error al cargar"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="page-panel">
        <Spinner label="Cargando ficha…" />
      </div>
    );
  }

  if (error || !resource) {
    return (
      <div className="page-panel">
        <p className="form-error" role="alert">
          {error || "Recurso no encontrado"}
        </p>
        <Link to="/listado" className="btn-toolbar">
          Volver al listado
        </Link>
      </div>
    );
  }

  const mapHref = `/mapa?focus=${resource.id}`;
  const totalHistoryPages = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, totalHistoryPages);
  const pageHistory = history.slice(
    (currentHistoryPage - 1) * PAGE_SIZE,
    currentHistoryPage * PAGE_SIZE,
  );
  const historyFrom =
    history.length === 0 ? 0 : (currentHistoryPage - 1) * PAGE_SIZE + 1;
  const historyTo = Math.min(currentHistoryPage * PAGE_SIZE, history.length);

  return (
    <div className="detail-page">
      <div className="detail-header">
        <div>
          <p className="detail-kicker">{typeLabel(resource.type)}</p>
          <h1>{resource.name}</h1>
          <p className="detail-address">{resource.address}</p>
        </div>
        <span className={`status-pill status-${resource.status}`}>
          {statusLabel(resource.status)}
        </span>
      </div>

      <section className="detail-card">
        <h2>Datos técnicos</h2>
        <dl className="detail-grid">
          <div>
            <dt>Accesibilidad</dt>
            <dd>{resource.accessibility || "—"}</dd>
          </div>
          <div>
            <dt>Capacidad / caudal</dt>
            <dd>{resource.capacity || "—"}</dd>
          </div>
          <div>
            <dt>Observaciones</dt>
            <dd>{resource.observations || "—"}</dd>
          </div>
          <div>
            <dt>Última verificación</dt>
            <dd>{formatDateTime(resource.last_verified_at)}</dd>
          </div>
          <div>
            <dt>Verificado por</dt>
            <dd>{resource.verifier_name || "—"}</dd>
          </div>
        </dl>
      </section>

      <div className="detail-actions">
        <Link to={mapHref} className="btn-toolbar">
          Ver en mapa
        </Link>
        <button
          type="button"
          className="btn-toolbar"
          aria-label={`Cómo llegar a ${resource.name}`}
          onClick={() => {
            void startTo({
              lat: resource.lat,
              lng: resource.lng,
              label: resource.name,
              kind: "recurso",
              tipoRecurso: resource.type,
            });
            navigate(mapHref);
          }}
        >
          Cómo llegar
        </button>
        <Link
          to={`/recursos/${resource.id}/incidencia`}
          className="btn-primary btn-inline"
        >
          Reportar incidencia
        </Link>
        {user?.role === "administrador" ? (
          <Link
            to={`/recursos/${resource.id}/editar`}
            className="btn-toolbar"
          >
            Actualizar ficha
          </Link>
        ) : null}
        {user?.role === "administrador" ? (
          <Link to="/admin" className="btn-toolbar">
            Panel admin
          </Link>
        ) : null}
      </div>

      {pending.length > 0 ? (
        <section className="detail-card">
          <h2>Incidencias pendientes</h2>
          <ul className="detail-list">
            {pending.map((inc) => (
              <li key={inc.id}>
                <strong>{incidentTypeLabel(inc.type)}</strong>
                <span className="status-pill status-observaciones">
                  {incidentStatusLabel(inc.status)}
                </span>
                <p>{inc.description}</p>
                <small>
                  {formatDateTime(inc.created_at)}
                  {inc.reporter_name ? ` · ${inc.reporter_name}` : ""}
                </small>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="detail-card">
        <h2>Historial</h2>
        {history.length === 0 ? (
          <p className="muted">Sin cambios registrados.</p>
        ) : (
          <>
            <ul className="detail-list">
              {pageHistory.map((h) => (
                <li key={h.id}>
                  <strong>{historyActionLabel(h.action)}</strong>
                  <small>
                    {formatDateTime(h.created_at)}
                    {h.user_name ? ` · ${h.user_name}` : ""}
                  </small>
                </li>
              ))}
            </ul>
            <div className="list-pagination">
              <button
                type="button"
                className="btn-toolbar"
                disabled={currentHistoryPage <= 1}
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <span className="list-pagination-info">
                {historyFrom}–{historyTo} de {history.length} · Página{" "}
                {currentHistoryPage} / {totalHistoryPages}
              </span>
              <button
                type="button"
                className="btn-toolbar"
                disabled={currentHistoryPage >= totalHistoryPages}
                onClick={() =>
                  setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))
                }
              >
                Siguiente
              </button>
            </div>
          </>
        )}
      </section>

      <p className="detail-back">
        <Link to="/listado">← Volver al listado</Link>
      </p>
    </div>
  );
}

