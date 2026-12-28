import { AlertCircle, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { type LinkAuthState } from '@/utils/linkServices';

interface LinkStatusBadgeProps {
  state: LinkAuthState;
  compact?: boolean;
}

export default function LinkStatusBadge({ state, compact = false }: LinkStatusBadgeProps) {
  if (compact) {
    const dotClass =
      state === 'connected'
        ? 'bg-emerald-500'
        : state === 'logged_out'
          ? 'bg-red-500'
          : state === 'checking'
            ? 'bg-blue-400 animate-pulse'
            : 'bg-amber-400';

    const title =
      state === 'connected'
        ? 'Logged in'
        : state === 'logged_out'
          ? 'Not logged in'
          : state === 'checking'
            ? 'Checking login status'
            : 'Status unverified';

    return (
      <span
        className={`inline-block h-2 w-2 shrink-0 rounded-full ${dotClass}`}
        title={title}
        aria-label={title}
      />
    );
  }

  switch (state) {
    case 'connected':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Logged in
        </span>
      );
    case 'logged_out':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
          <AlertCircle className="h-3 w-3 shrink-0" />
          Not logged in
        </span>
      );
    case 'checking':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
          Checking
        </span>
      );
    case 'unverified':
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Unverified
        </span>
      );
  }
}
