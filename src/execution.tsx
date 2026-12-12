import { CircleAlert, Clock3, CheckCircle2, LoaderCircle, CircleDashed } from 'lucide-react';
import type { Run } from './api';
const statuses = {
  running: LoaderCircle,
  completed: CheckCircle2,
  failed: CircleAlert,
  waiting: Clock3,
  pending: CircleDashed,
};
const title = (value: string) => value[0].toUpperCase() + value.slice(1);
const time = (value: string) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const formatDuration = (r: Run) =>
  r.duration_ms == null
    ? '—'
    : r.duration_ms < 1000
      ? r.duration_ms + ' ms'
      : (r.duration_ms / 1000).toFixed(2) + ' s';
function Badge({ status }: { status: keyof typeof statuses }) {
  const Icon = statuses[status];
  return (
    <span className={'badge ' + status}>
      <Icon size={14} />
      {title(status)}
    </span>
  );
}

export { time, title, formatDuration, Badge, statuses };
