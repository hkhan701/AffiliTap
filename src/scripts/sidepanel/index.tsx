import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { browser } from "webextension-polyfill-ts";
import { handleAddTemplate, getLinkByType, getTrackingIds, shortenProductName, convertJpgToPng, getAiGeneratedTitle, getAiGeneratedPost, updateCopied, LinkType } from "@/utils/utils";
import { Template } from "@/utils/template_utils";
import { browserStorage } from "@/utils/browserStorage";
import { Plus, Hash, CheckCircle, Copy, AlertCircle, Sparkles, Link } from 'lucide-react';
// @ts-ignore
import logo from 'src/assets/images/logo.svg';

import InfoPopup from '@/components/infoPopup';
import HelpCard from "@/components/helpCard";
import ProductImageCard from "@/components/productImageCard";
import Dropdown from "@/components/dropdown";

// @ts-ignore -- CSS is loaded by the extension bundler, not TypeScript.
import "../../globals.css";

const LINK_TYPE_OPTIONS: { value: LinkType; label: string }[] = [
    { value: 'amazon', label: 'Amazon' },
    { value: 'posttap', label: 'PostTap' },
    { value: 'joylink', label: 'JoyLink' },
    { value: 'geniuslink', label: 'GeniusLink' },
    { value: 'linktwin', label: 'LinkTwin' },
];

export default function SidePanel() {
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [popupMessage, setPopupMessage] = useState("");
    const [popupType, setPopupType] = useState<'success' | 'error'>('success');
    const [productData, setProductData] = useState<any | null>(null);
    const [copied, setCopied] = useState(false)
    const [imageCopied, setImageCopied] = useState(false);
    const [templates, setTemplates] = useState<Template[]>([]);
    const [selectedTemplate, setSelectedTemplate] = useState<string>("");
    const [trackingIds, setTrackingIds] = useState<{ id: string; country: string }[]>([]);
    const [shortTitleCache, setShortTitleCache] = useState<{ productName: string; title: string } | null>(null);
    const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
    const [isGeneratingPost, setIsGeneratingPost] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [remainingUsage, setRemainingUsage] = useState<number | null>(null);
    const [previewText, setPreviewText] = useState<string>("");
    const [showCommissionTooltip, setShowCommissionTooltip] = useState(false);
    const [isLoadingPreview, setIsLoadingPreview] = useState(false);
    const cachedShortTitle =
        shortTitleCache && shortTitleCache.productName === productData?.product_name
            ? shortTitleCache.title
            : undefined;

    const handleClosePopup = () => setIsPopupOpen(false);

    const fetchTemplates = async () => {
        const storedTemplates = await browserStorage.get<Template[] | string>('templates');
        if (storedTemplates) {
            const templatesData: Template[] = typeof storedTemplates === 'string'
                ? JSON.parse(storedTemplates)
                : storedTemplates;
            // Ensure all templates have a linkType (default to 'amazon' for backward compatibility)
            const updatedTemplates = templatesData.map(template => ({
                ...template,
                linkType: template.linkType || 'amazon'
            }));
            setTemplates(updatedTemplates);

            // Save the updated templates back to storage
            await browserStorage.set('templates', updatedTemplates);

            const defaultTemplate = updatedTemplates.find(t => t.isDefault) || updatedTemplates[0];
            if (defaultTemplate) {
                setSelectedTemplate(defaultTemplate.id);
            }
        }
    };

    const handleTemplateChange = (templateId: string) => {
        setSelectedTemplate(templateId);
    };

    const handleTemplateFieldChange = async (updates: Partial<Pick<Template, 'trackingId' | 'linkType'>>) => {
        const updatedTemplates = templates.map((template) =>
            template.id === selectedTemplate ? { ...template, ...updates } : template
        );
        setTemplates(updatedTemplates);
        await browserStorage.set('templates', updatedTemplates);
    };

    const fetchProductData = async () => {
        const tabs = await browser.tabs.query({ active: true, currentWindow: true });
        const activeTab = tabs[0];

        if (activeTab?.id) {
            try {
                // Send a message to the content script to get product data
                const response = await browser.tabs.sendMessage(activeTab.id, { action: "REQUEST_PRODUCT_DATA" });
                if (browser.runtime.lastError) {
                    // console.log("Failed to fetch product data:", browser.runtime.lastError);
                } else {
                    setProductData(response.data);
                }
            } catch (error) {
                // console.log("Error fetching product data:", error);
            }
        }
    };

    const handleProductDataUpdate = ({ action, data }: { action: string; data: any; }) => {
        if (action === "UPDATE_PRODUCT_DATA") {
            setProductData(data);
        }
    };

    useEffect(() => {
        fetchProductData();
        fetchTemplates();
        getTrackingIds().then((ids) => {
            setTrackingIds(ids.map(({ id, country }) => ({ id: String(id), country })));
        });

        // Listen for product data updates from the background script
        browser.runtime.onMessage.addListener(handleProductDataUpdate);
        return () => {
            browser.runtime.onMessage.removeListener(handleProductDataUpdate);
        };
    }, []);

    const copyToClipboard = async (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        await updateCopied();
    };

    // This effect will update the preview text whenever product data, the selected template, or templates change
    useEffect(() => {
        if (templates.length > 0) {
            setIsLoadingPreview(true);
            const selectedTemplateContent = templates.find(t => t.id === selectedTemplate)?.content || "";
            generatePreviewText(selectedTemplateContent, cachedShortTitle).then((previewText) => {
                setPreviewText(previewText);
                setIsLoadingPreview(false);
            });
        }
    }, [productData, selectedTemplate, templates, cachedShortTitle]);

    function processTemplate(template: string, replacements: { [key: string]: string | undefined }): string {
        // Function to handle {if:key}...{/if} blocks
        function processConditionals(template: string): string {
            const lines = template.split("\n");
            const processedLines = lines.map((line) => {
                // Find all conditionals in the line
                const conditionalRegex = /{if:([^}]+)}(.*?){\/if}/g;
                let match;
                let newLine = line;
                let hasContent = false;

                while ((match = conditionalRegex.exec(line)) !== null) {
                    const [fullMatch, key, content] = match;
                    if (replacements[key]) {
                        // Replace the conditional with its content
                        newLine = newLine.replace(fullMatch, content.trim());
                        hasContent = true;
                    } else {
                        // Remove the entire conditional
                        newLine = newLine.replace(fullMatch, "");
                    }
                }
                // If the line had conditionals and is now empty, return null to remove it
                return line.includes("{if:") && !hasContent ? null : newLine;
            });

            // Filter out null lines and join the result
            return processedLines.filter((line) => line !== null).join("\n");
        }

        // First, process the conditionals
        let processedTemplate = processConditionals(template);

        // Then, replace the remaining placeholders with the actual data
        processedTemplate = processedTemplate.replace(
            /{([^}]+)}/g,
            (_, key) => replacements[key] || _
        );

        // Remove any triple (or more) newlines that might have been created
        processedTemplate = processedTemplate.replace(/\n{3,}/g, "\n\n");

        return processedTemplate.trim();
    }

    const generatePreviewText = async (templateContent: string, overrideTitle?: string): Promise<string> => {
        if (!productData) return "No product data available. Please ensure you're on a valid product page.";

        const currentTemplate = templates.find(t => t.id === selectedTemplate);
        const tabs = await browser.tabs.query({ active: true, currentWindow: true });
        const currentUrl = tabs[0]?.url || '';
        const amz_link = await getLinkByType(currentUrl, currentTemplate?.linkType || 'amazon', currentTemplate?.trackingId);
        const limitedTitle = overrideTitle ? overrideTitle : shortenProductName(productData.product_name, currentTemplate?.titleWordLimit);

        // Define placeholder replacements
        const replacements: { [key: string]: string | undefined } = {
            product_name: limitedTitle,
            current_price: productData.current_price,
            list_price: productData.list_price,
            discount_percentage: productData.percent_off_list_price,
            rating: productData.rating,
            amz_link: amz_link,
        };

        Object.assign(replacements, {
            "coupon_\x24": productData.coupon_amount,
            "coupon_%": productData.coupon_percent,
            dynamic_coupon: productData.dynamic_coupon,
            promo_code: productData.promo_code,
            "promo_code_%": productData.promo_code_percent_off,
            "checkout_discount_\x24": productData.checkout_discount_amount,
            "checkout_discount_%": productData.checkout_discount_percent,
            "dynamic_checkout_discount": productData.dynamic_checkout_discount,
            final_price: productData.final_price,
        });

        let preview = processTemplate(templateContent, replacements);

        // Replace coupon placeholder since it's a special case
        preview = preview.replace(/{coupon_\x24}/g, productData.coupon_amount || "")
            .replace(/{checkout_discount\x24}/g, productData.checkout_discount_amount || "")

        preview = preview
            .replace(/{product_name}/g, limitedTitle || "")
            .replace(/{current_price}/g, productData.current_price || "")
            .replace(/{list_price}/g, productData.list_price || "")
            .replace(/{discount_percentage}/g, productData.percent_off_list_price || "")
            .replace(/{rating}/g, productData.rating || "")
            .replace(/{amz_link}/g, amz_link || "")
            .replace(/{coupon_\x24}/g, productData.coupon_amount || "")
            .replace(/{coupon_%}/g, productData.coupon_percent || "")
            .replace(/{dynamic_coupon}/g, productData.dynamic_coupon || "")
            .replace(/{promo_code}/g, productData.promo_code || "")
            .replace(/{promo_code_%}/g, productData.promo_code_percent_off || "")
            .replace(/{checkout_discount_\x24}/g, productData.checkout_discount_amount || "")
            .replace(/{checkout_discount_%}/g, productData.checkout_discount_percent || "")
            .replace(/{dynamic_checkout_discount}/g, productData.dynamic_checkout_discount || "")
            .replace(/{final_price}/g, productData.final_price || "");

        return preview;
    };

    const copyImageToClipboard = async (imageUrl: string) => {
        try {
            const image = await convertJpgToPng(imageUrl);
            const response = await fetch(image);
            const blob = await response.blob();
            await navigator.clipboard.write([
                new ClipboardItem({
                    [blob.type]: blob
                })
            ]);
            setImageCopied(true);
            setTimeout(() => setImageCopied(false), 2000);
        } catch (error) {
            setPopupMessage("Failed to copy image. Please try again.");
            setPopupType('error');
            setIsPopupOpen(true);
        }
    };

    const handleAiReplaceTitle = async () => {
        if (!productData?.product_name) return;

        setIsGeneratingTitle(true);
        setAiError(null);

        try {
            const result = await getAiGeneratedTitle(productData.product_name);
            if (!result || !result.short_title) throw new Error("No title returned");

            setRemainingUsage(result.remaining);
            setShortTitleCache({
                productName: productData.product_name,
                title: result.short_title,
            });
        } catch (error) {
            setAiError(error instanceof Error ? error.message : "Failed to generate title");
        } finally {
            setIsGeneratingTitle(false);
        }
    };

    const handleAiReplacePost = async () => {
        if (!productData?.product_name) return;

        setIsGeneratingPost(true);
        setAiError(null);

        try {
            // Get the affiliate link like in generatePreviewText
            const currentTemplate = templates.find(t => t.id === selectedTemplate);
            const tabs = await browser.tabs.query({ active: true, currentWindow: true });
            const currentUrl = tabs[0]?.url || '';
            const affiliate_link = await getLinkByType(currentUrl, currentTemplate?.linkType || 'amazon', currentTemplate?.trackingId);

            // Modify product data by removing dynamic fields and adding affiliate link
            const modifiedProductData = {
                ...productData,
                affiliate_link: affiliate_link,
                // Remove dynamic fields
                dynamic_coupon: undefined,
                dynamic_checkout_discount: undefined
            };

            // Remove undefined properties to clean up the object
            const cleanedProductData = Object.fromEntries(
                Object.entries(modifiedProductData).filter(([_, value]) => value !== undefined)
            );

            const result = await getAiGeneratedPost(JSON.stringify(cleanedProductData));
            if (!result || !result.post) throw new Error("No post returned");

            setRemainingUsage(result.remaining);
            setPreviewText(result.post);
        } catch (error) {
            setAiError(error instanceof Error ? error.message : "Failed to generate post");
        } finally {
            setIsGeneratingPost(false);
        }
    };

    const selectedTemplateData = templates.find(t => t.id === selectedTemplate);
    const trackingIdOptions = Array.from(
        new Set([
            ...(selectedTemplateData?.trackingId ? [selectedTemplateData.trackingId] : []),
            ...trackingIds.map(({ id }) => id),
        ])
    );

    const commissionText = (() => {
        if (!productData?.commission_rate) return null;
        const rate = parseFloat(String(productData.commission_rate).replace('%', '')) / 100;
        const price = parseFloat(String(productData.current_price || '0').replace(/[^0-9.]/g, ''));
        if (Number.isNaN(rate) || Number.isNaN(price)) {
            return { amount: null, rate: productData.commission_rate };
        }
        return {
            amount: `$${(price * rate).toFixed(2)}`,
            rate: productData.commission_rate,
        };
    })();

    return (
        <div className="min-h-screen bg-[#e4ecfb] p-3 text-gray-900">
            <div className="mx-auto max-w-md space-y-3">
                {/* Header */}
                <header className="flex items-center justify-between gap-3 pt-0.5">
                    <a
                        href="https://affilitap.vercel.app"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center"
                    >
                        <img
                            src={logo}
                            alt="AffiliTap"
                            width={118}
                            className="h-auto w-[118px] transition-transform duration-200 hover:scale-[1.03]"
                        />
                    </a>
                    <button
                        type="button"
                        onClick={handleAddTemplate}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-100 bg-white px-3.5 py-2 text-xs font-semibold text-blue-600 shadow-sm transition-colors duration-200 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    >
                        <Plus className="h-4 w-4 shrink-0" />
                        <span>Create New Template</span>
                    </button>
                </header>

                {/* Template Selector */}
                <div>
                    <Dropdown
                        fullWidth
                        ariaLabel="Choose template"
                        value={selectedTemplate}
                        placeholder="No templates available"
                        onChange={handleTemplateChange}
                        options={templates.map((template) => ({
                            value: template.id,
                            label: `${template.name}${template.isDefault ? ' (Default)' : ''}`,
                        }))}
                        triggerClassName={`rounded-2xl border bg-white py-3 pl-4 pr-3.5 text-sm font-semibold text-gray-900 shadow-sm hover:border-blue-200 ${templates.length > 0 ? 'border-blue-100/90' : 'border-blue-100/70'
                            }`}
                        chevronClassName="ml-2 h-4 w-4 text-gray-600"
                        optionClassName="text-sm py-2.5 px-3"
                    />

                    {templates.length === 0 && (
                        <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>No templates yet. Create one to get started.</span>
                        </div>
                    )}
                </div>

                {/* Main Card */}
                <main className="w-full space-y-3.5 rounded-2xl border border-blue-100/80 bg-white p-3.5 shadow-sm">
                    {/* Product Image & Copy Image */}
                    <ProductImageCard
                        productData={productData}
                        copyImageToClipboard={copyImageToClipboard}
                        imageCopied={imageCopied}
                    />

                    {/* Tracking ID & Link Type Pills */}
                    {selectedTemplateData && (
                        <div className="flex flex-wrap items-center gap-2">
                            {trackingIdOptions.length > 0 && (
                                trackingIdOptions.length > 1 ? (
                                    <Dropdown
                                        ariaLabel="Tracking ID"
                                        value={selectedTemplateData.trackingId}
                                        placeholder="Select ID"
                                        onChange={(id) => handleTemplateFieldChange({ trackingId: id })}
                                        options={trackingIdOptions.map((id) => ({ value: id, label: id }))}
                                        leadingIcon={<Hash className="h-3.5 w-3.5 text-gray-500" />}
                                        triggerClassName="gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200/80"
                                        chevronClassName="h-3.5 w-3.5 text-gray-500"
                                        optionClassName="text-xs"
                                    />
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-gray-700">
                                        <Hash className="h-3.5 w-3.5 text-gray-500" />
                                        <span>{trackingIdOptions[0]}</span>
                                    </span>
                                )
                            )}

                            <Dropdown
                                ariaLabel="Link type"
                                value={selectedTemplateData.linkType || 'amazon'}
                                onChange={(linkType) => handleTemplateFieldChange({ linkType: linkType as LinkType })}
                                options={LINK_TYPE_OPTIONS}
                                leadingIcon={<Link className="h-3.5 w-3.5 text-blue-600" />}
                                triggerClassName="gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100/80"
                                chevronClassName="h-3.5 w-3.5 text-blue-600"
                                optionClassName="text-xs"
                            />
                        </div>
                    )}

                    {/* Post Preview */}
                    <div className="border-y-2 border-dashed border-blue-300/80 py-3.5">
                        {isLoadingPreview ? (
                            <div className="flex flex-col items-center justify-center gap-2.5 py-6">
                                <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                                <span className="text-xs text-gray-500">Loading preview...</span>
                            </div>
                        ) : (
                            <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-gray-800">
                                {previewText || "No product data available. Open an Amazon product page to preview a post."}
                            </p>
                        )}
                    </div>

                    {/* Commission Estimate */}
                    {commissionText && (
                        <div className="relative flex items-center justify-between gap-2 rounded-xl border border-blue-100/70 bg-[#f2f6fc] px-3.5 py-2.5">
                            <p className="text-xs text-gray-700">
                                Commission:{' '}
                                {commissionText.amount ? (
                                    <>
                                        <span className="font-semibold text-gray-900">{commissionText.amount} per sale</span>{' '}
                                        <span className="text-gray-500">({commissionText.rate}, estimate)</span>
                                    </>
                                ) : (
                                    <span className="font-semibold text-gray-900">{commissionText.rate} (estimate)</span>
                                )}
                            </p>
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
                                    className="flex items-center text-gray-400 transition-colors hover:text-gray-600 focus:outline-none"
                                >
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <circle cx="12" cy="12" r="10" strokeWidth="1.8" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M12 16v-4m0-4h.01" />
                                    </svg>
                                </button>
                                {showCommissionTooltip && (
                                    <div className="absolute bottom-full right-0 z-50 mb-2 w-56 rounded-lg bg-gray-900 px-3 py-2 text-[11px] leading-snug text-white shadow-lg">
                                        Estimated from Amazon category data. Accuracy not guaranteed.
                                        <div className="absolute right-2 top-full -mt-1 h-2 w-2 rotate-45 bg-gray-900" />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* AI Actions */}
                    <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={handleAiReplaceTitle}
                                disabled={isGeneratingTitle || !productData}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2.5 text-xs font-semibold text-purple-700 transition-colors duration-200 hover:bg-purple-100/80 focus:outline-none focus:ring-2 focus:ring-purple-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                <span>{isGeneratingTitle ? "Shortening..." : "Shorten name"}</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleAiReplacePost}
                                disabled={isGeneratingPost || !productData}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2.5 text-xs font-semibold text-purple-700 transition-colors duration-200 hover:bg-purple-100/80 focus:outline-none focus:ring-2 focus:ring-purple-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                <span>{isGeneratingPost ? "Writing..." : "Write AI post"}</span>
                            </button>
                        </div>

                        {aiError && (
                            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                                <p className="whitespace-pre-line leading-relaxed">{aiError}</p>
                            </div>
                        )}

                        {remainingUsage !== null && (
                            <div className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-2">
                                <div className="mb-1 flex items-center justify-between text-[11px]">
                                    <span className="font-medium text-gray-600">Daily AI usage</span>
                                    <span className="text-gray-500">{remainingUsage}/100 left</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-gray-200">
                                    <div
                                        className={`h-1.5 rounded-full transition-all duration-500 ${remainingUsage > 50 ? 'bg-emerald-500' : remainingUsage > 20 ? 'bg-amber-500' : 'bg-red-500'
                                            }`}
                                        style={{ width: `${Math.min(100, Math.max(0, (remainingUsage / 100) * 100))}%` }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Primary Copy Post Button */}
                    <button
                        type="button"
                        onClick={() => copyToClipboard(previewText)}
                        disabled={!previewText || isLoadingPreview}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50 ${copied ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                            }`}
                    >
                        {copied ? (
                            <>
                                <CheckCircle className="h-4 w-4" />
                                <span>Copied!</span>
                            </>
                        ) : (
                            <>
                                <Copy className="h-4 w-4" />
                                <span>Copy post</span>
                            </>
                        )}
                    </button>
                </main>

                {/* Having trouble card */}
                <HelpCard />
            </div>

            {/* Error/Success Popup */}
            <InfoPopup
                isOpen={isPopupOpen}
                message={popupMessage}
                type={popupType}
                onClose={handleClosePopup}
            />
        </div>
    );
}

createRoot(document.getElementById("root")!).render(<SidePanel />);
