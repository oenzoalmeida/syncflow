import { createHmac, randomBytes } from 'node:crypto';
import type { WorkerFleetStatus } from '@syncflow/shared';
import type { DbClient } from '../db/index.js';

// Correlate this organization's own worker activity without publishing an
// ID that encodes internal hosts/PIDs or the same ID to different tenants.
const aliasKey = randomBytes(32);
export function workerLabel(orgId: number, workerId: string): string {
  return `worker-${createHmac('sha256', aliasKey)
    .update(JSON.stringify([orgId, workerId]))
    .digest('hex')
    .slice(0, 16)}`;
}

export async function workerFleetStatus(db: DbClient): Promise<WorkerFleetStatus> {
  const row = await db.get<{ available: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM workers WHERE status = 'active'
       AND last_heartbeat_at > now() - interval '20 seconds'
     ) AS available`,
  );
  return row?.available ? 'available' : 'unavailable';
}

const legacyErrors = [
  {
    prefix: 'worker ',
    suffix: ' deixou de enviar heartbeat; tarefa recuperada',
    label: 'worker deixou de enviar heartbeat; tarefa recuperada',
  },
  {
    prefix: 'tempo limite excedido sem resposta do worker ',
    suffix: '',
    label: 'tempo limite excedido sem resposta do worker',
  },
];

export function workerSafeError(message: string | null): string | null {
  if (message === null) return null;
  return (
    legacyErrors.find(
      ({ prefix, suffix }) => message.startsWith(prefix) && message.endsWith(suffix),
    )?.label ?? message
  );
}

// Search the same sanitized historical error that the API displays rather
// than matching internal details hidden from the API response.
export const workerSafeErrorSql = `(CASE ${legacyErrors
  .map(
    ({ prefix, suffix, label }) => `WHEN t.last_error LIKE '${prefix}%${suffix}' THEN '${label}'`,
  )
  .join(' ')} ELSE t.last_error END)`;

export function workerSafeEvent(orgId: number, kind: string, actor: string, data: unknown) {
  const workerEvent =
    ['claimed', 'succeeded', 'retry_scheduled', 'dead'].includes(kind) ||
    (kind === 'cancelled' && !/^(user|apikey):\d+$/.test(actor));
  if ((workerEvent || kind === 'reaped') && typeof data === 'string') {
    // Older releases could store event JSON encoded a second time.
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      data = null;
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const safe = { ...(data as Record<string, unknown>) };
    if (kind === 'reaped' && typeof safe.workerId === 'string') {
      safe.workerId = workerLabel(orgId, safe.workerId);
    }
    if (typeof safe.error === 'string') safe.error = workerSafeError(safe.error);
    data = safe;
  } else if (workerEvent || kind === 'reaped') {
    // Worker event data is an object or null, never raw text.
    data = null;
  }
  return { actor: workerEvent ? workerLabel(orgId, actor) : actor, data };
}
