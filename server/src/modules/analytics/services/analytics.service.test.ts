import { describe, expect, it } from 'vitest';
import { completarSerieDias, calcularDeltaPct } from './analytics.service';
import { dashboardQuerySchema } from '../schemas/analytics.schemas';
import type { VentaDiaRow } from '../repositories/analytics.repository';

describe('completarSerieDias (módulo analítico)', () => {
  const hoy = new Date('2026-11-19T15:30:00');

  it('rellena con ceros los días sin ventas del rango', () => {
    const filas: VentaDiaRow[] = [
      { fecha: '2026-11-19', ingresos: 500, pedidos: 3 },
      { fecha: '2026-11-17', ingresos: 200, pedidos: 1 },
    ];
    const serie = completarSerieDias(7, filas, hoy);

    expect(serie).toHaveLength(7);
    expect(serie[6]).toEqual({ fecha: '2026-11-19', ingresos: 500, pedidos: 3 });
    expect(serie[4]).toEqual({ fecha: '2026-11-17', ingresos: 200, pedidos: 1 });
    // Los días sin ventas quedan en 0.
    expect(serie[0].ingresos).toBe(0);
    expect(serie[0].pedidos).toBe(0);
    // La serie es cronológica (más antiguo → hoy).
    expect(serie[0].fecha).toBe('2026-11-13');
    expect(serie[5].fecha).toBe('2026-11-18');
  });

  it('respeta el rango de 30 días', () => {
    const serie = completarSerieDias(30, [], hoy);
    expect(serie).toHaveLength(30);
    expect(serie[29].fecha).toBe('2026-11-19');
  });

  it('con rango de 1 día devuelve solo hoy', () => {
    const serie = completarSerieDias(1, [], hoy);
    expect(serie).toEqual([{ fecha: '2026-11-19', ingresos: 0, pedidos: 0 }]);
  });
});

describe('calcularDeltaPct (deltas del diseño de dashboard)', () => {
  it('calcula el delta con un decimal redondeado', () => {
    expect(calcularDeltaPct(1128, 1000)).toBe(12.8);
    expect(calcularDeltaPct(1042, 1000)).toBe(4.2);
  });

  it('devuelve negativos para caídas', () => {
    expect(calcularDeltaPct(968, 1000)).toBe(-3.2);
  });

  it('devuelve null sin línea base (periodo anterior en 0)', () => {
    expect(calcularDeltaPct(500, 0)).toBeNull();
    expect(calcularDeltaPct(0, 0)).toBeNull();
  });

  it('con línea base y cero actual, la caída es del -100%', () => {
    expect(calcularDeltaPct(0, 500)).toBe(-100);
  });
});

describe('dashboardQuerySchema', () => {
  it('acepta 7 y 30 con coerción de string', () => {
    expect(dashboardQuerySchema.safeParse({ dias: '7' }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ dias: '30' }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({}).success).toBe(true); // default 7
  });

  it('rechaza rangos distintos de 7 o 30', () => {
    expect(dashboardQuerySchema.safeParse({ dias: '15' }).success).toBe(false);
    expect(dashboardQuerySchema.safeParse({ dias: '0' }).success).toBe(false);
    expect(dashboardQuerySchema.safeParse({ dias: '-3' }).success).toBe(false);
  });
});
