import { Request, Response } from 'express';
import { analyticsService } from '../services/analytics.service';
import { dashboardQuerySchema } from '../schemas/analytics.schemas';
import { ApiFailure } from '../../../shared/types/api.types';

export const analyticsController = {
  /** GET /api/v1/analytics/dashboard?dias=7|30 (HU post-sprint 4: módulo analítico). */
  async dashboard(req: Request, res: Response): Promise<void> {
    try {
      const parsed = dashboardQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        const body: ApiFailure = {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Parámetros de consulta inválidos',
            details: parsed.error.flatten().fieldErrors,
          },
        };
        res.status(400).json(body);
        return;
      }

      const result = await analyticsService.obtenerDashboard(parsed.data.dias);
      res.status(200).json(result);
    } catch (error) {
      console.error('[AnalyticsController] error:', error);
      const body: ApiFailure = {
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor', details: null },
      };
      res.status(500).json(body);
    }
  },
};
