import { describe, expect, it } from 'vitest';
import {
  agruparCatalogo,
  calcularDescuentoPct,
  claveGrupo,
  filtrarFichas,
  ordenarFichas,
  paginar,
} from './storefront.service';
import { CatalogoFila } from '../repositories/storefront.repository';
import type { ProductoPublico } from './storefront.service';

function fila(parcial: Partial<CatalogoFila>): CatalogoFila {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    categoria_id: 1,
    categoria_nombre: 'Zapatillas',
    categoria_slug: 'zapatillas',
    sku: 'ZAP-001',
    nombre: 'Zapatilla Urbana',
    descripcion: null,
    precio_regular: 249.9,
    precio_oferta: null,
    imagen_url: null,
    modelo_id: null,
    modelo_nombre: null,
    atributos: {},
    stock_actual: 0,
    creado_en: new Date('2026-01-01T00:00:00Z'),
    ...parcial,
  };
}

describe('calcularDescuentoPct (HU013 CA02)', () => {
  it('calcula el ahorro redondeado', () => {
    expect(calcularDescuentoPct(249.9, 149.9)).toBe(40);
  });

  it('devuelve 0 sin oferta, con oferta inválida o precio base 0', () => {
    expect(calcularDescuentoPct(100, null)).toBe(0);
    expect(calcularDescuentoPct(100, 100)).toBe(0);
    expect(calcularDescuentoPct(100, 120)).toBe(0);
    expect(calcularDescuentoPct(0, 0)).toBe(0);
  });
});

describe('claveGrupo (§7/HU035: variantes por modelo_id ignorando SIZE)', () => {
  const MODELO = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  it('ignora la talla para agrupar', () => {
    const a = claveGrupo(fila({ modelo_id: MODELO, atributos: { COLOR: 'Negro', SIZE: '40' } }));
    const b = claveGrupo(fila({ modelo_id: MODELO, atributos: { COLOR: 'Negro', SIZE: '42' } }));
    expect(a).toBe(b);
  });

  it('separa por color', () => {
    const a = claveGrupo(fila({ modelo_id: MODELO, atributos: { COLOR: 'Negro', SIZE: '40' } }));
    const b = claveGrupo(fila({ modelo_id: MODELO, atributos: { COLOR: 'Blanco', SIZE: '40' } }));
    expect(a).not.toBe(b);
  });

  it('un producto sin padre es su propia ficha', () => {
    const a = claveGrupo(fila({ id: 'a', modelo_id: null }));
    const b = claveGrupo(fila({ id: 'b', modelo_id: null }));
    expect(a).not.toBe(b);
  });
});

describe('agruparCatalogo (HU013)', () => {
  const MODELO = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  it('colapsa tallas en una ficha sumando stock', () => {
    const fichas = agruparCatalogo([
      fila({ id: 'a', modelo_id: MODELO, atributos: { COLOR: 'Negro', SIZE: '40' }, stock_actual: 2 }),
      fila({ id: 'b', modelo_id: MODELO, atributos: { COLOR: 'Negro', SIZE: '42' }, stock_actual: 3 }),
      fila({ id: 'c', modelo_id: MODELO, atributos: { COLOR: 'Blanco', SIZE: '40' }, stock_actual: 0 }),
    ]);

    expect(fichas).toHaveLength(2);
    const negro = fichas.find((f) => f.atributos.COLOR === 'Negro');
    expect(negro?.stock_total).toBe(5);
    expect(negro?.variantes).toBe(2);
    expect(negro?.disponible).toBe(true);
  });

  it('marca agotado cuando el stock total es 0', () => {
    const fichas = agruparCatalogo([
      fila({ id: 'a', modelo_id: MODELO, atributos: { COLOR: 'Gris' }, stock_actual: 0 }),
    ]);
    expect(fichas[0].disponible).toBe(false);
  });
});

describe('paginar', () => {
  it('corta el arreglo y calcula las páginas', () => {
    const resultado = paginar([1, 2, 3, 4, 5], 2, 2);
    expect(resultado.items).toEqual([3, 4]);
    expect(resultado.pagina).toBe(2);
    expect(resultado.total_paginas).toBe(3);
    expect(resultado.total).toBe(5);
  });

  it('siempre reporta al menos una página', () => {
    expect(paginar([], 1, 24).total_paginas).toBe(1);
  });
});

describe('filtrarFichas (HU013 CA04: interruptores de la sidebar)', () => {
  const fichaOferta = (parcial: Partial<ProductoPublico>): ProductoPublico => ({
    id: '22222222-2222-2222-2222-222222222222',
    categoria_id: 1,
    categoria_nombre: 'Zapatillas',
    categoria_slug: 'zapatillas',
    sku: 'ZAP-001',
    nombre: 'Zapatilla Urbana',
    descripcion: null,
    precio_regular: 249.9,
    precio_oferta: null,
    descuento_pct: 0,
    imagen_url: null,
    modelo_id: null,
    modelo_nombre: null,
    atributos: {},
    disponible: true,
    stock_total: 10,
    variantes: 1,
    ...parcial,
  });

  const fichas = [
    fichaOferta({ sku: 'ZAP-001', precio_oferta: 149.9, stock_total: 3 }),
    fichaOferta({ sku: 'ZAP-002', stock_total: 0, disponible: false }),
    fichaOferta({ sku: 'ZAP-003', precio_regular: 99.9, stock_total: 7 }),
  ];

  it('solo_ofertas deja únicamente fichas con precio_oferta', () => {
    const r = filtrarFichas(fichas, true, undefined);
    expect(r.map((f) => f.sku)).toEqual(['ZAP-001']);
  });

  it('con_stock deja únicamente fichas con existencias', () => {
    const r = filtrarFichas(fichas, undefined, true);
    expect(r.map((f) => f.sku)).toEqual(['ZAP-001', 'ZAP-003']);
  });

  it('sin interruptores devuelve el arreglo completo', () => {
    expect(filtrarFichas(fichas, undefined, undefined)).toHaveLength(3);
  });
});

describe('ordenarFichas (HU013 CA04: orden de la grilla)', () => {
  const ficha = (sku: string, precio: number, nombre = sku): ProductoPublico => ({
    id: '33333333-3333-3333-3333-333333333333',
    categoria_id: 1,
    categoria_nombre: 'Zapatillas',
    categoria_slug: 'zapatillas',
    sku,
    nombre,
    descripcion: null,
    precio_regular: precio,
    precio_oferta: null,
    descuento_pct: 0,
    imagen_url: null,
    modelo_id: null,
    modelo_nombre: null,
    atributos: {},
    disponible: true,
    stock_total: 5,
    variantes: 1,
  });

  const fichas = [ficha('A', 200), ficha('B', 100), ficha('C', 300)];

  it('precio_asc ordena de más barato a más caro', () => {
    expect(ordenarFichas(fichas, 'precio_asc').map((f) => f.sku)).toEqual(['B', 'A', 'C']);
  });

  it('precio_desc ordena de más caro a más barato', () => {
    expect(ordenarFichas(fichas, 'precio_desc').map((f) => f.sku)).toEqual(['C', 'A', 'B']);
  });

  it('nombre ordena alfabéticamente en español', () => {
    const desorden = [ficha('A', 1, 'Mochila'), ficha('B', 2, 'Audífonos'), ficha('C', 3, 'Bolso')];
    expect(ordenarFichas(desorden, 'nombre').map((f) => f.nombre)).toEqual(['Audífonos', 'Bolso', 'Mochila']);
  });

  it('novedades (y undefined) conservan el orden de agruparCatalogo', () => {
    expect(ordenarFichas(fichas, 'novedades').map((f) => f.sku)).toEqual(['A', 'B', 'C']);
    expect(ordenarFichas(fichas).map((f) => f.sku)).toEqual(['A', 'B', 'C']);
  });

  it('no muta el arreglo original', () => {
    ordenarFichas(fichas, 'precio_desc');
    expect(fichas.map((f) => f.sku)).toEqual(['A', 'B', 'C']);
  });
});
