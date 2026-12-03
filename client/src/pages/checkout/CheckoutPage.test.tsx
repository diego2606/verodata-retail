import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CheckoutPage } from './CheckoutPage';
import { CartProvider } from '../../context/CartContext';
import { carritoApi } from '../../lib/carrito';
import { cuentaApi } from '../../lib/cuenta';
import { useAuth } from '../../context/AuthContext';
import type { Carrito } from '../../types/carrito.types';
import type { DireccionItem, PerfilCliente } from '../../types/cuenta.types';

vi.mock('../../lib/carrito', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/carrito')>();
  return {
    ...original,
    carritoApi: { obtener: vi.fn(), agregar: vi.fn(), actualizarCantidad: vi.fn(), eliminar: vi.fn(), fusionar: vi.fn() },
  };
});

vi.mock('../../lib/cuenta', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/cuenta')>();
  return {
    ...original,
    cuentaApi: {
      ...original.cuentaApi,
      obtenerPerfil: vi.fn(),
      listarDirecciones: vi.fn(),
      crearDireccion: vi.fn(),
      login: vi.fn(),
    },
  };
});

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));

const useAuthMock = vi.mocked(useAuth);
const carritoApiMock = vi.mocked(carritoApi);
const cuentaApiMock = vi.mocked(cuentaApi);

const CARRITO: Carrito = {
  items: [
    {
      producto_id: 'p-1',
      sku: 'POLO-001',
      nombre: 'Polo Everyday · Hombre',
      modelo_nombre: null,
      atributos: { COLOR: 'Azul marino', SIZE: 'M' },
      imagen_url: null,
      precio_regular: 99.9,
      precio_oferta: 59.9,
      precio_unitario: 59.9,
      cantidad: 2,
      stock: 5,
      stock_bajo: true,
      subtotal: 119.8,
    },
  ],
  total_items: 2,
  subtotal: 119.8,
};

const PERFIL: PerfilCliente = {
  id: 'u-1',
  email: 'clara@correo.com',
  rol: 'CLIENTE',
  tipo_documento: 'DNI',
  numero_documento: '12345678',
  nombres: 'Clara',
  apellidos: 'Rojas Vela',
  telefono: '987654321',
  creado_en: '2026-01-01T00:00:00Z',
  perfil_completo: true,
};

const DIRECCION: DireccionItem = {
  id: 'd-1',
  usuario_id: 'u-1',
  departamento: 'Lima',
  provincia: 'Lima',
  distrito: 'Miraflores',
  direccion_linea: 'Av. José Larco 123, dep. 402',
  referencia: null,
  codigo_postal: null,
  latitud: null,
  longitud: null,
  es_principal: true,
  creado_en: '2026-01-01T00:00:00Z',
  actualizado_en: '2026-01-01T00:00:00Z',
};

function montar(): ReturnType<typeof render> {
  return render(
    <MemoryRouter>
      <CartProvider>
        <CheckoutPage />
      </CartProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuthMock.mockReturnValue({
    isAuthenticated: false,
    isLoading: false,
    token: null,
    usuario: null,
    login: vi.fn(),
    logout: vi.fn(),
    actualizarSesion: vi.fn(),
  });
});

describe('CheckoutPage — paso 2 Entrega (HU014/HU017)', () => {
  it('muestra el skeleton de página mientras se rehidrata la sesión', () => {
    useAuthMock.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      token: null,
      usuario: null,
      login: vi.fn(),
      logout: vi.fn(),
      actualizarSesion: vi.fn(),
    });
    localStorage.setItem('verodata_carrito', JSON.stringify(CARRITO));
    montar();

    expect(screen.getByText('¿Dónde recibes tu pedido?')).toBeInTheDocument();
    expect(screen.queryByText(/¿Cómo quieres continuar\?/)).not.toBeInTheDocument();
    expect(screen.queryByText('Datos del comprador')).not.toBeInTheDocument();
  });

  it('con bolsa vacía muestra el empty state sin formulario', () => {
    montar();
    expect(screen.getByText('Tu bolsa está vacía')).toBeInTheDocument();
    expect(screen.queryByText('Datos del comprador')).toBeNull();
  });

  it('modo invitado: formulario directo SIN libreta de direcciones', async () => {
    localStorage.setItem('verodata_carrito', JSON.stringify(CARRITO));
    montar();

    await waitFor(() => {
      expect(screen.getByText('¿Dónde recibes tu pedido?')).toBeInTheDocument();
    });

    // Wizard con paso 1 completado y paso 2 activo
    expect(screen.getByRole('button', { name: /Volver al paso 1/ })).toBeInTheDocument();
    expect(screen.getByText(/productos ·/)).toBeInTheDocument();

    // Checkout dual: radios de modo presentes
    expect(screen.getByLabelText('Comprar como invitado')).toBeChecked();
    expect(screen.getByLabelText('Ya tengo cuenta')).not.toBeChecked();

    // Datos del comprador con labels CORRECTOS (bug del frame corregido)
    expect(screen.getByText('Nombres')).toBeInTheDocument();
    expect(screen.getByText('Apellidos')).toBeInTheDocument();
    expect(screen.getByText('Número de documento')).toBeInTheDocument();
    expect(screen.getByText('Celular')).toBeInTheDocument();

    // Dirección: formulario directo, sin direcciones guardadas
    expect(screen.getByText('Dirección de entrega')).toBeInTheDocument();
    expect(screen.queryByText('Elige una dirección')).toBeNull();
    expect(screen.getByRole('button', { name: 'Seleccionar ubicación en el mapa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar dirección' })).toBeInTheDocument();

    // Comprobante con boleta por defecto
    expect(screen.getByLabelText('BOLETA')).toBeChecked();
  });

  it('modo invitado: valida el DNI en vivo mientras escribe', async () => {
    localStorage.setItem('verodata_carrito', JSON.stringify(CARRITO));
    montar();

    const campoDocumento = screen.getByLabelText('Número de documento');
    fireEvent.change(campoDocumento, { target: { value: '123' } });

    await waitFor(() => {
      expect(screen.getByText('El DNI debe tener 8 dígitos numéricos')).toBeInTheDocument();
    });

    fireEvent.change(campoDocumento, { target: { value: '12345678' } });
    await waitFor(() => {
      expect(screen.queryByText('El DNI debe tener 8 dígitos numéricos')).toBeNull();
    });
  });

  it('modo cuenta: prellena del perfil y lista direcciones con la principal marcada', async () => {
    useAuthMock.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      token: 't',
      usuario: { id: 'u-1', email: PERFIL.email, rol: 'CLIENTE', nombre: PERFIL.nombres },
      login: vi.fn(),
      logout: vi.fn(),
      actualizarSesion: vi.fn(),
    });
    cuentaApiMock.obtenerPerfil.mockResolvedValue({ success: true, message: 'ok', data: PERFIL });
    cuentaApiMock.listarDirecciones.mockResolvedValue({
      success: true,
      message: 'ok',
      data: [DIRECCION],
    });
    carritoApiMock.obtener.mockResolvedValue({ success: true, message: 'ok', data: CARRITO });

    montar();

    await waitFor(() => {
      expect(screen.getByText('Elige una dirección')).toBeInTheDocument();
    });

    expect(screen.getByText('Principal')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dirección principal' })).toBeChecked();

    // Login inline no aparece para un usuario ya autenticado
    expect(screen.queryByLabelText('Comprar como invitado')).toBeNull();
    expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe(PERFIL.email);
  });

  it('modo cuenta: "Guardar dirección" persiste vía crearDireccion y la selecciona (deuda enrasada)', async () => {
    useAuthMock.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      token: 't',
      usuario: { id: 'u-1', email: PERFIL.email, rol: 'CLIENTE', nombre: PERFIL.nombres },
      login: vi.fn(),
      logout: vi.fn(),
      actualizarSesion: vi.fn(),
    });
    cuentaApiMock.obtenerPerfil.mockResolvedValue({ success: true, message: 'ok', data: PERFIL });
    cuentaApiMock.listarDirecciones.mockResolvedValue({
      success: true,
      message: 'ok',
      data: [],
    });
    carritoApiMock.obtener.mockResolvedValue({ success: true, message: 'ok', data: CARRITO });
    cuentaApiMock.crearDireccion.mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        ...DIRECCION,
        id: 'd-2',
        distrito: 'San Isidro',
        direccion_linea: 'Av. Paseo de la República 4560',
        es_principal: false,
      },
    });

    montar();

    // Sin direcciones guardadas el formulario aparece directamente
    await waitFor(() => {
      expect(screen.getByText('Dirección de entrega')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Miraflores'), { target: { value: 'San Isidro' } });
    fireEvent.change(screen.getByPlaceholderText('Av. José Larco 123, dep. 402'), {
      target: { value: 'Av. Paseo de la República 4560' },
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Guardar dirección' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar dirección' }));

    await waitFor(() => {
      expect(cuentaApiMock.crearDireccion).toHaveBeenCalledWith(
        expect.objectContaining({ distrito: 'San Isidro', direccion_linea: 'Av. Paseo de la República 4560' })
      );
      expect(screen.getByText('Elige una dirección')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Av. Paseo de la República 4560' })).toBeChecked();
    });
  });
});
