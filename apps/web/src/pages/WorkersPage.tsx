import { api } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { Badge, Card, Loading, ErrorState, EmptyState } from '../components/ui';
import { Link } from '../router/router';

const WORKER_TONE: Record<string, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  draining: 'warning',
  stopped: 'neutral',
  offline: 'neutral',
};

const WORKER_LABEL: Record<string, string> = {
  active: 'ativo',
  draining: 'drenando',
  stopped: 'parado',
  offline: 'offline',
};

export function WorkersPage() {
  const workers = useAsync(() => api.workers(), []);

  if (workers.status === 'loading') return <Loading />;
  if (workers.status === 'error')
    return <ErrorState error={workers.error} onRetry={workers.reload} />;

  const { fleetStatus, workers: assigned } = workers.data;
  const available = fleetStatus === 'available';

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">Workers</h1>
        <p className="text-xs text-fg-muted">
          A lista mostra apenas workers com tarefas em execução da sua organização.
        </p>
      </div>
      <Card>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span>Frota compartilhada:</span>
          <Badge tone={available ? 'success' : 'neutral'}>
            {available ? 'disponível' : 'sem worker ativo no momento'}
          </Badge>
        </p>
      </Card>
      {assigned.length === 0 && (
        <EmptyState title="Nenhuma tarefa da organização em execução">
          As tarefas em execução aparecem aqui. Em instalações próprias, veja o README para iniciar
          um worker.
        </EmptyState>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {assigned.map((w) => (
          <Card key={w.id}>
            <div className="flex items-center justify-between">
              <p className="font-mono text-sm font-semibold">{w.id}</p>
              <Badge tone={WORKER_TONE[w.status]}>{WORKER_LABEL[w.status]}</Badge>
            </div>
            <div className="mt-2 border-t border-border pt-2 text-xs">
              {w.runningTasks.map((t) => (
                <p key={t.id}>
                  <Link href={`/tarefas/${t.id}`} className="text-primary">
                    #{t.id}
                  </Link>{' '}
                  {t.type} ({t.queue})
                </p>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
