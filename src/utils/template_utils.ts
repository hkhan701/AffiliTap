import { LinkType } from '@/utils/utils';
export interface Template {
    id: string;
    name: string;
    content: string;
    titleWordLimit: number;
    trackingId: string;
    isDefault: boolean;
    linkType: LinkType;
}

export interface PlaceholderDefinition {
    key: string;
    label: string;
    description: string;
    bgColor: string;
    borderColor: string;
    textColor: string;
}

export const templatePlaceholders: PlaceholderDefinition[] = [
    { key: '{product_name}', label: 'Product Name', description: 'Product name', bgColor: 'bg-green-50', borderColor: 'border-green-300', textColor: 'text-green-700' },
    { key: '{current_price}', label: 'Current Price', description: 'Price without coupons or promo codes', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{list_price}', label: 'List Price', description: 'Original price of the product', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{discount_percentage}', label: 'Discount Percentage', description: 'Discount percentage', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{coupon_$}', label: 'Coupon ($)', description: 'Coupon dollar amount off', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{coupon_%}', label: 'Coupon (%)', description: 'Coupon percentage off', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{dynamic_coupon}', label: 'Dynamic Coupon', description: 'Dynamic coupon populates either {coupon_$} or {coupon_%} based on what exists', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{promo_code}', label: 'Promo Code', description: 'Promo code (e.g., "HJY10OPF")', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{promo_code_%}', label: 'Promo Code (%)', description: 'Percentage off of the promo code', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{checkout_discount_$}', label: 'Checkout Discount ($)', description: 'Discount amount applied automatically at checkout', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{checkout_discount_%}', label: 'Checkout Discount (%)', description: 'Discount percentage off applied automatically at checkout', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{dynamic_checkout_discount}', label: 'Dynamic Checkout Discount', description: 'Dynamic checkout discount populates either {checkout_discount_$} or {checkout_discount_%} based on what exists', bgColor: 'bg-blue-50', borderColor: 'border-blue-300', textColor: 'text-blue-700' },
    { key: '{final_price}', label: 'Final Price', description: 'Price calculated after coupons and promo codes', bgColor: 'bg-gray-50', borderColor: 'border-gray-300', textColor: 'text-gray-700' },
    { key: '{rating}', label: 'Rating', description: 'Rating of the product out of 5 stars', bgColor: 'bg-amber-50', borderColor: 'border-amber-300', textColor: 'text-amber-700' },
    { key: '{amz_link}', label: 'Affiliate Link', description: 'Your Amazon affiliate link for the product (based on your link type setting)', bgColor: 'bg-red-50', borderColor: 'border-red-300', textColor: 'text-red-700' },
];

export const defaultPrompts = {
  'Promo Code': `🔥 Hot Deal Alert 🔥
{product_name}
Use code {promo_code} at checkout
{promo_code_%}% OFF - Now only {final_price}
Reg: {list_price}

#ad
{amz_link}`,

  'Price Drop': `📉 Price Drop Alert 📉
{product_name}
Was: {list_price} -> Now: {final_price}
You save {discount_percentage}% 💸

Hurry before the price goes back up!
#ad
{amz_link}`,

  'Clip Coupon': `🎉 Limited Time Offer 🎉
Only {final_price}!
{product_name}

Save an extra {dynamic_coupon} with clip-on coupon

#ad
{amz_link}`,

  'Checkout Discount': `💰 Extra Savings at Checkout 💰
{product_name}
Just {final_price} after {checkout_discount_%}% OFF at checkout
Reg Price: {list_price}

Discount auto-applies in cart – No code needed
#ad
{amz_link}`,

  'Custom Instructions': `After the main deal information and link, always add a personalized engaging question that relates to the product category along with a related emoji. 
Examples:
Gaming keyboard: Ready to level up your gaming setup? 🎮
Kitchen appliances: Ready to become a master chef in your own kitchen? 👩‍🍳
Fitness equipment: Ready to crush your fitness goals? 💪
Beauty products: Ready to glow up your skincare routine? ✨

Rewrite long product titles into short, concise titles of 3 to 6 words. Do not add extra explanation or formatting.`
};