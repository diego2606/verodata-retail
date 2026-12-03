import { Router } from 'express';
import { analyticsController } from '../controllers/analytics.controller';
import { authenticate, authorize } from '../../../middlewares/auth.middleware';

const router = Router();

// Módulo analítico — Administrador y Super Administrador
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

router.get('/dashboard', analyticsController.dashboard);

export default router;
