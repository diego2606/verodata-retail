import { Router } from 'express';
import { pedidoController } from '../controllers/pedido.controller';
import {
  authenticate,
  authenticateOpcional,
  authorize,
} from '../../../middlewares/auth.middleware';

const router = Router();

// Checkout dual (HU014): la orden se crea con o sin sesión activa.
router.post('/', authenticateOpcional, pedidoController.crear);

// HU022 CA01: seguimiento público de invitados (código + correo del comprador).
router.post('/seguimiento', pedidoController.seguimiento);

// HU019 CA05: webhook de la pasarela — público (la verificación es server-side
// re-consultando el cargo con la llave privada, no hay firma que validar).
router.post('/webhook', pedidoController.webhookPasarela);

// HU022: pedidos del cliente autenticado (pestaña "Mis pedidos").
router.get('/mios', authenticate, pedidoController.misPedidos);
router.get('/mios/:pedidoId', authenticate, pedidoController.detalleCliente);

// HU022: gestión del backoffice — ADMIN y SUPER_ADMIN (decisión de negocio 6).
router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'));
router.get('/', pedidoController.listarAdmin);
router.get('/:id', pedidoController.detalleAdmin);
router.patch('/:id/estado', pedidoController.cambiarEstado);

export default router;
