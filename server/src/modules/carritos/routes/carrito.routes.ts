import { Router } from 'express';
import { carritoController } from '../controllers/carrito.controller';
import { authenticate } from '../../../middlewares/auth.middleware';

const router = Router();

// Carrito del usuario autenticado (HU020/HU021). El invitado usa localStorage.
router.use(authenticate);

router.get('/', carritoController.obtener);
router.post('/fusionar', carritoController.fusionar);
router.post('/items', carritoController.agregar);
router.patch('/items/:productoId', carritoController.actualizarCantidad);
router.delete('/items/:productoId', carritoController.eliminar);

export default router;
