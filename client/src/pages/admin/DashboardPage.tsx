import React, { useState } from 'react';
import { Layers, Package, Warehouse, Users, type LucideIcon } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import { useApiData } from '../../lib/useApiData';
import { useAuth } from '../../context/AuthContext';
import { SeccionAnalitica, ActividadReciente, type RangoDias } from '../../components/admin/analytics/SeccionAnalitica';
import type { DashboardAnalytics } from '../../types/analytics.types';

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function StatCardSkeleton(): React.ReactElement {
  return (
    <div
      className="bg-canvas border border-hairline rounded-sm p-lg"
      aria-busy="true"
      aria-label="Cargando estadística"
    >
      <div className="flex items-start justify-between mb-md">
        <div className="w-8 h-8 rounded-xs bg-hairline-cool animate-pulse" />
        <div className="w-16 h-3 rounded-full bg-hairline-cool animate-pulse" />
      </div>
      <div className="w-20 h-6 rounded-sm bg-hairline-cool animate-pulse mb-xs" />
      <div className="w-28 h-2 rounded-full bg-hairline-cool animate-pulse" />
    </div>
  );
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface StatCard {
  label: string;
  value: string;
  sublabel: string;
  icon: LucideIcon;
}

interface SystemStatus {
  categoriasActivas: number;
  productosActivos: number;
  productosStockBajo: number;
  colaboradoresActivos: number;
}

// ─── Componente ───────────────────────────────────────────────────────────────

export function DashboardPage(): React.ReactElement {
  const { usuario } = useAuth();
  const [rango, setRango] = useState<RangoDias>(7);
  const [isLoading, setIsLoading] = React.useState(true);
  const [status, setStatus] = useState<SystemStatus | null>(null);

  // Métricas comerciales: el cambio de rango re-consulta automáticamente.
  const analitica = useApiData<DashboardAnalytics>(
    `/api/v1/analytics/dashboard?dias=${rango}`
  );

  React.useEffect(() => {
    let active = true;
    apiClient
      .get<SystemStatus>('/api/v1/status')
      .then(json => {
        if (active && json.success) setStatus(json.data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards: StatCard[] = [
    {
      label: 'Productos activos',
      value: status ? String(status.productosActivos) : '—',
      sublabel: 'en catálogo',
      icon: Package,
    },
    {
      label: 'Categorías activas',
      value: status ? String(status.categoriasActivas) : '—',
      sublabel: 'en el árbol',
      icon: Layers,
    },
    {
      label: 'Stock bajo',
      value: status ? String(status.productosStockBajo) : '—',
      sublabel: 'productos con alerta',
      icon: Warehouse,
    },
    {
      label: 'Colaboradores',
      value: status ? String(status.colaboradoresActivos) : '—',
      sublabel: 'usuarios internos',
      icon: Users,
    },
  ];

  return (
    <div>

      {/* Bienvenida */}
      <div className="mb-xxl">
        <div className="flex items-start justify-between gap-md">
          <div>
            <h1 className="text-heading-lg font-medium text-ink">
              Bienvenido, <span className="font-mono">{usuario?.email ?? '—'}</span>
            </h1>
            <p className="mt-xs text-sm text-ink-mute">Panel de control de VeroData Retail.</p>
          </div>
          <span className="shrink-0 font-mono text-xs bg-hairline-cool text-ink-mute px-xs py-xxs rounded-xs">
            {usuario?.rol}
          </span>
        </div>
        <div className="mt-md h-px bg-hairline" />
      </div>

      {/* Sección analítica: el pulso del negocio (diseño) */}
      <SeccionAnalitica estado={analitica.estado} rango={rango} onRango={setRango} onReintentar={analitica.recargar} />

      {/* Indicadores del negocio: resumen del sistema (diseño: debajo de Ingresos/Estados) */}
      <section aria-label="Indicadores del negocio">
        <h2 className="mb-lg text-[18px] font-medium text-ink">
          Tu operación, de un vistazo
        </h2>

        <div className="grid grid-cols-2 gap-md sm:grid-cols-4">
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)
            : statCards.map(card => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="bg-canvas border border-hairline rounded-sm p-lg hover:border-hairline-strong transition-colors duration-150"
                  >
                    <div className="flex items-start justify-between mb-md">
                      <div className="w-8 h-8 rounded-xs bg-canvas-soft border border-hairline flex items-center justify-center">
                        <Icon size={15} className="text-ink-mute" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-mono text-ink-mute">{card.sublabel}</span>
                    </div>
                    <p className="text-display-md font-medium text-ink leading-none mb-xs tabular-nums">
                      {card.value}
                    </p>
                    <p className="text-xs text-ink-mute">{card.label}</p>
                  </div>
                );
              })}
        </div>
      </section>

      {/* Actividad reciente (diseño: Top productos + Stock crítico, al final) */}
      <ActividadReciente estado={analitica.estado} />
    </div>
  );
}

export default DashboardPage;
