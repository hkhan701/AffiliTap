import { useState } from 'react';
import { Copy, CheckCircle, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
  productData?: { image_url?: string; alt_images?: string[] } | null;
  imageCopied: boolean;
  copyImageToClipboard: (url: string) => void;
};

const ARROWS = [
  { step: -1, Icon: ChevronLeft, label: 'Previous image', side: 'left-2' },
  { step: 1, Icon: ChevronRight, label: 'Next image', side: 'right-2' },
];

const getImageKey = (url: string) => url.match(/\/images\/I\/([^./]+)/)?.[1] ?? url;

// Keeps the first URL for each underlying image
const uniqueImages = (urls: string[]) =>
  urls.filter((url, i) => urls.findIndex((u) => getImageKey(u) === getImageKey(url)) === i);

export default function ProductImageCard({ productData, imageCopied, copyImageToClipboard }: Props) {
  const [selectedUrl, setSelectedUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  const images = uniqueImages(
    [...(productData?.alt_images ?? []), productData?.image_url].filter(Boolean) as string[]
  );
  // Falls back to the first image when the selected one is no longer in the list
  const index = Math.max(images.indexOf(selectedUrl), 0);
  const current = images[index];
  const copied = imageCopied && copiedUrl === current;
  const CopyIcon = copied ? CheckCircle : Copy;

  const go = (step: number) =>
    setSelectedUrl(images[(index + step + images.length) % images.length]);

  const copy = () => {
    setCopiedUrl(current);
    copyImageToClipboard(current);
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow duration-300 hover:shadow-md">
      {current ? (
        <div className="space-y-4">
          <div className="group relative flex h-64 items-center justify-center overflow-hidden rounded-lg border border-gray-100 bg-gray-50 p-4">
            <img
              src={current}
              alt={`Product image ${index + 1} of ${images.length}`}
              className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-105"
            />

            {images.length > 1 && (
              <>
                {ARROWS.map(({ step, Icon, label, side }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => go(step)}
                    aria-label={label}
                    className={`absolute ${side} top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-gray-700 opacity-0 shadow-md transition-all duration-200 hover:bg-white focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100`}
                  >
                    <Icon className="h-5 w-5" />
                  </button>
                ))}
                <div className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-1 text-xs text-white">
                  {index + 1} / {images.length}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={copy}
            className={`flex w-full items-center justify-center rounded-lg border px-4 py-3 font-medium transition-all duration-200 ${copied
              ? 'border-green-200 bg-green-50 text-green-600'
              : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
              }`}
          >
            <CopyIcon className="mr-2 h-5 w-5" />
            {copied ? 'Copied!' : 'Copy High Quality Image'}
          </button>
        </div>
      ) : (
        <div className="flex h-64 flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-100 bg-gray-50/50">
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm">
            <AlertCircle className="h-5 w-5 text-gray-400" />
          </div>
          <p className="text-sm font-medium text-gray-500">No Product Image Found</p>
        </div>
      )}
    </div>
  );
}
