import { useState } from 'react';
import { HelpCircle, Mail, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';

export default function HelpCard() {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600/30"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-4 w-4 text-slate-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Having trouble?
          </h2>
        </div>
        {isExpanded ? (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {/* Content */}
      {isExpanded && (
        <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
          <div className="rounded-xl bg-blue-50 p-3">
            <p className="text-xs leading-relaxed text-slate-700">
              Occasionally, retailers modify their website layout, which may prevent AffiliTap from fetching data accurately.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">
              Common issues and solutions:
            </p>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-600">
              <li>If a recently added template isn't showing in the side panel, try closing and reopening the panel</li>
              <li>If no data is loading, try refreshing the Amazon page first</li>
              <li>If templates aren't filling in correctly, please send us:</li>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                <li>1-2 product links experiencing issues</li>
                <li>Description of missing data</li>
                <li>Your template content</li>
              </ul>
            </ul>
          </div>

          <a
            href="mailto:affilitap@gmail.com"
            className="group inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>affilitap@gmail.com</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
          </a>

          <p className="text-[11px] text-slate-500">
            We typically respond within 24 business hours.
          </p>
        </div>
      )}
    </div>
  );
}