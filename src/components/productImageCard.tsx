import { useState } from 'react';
import { CheckCircle, ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';

type Props = {
  productData?: {
    image_url?: string;
    alt_images?: string[];
  } | null;
  imageCopied: boolean;
  copyImageToClipboard: (url: string) => void;
  commissionText?: { amount: string | null; rate: string; unavailable?: boolean } | null;
};

const ARROWS = [
  { step: -1, Icon: ChevronLeft, label: 'Previous image', side: 'left-2' },
  { step: 1, Icon: ChevronRight, label: 'Next image', side: 'right-2' },
];

const getImageKey = (url: string) => url.match(/\/images\/I\/([^./]+)/)?.[1] ?? url;

// Keeps the first URL for each underlying image
const uniqueImages = (urls: string[]) =>
  urls.filter((url, i) => urls.findIndex((u) => getImageKey(u) === getImageKey(url)) === i);

export default function ProductImageCard({
  productData,
  imageCopied,
  copyImageToClipboard,
  commissionText,
}: Props) {
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');
  const [showCommissionTooltip, setShowCommissionTooltip] = useState(false);

  const images = uniqueImages(
    [...(productData?.alt_images ?? []), productData?.image_url].filter(Boolean) as string[]
  );
  // Falls back to the first image when the selected one is no longer in the list
  const index = Math.max(images.indexOf(selectedUrl), 0);
  const current = images[index];
  const copied = imageCopied && copiedUrl === current;
  const ActionIcon = copied ? CheckCircle : ImageIcon;

  const go = (step: number) =>
    setSelectedUrl(images[(index + step + images.length) % images.length]);

  const copy = () => {
    if (!current) return;
    setCopiedUrl(current);
    copyImageToClipboard(current);
  };

  return (
    <div className="w-full overflow-hidden rounded-2xl border-2 border-slate-200 bg-white">
      {commissionText && (
        <div className="relative flex items-center justify-between gap-2 border-b-2 border-blue-100 bg-[#eaf4ff] px-3.5 py-2.5">
          <p className="text-xs leading-relaxed text-slate-700">
            {commissionText.unavailable ? (
              <>
                Commission rate unavailable.{' '}
                <span className="font-semibold text-slate-900">Enable Amazon SiteStripe to view it.</span>
              </>
            ) : (
              <>
                Commission:{' '}
                {commissionText.amount ? (
                  <>
                    <span className="font-semibold text-slate-900">{commissionText.amount} per sale</span>{' '}
                    <span className="text-slate-500">({commissionText.rate}, estimate)</span>
                  </>
                ) : (
                  <span className="font-semibold text-slate-900">{commissionText.rate} (estimate)</span>
                )}
              </>
            )}
          </p>
          {!commissionText.unavailable && (
            <div
              className="relative shrink-0"
              onMouseEnter={() => setShowCommissionTooltip(true)}
              onMouseLeave={() => setShowCommissionTooltip(false)}
            >
              <button
                type="button"
                aria-label="Commission estimate details"
                onFocus={() => setShowCommissionTooltip(true)}
                onBlur={() => setShowCommissionTooltip(false)}
                className="flex items-center rounded-full text-slate-500 transition-colors hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" strokeWidth="1.8" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 16v-4m0-4h.01" />
                </svg>
              </button>
              {showCommissionTooltip && (
                <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg bg-slate-900 px-3 py-2 text-[11px] leading-snug text-white shadow-lg">
                  Estimated from Amazon category data. Accuracy not guaranteed.
                  <div className="absolute bottom-full right-2 -mb-1 h-2 w-2 rotate-45 bg-slate-900" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="p-2.5">
        {current ? (
          <div className="group relative flex h-44 items-center justify-center overflow-hidden rounded-xl bg-slate-50">
            <img
              src={current}
              alt={`Product image ${index + 1} of ${images.length}`}
              className="max-h-full max-w-full rounded-md object-contain transition-transform duration-300 group-hover:scale-[1.03]"
            />

            {images.length > 1 && (
              <>
                {ARROWS.map(({ step, Icon, label, side }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => go(step)}
                    aria-label={label}
                    className={`absolute ${side} top-1/2 -translate-y-1/2 rounded-full bg-white p-1.5 text-slate-700 opacity-0 shadow-sm transition-all duration-200 hover:bg-blue-50 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
                <div className="absolute bottom-2 right-2 rounded-md bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white">
                  {index + 1} / {images.length}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 px-5 text-center text-slate-500">
            <ImageIcon className="h-6 w-6 text-slate-400" strokeWidth={1.75} />
            <div>
              <p className="text-xs font-semibold text-slate-700">No product detected</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Open an Amazon product page to load product details.
              </p>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={copy}
        disabled={!current}
        className={`flex w-full items-center justify-center gap-2.5 border-t-2 px-3.5 py-2.5 text-sm font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60 ${
          copied
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        <ActionIcon className={`h-4 w-4 shrink-0 ${copied ? 'text-emerald-700' : 'text-slate-600'}`} />
        <span>{copied ? 'Copied!' : 'Copy image'}</span>
      </button>
    </div>
  );
}
