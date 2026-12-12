export type Status = 'completed' | 'running' | 'waiting' | 'failed';
export type Kind = 'workflows' | 'jobs';
export type Capabilities = {
  api_version: string;
  driver: string;
  features: Partial<Record<'step_retry' | 'batches' | 'batch_retry', boolean>> &
    Record<Kind | 'job_retry' | 'workflow_retry', boolean>;
};
export type Overview = {
  counts: Record<Status, number>;
  series: Array<Record<Kind, number> & { start: string }>;
};
export type Batch = {
  id: string;
  name: string;
  status: Status;
  started_at: string;
  counts: Overview['counts'];
  revision: number;
  total: number;
  retryable: boolean;
};
export type Run = {
  batch_id?: string;
  id: string;
  kind: Kind;
  name: string;
  status: Status;
  queue: string;
  started_at: string;
  duration_ms: number | null;
  revision: number;
  retryable: boolean;
};
export type Detail = Run & {
  steps: {
    id?: string;
    retryable?: boolean;
    batch_id?: string;
    depends_on?: string[];
    name: string;
    description?: string;
    status: Status | 'pending';
    attempts: { status: Status; message: string | null }[];
  }[];
};
export type Results = { items: Run[]; total: number };

const demo = import.meta.env.DEV || import.meta.env.MODE === 'demo';
const mock = demo ? import('./mock.mjs').then((m) => m.createMock()) : undefined;
// Demo control only. Never send a simulation command to a host driver.
export const advanceDemo = mock
  ? async (id: string, revision: number) => (await mock).advance(id, revision)
  : undefined;

export async function api<T>(path: string, revision?: number): Promise<T> {
  const url = new URL('./api/v1/' + path, mock ? 'https://demo.invalid/' : document.baseURI);
  const request = new Request(
    url,
    revision === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision }),
        },
  );
  const res = mock ? await (await mock)(request) : await fetch(request);
  if (!res.ok) {
    if (res.status === 409)
      throw Error('This execution changed. Refresh to see the latest attempt.');
    if (res.status === 403) throw Error('You don’t have permission for this action.');
    if (res.status === 401) throw Error('Sign in to the host application to continue.');
    throw Error('Driver request failed (' + res.status + ').');
  }
  return res.json();
}
