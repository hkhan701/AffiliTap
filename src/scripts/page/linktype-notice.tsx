import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  LINK_SERVICE_MAP,
  type LinkAuthStatus,
  type LinkType,
} from '@/utils/linkServices';

interface LinkTypeNoticeProps {
  linkType: LinkType;
  status: LinkAuthStatus;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

const LinkTypeNotice = ({
  linkType,
  status,
  onRefresh,
  isRefreshing = false,
}: LinkTypeNoticeProps) => {
  const service = LINK_SERVICE_MAP[linkType];
  if (!service) return null;

  const isChecking = status.state === 'checking' || isRefreshing;

  if (status.state === 'connected') {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
          <div className="text-sm text-emerald-900">
            <p className="font-semibold">Connected to {service.shortLabel}</p>
            <p className="text-emerald-800/90 mt-0.5">
              {status.message || `You are signed in and ready to generate ${service.shortLabel} links.`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:shrink-0 pl-8 sm:pl-0">
          <a
            href={service.loginUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-100/70 transition-colors"
          >
            Open {service.shortLabel}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isChecking}
            title="Check login status again"
            aria-label="Check login status again"
            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100/70 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    );
  }

  if (status.state === 'logged_out') {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
          <div className="text-sm text-red-900">
            <p className="font-semibold">Not logged in to {service.shortLabel}</p>
            <p className="text-red-800/90 mt-0.5">
              {status.message || `Sign in to ${service.shortLabel} in your browser to generate links.`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:shrink-0 pl-8 sm:pl-0">
          <a
            href={service.loginUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-sm"
          >
            Log in to {service.shortLabel}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-100/60 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            Check again
          </button>
        </div>
      </div>
    );
  }

  if (status.state === 'checking') {
    return (
      <div className="flex items-center gap-3 p-4 bg-blue-50/70 border border-blue-200/80 rounded-xl">
        <Loader2 className="h-5 w-5 text-blue-600 animate-spin shrink-0" />
        <div className="text-sm text-blue-900">
          <p className="font-medium">Checking {service.shortLabel} login status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
        <div className="text-sm text-amber-900">
          <p className="font-semibold">{service.shortLabel} login not verified</p>
          <p className="text-amber-800/90 mt-0.5">
            {status.message ||
              `Make sure you are logged in to ${service.shortLabel} in your browser to generate links.`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:shrink-0 pl-8 sm:pl-0">
        <a
          href={service.loginUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-800 hover:bg-amber-100/70 transition-colors"
        >
          Log in to {service.shortLabel}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {service.canAutoCheck && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isChecking}
            title="Check login status again"
            aria-label="Check login status again"
            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-amber-300 bg-white text-amber-800 hover:bg-amber-100/70 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
    </div>
  );
};

export default LinkTypeNotice;
