import { useState } from 'react'
import { Copy, HelpCircle, CheckCircle } from 'lucide-react'

// @ts-ignore
import discount_percentage from 'src/assets/images/discount_percentage.webp'; // @ts-ignore
import current_price from 'src/assets/images/current_price.webp'; // @ts-ignore
import list_price from 'src/assets/images/list_price.webp'; // @ts-ignore
import coupon_amount from 'src/assets/images/coupon_amount.webp'; // @ts-ignore
import coupon_percentage from 'src/assets/images/coupon_percentage.webp';  // @ts-ignore
import promo_code from 'src/assets/images/promo_code.webp'; // @ts-ignore
import promo_code_percentage from 'src/assets/images/promo_code_percentage.webp'; // @ts-ignore
import checkout_discount from 'src/assets/images/checkout_discount.webp';


import { templatePlaceholders } from '@/utils/template_utils';

const placeholderImages: Record<string, string> = {
    '{current_price}': current_price,
    '{list_price}': list_price,
    '{discount_percentage}': discount_percentage,
    '{coupon_$}': coupon_amount,
    '{coupon_%}': coupon_percentage,
    '{promo_code}': promo_code,
    '{promo_code_%}': promo_code_percentage,
    '{checkout_discount_$}': checkout_discount,
    '{checkout_discount_%}': checkout_discount,
    '{dynamic_checkout_discount}': checkout_discount,
};

export default function Placeholders() {
    const [copiedPlaceholder, setCopiedPlaceholder] = useState<string | null>(null)

    const placeholders = templatePlaceholders.map((placeholder) => ({
        ...placeholder,
        image: placeholderImages[placeholder.key],
    }));

    const handleCopyPlaceholder = (key: string) => {
        navigator.clipboard.writeText(key);
        setCopiedPlaceholder(key);
        setTimeout(() => setCopiedPlaceholder(null), 2000);
    }

    return (
        <div className="w-full max-w-md mx-auto bg-white rounded-xl shadow-md">
            <div className="px-6 py-4 bg-blue-100 border-b border-blue-200 rounded-t-xl">
                <h2 className="text-xl font-semibold text-blue-800">Placeholders</h2>
            </div>
            <div className="p-6 space-y-6">
                {placeholders.map(({ key, description, image }) => (
                    <div key={key} className="flex flex-col space-y-2">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                                <p className="font-mono text-sm text-gray-700">{key}</p>
                                {image && (
                                    <div className="relative group">
                                        <div
                                            className="text-blue-500 hover:text-blue-700 cursor-help"
                                            aria-label="Show image tooltip"
                                        >
                                            <HelpCircle size={16} />
                                        </div>
                                        {/* Tooltip */}
                                        <div className="absolute left-1/2 -translate-x-1/2 top-10 z-20 hidden group-hover:flex flex-col w-72 p-2 bg-white rounded-md shadow-lg">
                                            <img
                                                src={image}
                                                alt={description}
                                                className="w-full h-auto rounded"
                                            />
                                            <p className="mt-2 text-xs text-gray-500">{description}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <button
                                onClick={() => handleCopyPlaceholder(key)}
                                className={`inline-flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200
                                    ${copiedPlaceholder === key
                                        ? 'bg-green-50 text-green-600 border border-green-200'
                                        : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                                    }
                                    disabled:opacity-50 disabled:cursor-not-allowed
                                    focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-500
                                `}
                            >
                                {copiedPlaceholder === key ? (
                                    <>
                                        <CheckCircle className="h-4 w-4 mr-1.5" />
                                        Copied!
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-4 w-4 mr-1.5" />
                                        Copy
                                    </>
                                )}
                            </button>
                        </div>
                        <p className="text-xs text-gray-500">{description}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}