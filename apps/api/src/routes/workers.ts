import type { FastifyInstance } from 'fastify';
import type { Worker, WorkersResponse } from '@syncflow/shared';
import { requirePermission } from '../auth/plugin.js';
import { workerFleetStatus, workerLabel } from './worker-telemetry.js';

export async function workerRoutes(app: FastifyInstance) {
  app.get(
    '/api/workers',
    { preHandler: requirePermission('tasks:read') },
    async (request): Promise<WorkersResponse> => {
      const orgId = request.principal!.orgId;
      const assigned = await app.db.all<{
        locked_by: string;
        id: number;
        type: string;
        queue_name: string;
        status: Worker['status'];
      }>(
        `SELECT t.locked_by, t.id, t.type, q.name AS queue_name,
                CASE WHEN w.id IS NULL OR
                  (w.status IN ('active', 'draining') AND w.last_heartbeat_at <= now() - interval '20 seconds')
                  THEN 'offline' ELSE w.status END AS status
         FROM tasks t JOIN queues q ON q.id = t.queue_id AND q.org_id = t.org_id
         LEFT JOIN workers w ON w.id = t.locked_by
         WHERE t.status = 'running' AND t.org_id = ? AND t.locked_by IS NOT NULL
         ORDER BY t.id DESC LIMIT 100`,
        [orgId],
      );
      const mine = new Map<string, Worker>();
      for (const row of assigned) {
        let worker = mine.get(row.locked_by);
        if (!worker) {
          worker = { id: workerLabel(orgId, row.locked_by), status: row.status, runningTasks: [] };
          mine.set(row.locked_by, worker);
        }
        worker.runningTasks.push({ id: row.id, type: row.type, queue: row.queue_name });
      }
      return { fleetStatus: await workerFleetStatus(app.db), workers: [...mine.values()] };
    },
  );
}
