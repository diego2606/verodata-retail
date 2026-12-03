import { z } from 'zod';

/** Query de GET /api/v1/analytics/dashboard (ADMIN/SUPER_ADMIN). */
export const dashboardQuerySchema = z.object({
  dias: z.coerce
    .number()
    .int()
    .refine((n) => n === 7 || n === 30, { message: 'El rango debe ser 7 o 30 días' })
    .default(7),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
