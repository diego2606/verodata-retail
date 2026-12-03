import { describe, expect, it } from 'vitest';
import {
  errorDocumento,
  compradorSchema,
  direccionSchema,
  comprobanteSchema,
  checkoutEntregaSchema,
  CTA_CHECKOUT,
} from './checkout';

describe('errorDocumento (validación en vivo del documento)', () => {
  it('DNI exige exactamente 8 dígitos numéricos', () => {
    expect(errorDocumento('DNI', '12345678')).toBeNull();
    expect(errorDocumento('DNI', '1234567')).not.toBeNull();
    expect(errorDocumento('DNI', '1234567a')).not.toBeNull();
    expect(errorDocumento('DNI', '123456789')).not.toBeNull();
  });

  it('Pasaporte/CE acepta alfanumérico de 9 a 12', () => {
    expect(errorDocumento('PASAPORTE', 'AB1234567')).toBeNull();
    expect(errorDocumento('CARNET_EXTRANJERIA', 'ABC123456789')).toBeNull();
    expect(errorDocumento('PASAPORTE', 'AB123')).not.toBeNull();
    expect(errorDocumento('PASAPORTE', 'AB!123456')).not.toBeNull();
  });
});

describe('compradorSchema (HU014 CA02)', () => {
  const base = {
    nombres: 'Ana',
    apellidos: 'García Quispe',
    tipo_documento: 'DNI',
    numero_documento: '12345678',
    email: 'ana.garcia@email.com',
    telefono: '987654321',
  };

  it('acepta un comprador completo y válido', () => {
    expect(compradorSchema.safeParse(base).success).toBe(true);
  });

  it('rechaza celular que no inicia en 9 o con menos de 9 dígitos', () => {
    expect(compradorSchema.safeParse({ ...base, telefono: '187654321' }).success).toBe(false);
    expect(compradorSchema.safeParse({ ...base, telefono: '98765432' }).success).toBe(false);
  });

  it('rechaza correo sin formato y nombres cortos', () => {
    expect(compradorSchema.safeParse({ ...base, email: 'no-es-correo' }).success).toBe(false);
    expect(compradorSchema.safeParse({ ...base, nombres: 'A' }).success).toBe(false);
  });

  it('rechaza el documento si no cumple la regla del tipo elegido', () => {
    expect(compradorSchema.safeParse({ ...base, numero_documento: '123' }).success).toBe(false);
    expect(
      compradorSchema.safeParse({ ...base, tipo_documento: 'PASAPORTE', numero_documento: 'AB1234567' }).success
    ).toBe(true);
  });
});

describe('direccionSchema (HU014 CA02 / HU017)', () => {
  const base = {
    departamento: 'Lima',
    provincia: 'Lima',
    distrito: 'Miraflores',
    direccion_linea: 'Av. José Larco 123, dep. 402',
  };

  it('acepta dirección completa y coordenadas opcionales', () => {
    expect(direccionSchema.safeParse(base).success).toBe(true);
    expect(
      direccionSchema.safeParse({ ...base, latitud: -12.12, longitud: -77.03, referencia: 'Frente al parque' }).success
    ).toBe(true);
  });

  it('exige distrito y dirección completa', () => {
    expect(direccionSchema.safeParse({ ...base, distrito: '' }).success).toBe(false);
    expect(direccionSchema.safeParse({ ...base, direccion_linea: 'Casa' }).success).toBe(false);
  });
});

describe('comprobanteSchema (pedidos.tipo_comprobante NOT NULL)', () => {
  it('boleta no exige RUC ni razón social', () => {
    expect(comprobanteSchema.safeParse({ tipo_comprobante: 'BOLETA' }).success).toBe(true);
  });

  it('factura exige RUC de 11 dígitos y razón social', () => {
    const ok = comprobanteSchema.safeParse({
      tipo_comprobante: 'FACTURA',
      ruc_factura: '20123456789',
      razon_social_factura: 'Comercial Andina S.A.C.',
    });
    expect(ok.success).toBe(true);

    const sinRuc = comprobanteSchema.safeParse({
      tipo_comprobante: 'FACTURA',
      razon_social_factura: 'Comercial Andina S.A.C.',
    });
    expect(sinRuc.success).toBe(false);

    const rucCorto = comprobanteSchema.safeParse({
      tipo_comprobante: 'FACTURA',
      ruc_factura: '2012345678',
      razon_social_factura: 'Comercial Andina S.A.C.',
    });
    expect(rucCorto.success).toBe(false);
  });
});

describe('checkoutEntregaSchema (contrato para la ola 3 — HU018)', () => {
  const completo = {
    nombres: 'Ana',
    apellidos: 'García Quispe',
    tipo_documento: 'DNI',
    numero_documento: '12345678',
    email: 'ana.garcia@email.com',
    telefono: '987654321',
    tipo_comprobante: 'BOLETA',
    departamento: 'Lima',
    provincia: 'Lima',
    distrito: 'Miraflores',
    direccion_linea: 'Av. José Larco 123, dep. 402',
  };

  it('valida el payload completo de entrega', () => {
    expect(checkoutEntregaSchema.safeParse(completo).success).toBe(true);
  });

  it('rechaza factura sin datos fiscales', () => {
    expect(checkoutEntregaSchema.safeParse({ ...completo, tipo_comprobante: 'FACTURA' }).success).toBe(false);
  });
});

describe('CTAs canónicos del paso 2 (regla anti-bug de etiquetas)', () => {
  it('los textos quedan fijos y separados por contexto', () => {
    expect(CTA_CHECKOUT.MAPA).toBe('Seleccionar ubicación en el mapa');
    expect(CTA_CHECKOUT.GUARDAR_DIRECCION).toBe('Guardar dirección');
    expect(CTA_CHECKOUT.CONTINUAR).toBe('Continuar con el pago');
  });
});
