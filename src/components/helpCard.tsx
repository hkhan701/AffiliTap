import { useState } from 'react';
import { HelpCircle, Mail, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';

export default function HelpCard() {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="w-full mx-auto bg-white rounded-2xl shadow-sm border border-blue-100/80 overflow-hidden transition-shadow duration-200 hover:shadow-md">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-gray-50/70 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/30"
      >
        <div className="flex items-center gap-2.5">
          <HelpCircle className="w-4 h-4 text-gray-600" />
          <h2 className="text-sm font-semibold text-gray-900">
            Having trouble?
          </h2>
        </div>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-gray-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500" />
        )}
      </button>

      {/* Content */}
      {isExpanded && (
        <div className="px-4 pb-4 pt-3 space-y-3 border-t border-gray-100">
          <div className="bg-blue-50/80 p-3 rounded-xl">
            <p className="text-xs leading-relaxed text-gray-700">
              Occasionally, retailers modify their website layout, which may prevent AffiliTap from fetching data accurately.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-700">
              Common issues and solutions:
            </p>
            <ul className="list-disc text-xs text-gray-600 pl-4 space-y-1.5">
              <li>If a recently added template isn't showing in the side panel, try closing and reopening the panel</li>
              <li>If no data is loading, try refreshing the Amazon page first</li>
              <li>If templates aren't filling in correctly, please send us:</li>
              <ul className="list-disc pl-4 space-y-1 mt-1">
                <li>1-2 product links experiencing issues</li>
                <li>Description of missing data</li>
                <li>Your template content</li>
              </ul>
            </ul>
          </div>

          <a
            href="mailto:affilitap@gmail.com"
            className="inline-flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-600 px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-200 group"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>affilitap@gmail.com</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
          </a>

          <p className="text-[11px] text-gray-500">
            We typically respond within 24 business hours.
          </p>
        </div>
      )}
    </div>
  );
}