import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { browser } from "webextension-polyfill-ts";
import { handleAddTemplate, getLinkByType, getTrackingIds, shortenProductName, convertJpgToPng, getAiGeneratedTitle, getAiGeneratedPost, updateCopied, LinkType } from "@/utils/utils";
import { Template } from "@/utils/template_utils";
import { browserStorage } from "@/utils/browserStorage";
import { Plus, Hash, CheckCircle, Copy, AlertCircle, Sparkles, Link } from 'lucide-react';
import {
    INITIAL_LINK_AUTH_STATUSES,
    LINK_SERVICES,
    LINK_SERVICE_MAP,
    checkAllLinkServicesAuth,
    type LinkAuthStatus,
} from "@/utils/linkServices";
// @ts-ignore
import logo from 'src/assets/images/logo.svg';

import InfoPopup from '@/components/infoPopup';
import HelpCard from "@/components/helpCard";
import ProductImageCard from "@/components/productImageCard";
import Dropdown from "@/components/dropdown";
import HelpfulRating, {
    type HelpfulRatingSubmission,
} from "@/components/kokonutui/helpful-rating";

// @ts-ignore -- CSS is loaded by the extension bundler, not TypeScript.
import "../../assets/fonts/figtree.css";
// @ts-ignore -- CSS is loaded by the extension bundler, not TypeScript.
import "../../globals.css";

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
    const [linkStatuses, setLinkStatuses] = useState<Record<LinkType, LinkAuthStatus>>(
        INITIAL_LINK_AUTH_STATUSES
    );
    const [shortTitleCache, setShortTitleCache] = useState<{ productName: string; title: string } | null>(null);
    const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
    const [isGeneratingPost, setIsGeneratingPost] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [remainingUsage, setRemainingUsage] = useState<number | null>(null);
    const [previewText, setPreviewText] = useState<string>("");
    const [isLoadingPreview, setIsLoadingPreview] = useState(false);
    const [feedbackSubmitted, setFeedbackSubmitted] = useState<boolean | null>(null);
    const cachedShortTitle =
        shortTitleCache && shortTitleCache.productName === productData?.product_name
            ? shortTitleCache.title
            : undefined;

    const handleClosePopup = () => setIsPopupOpen(false);

    const applyStoredTemplates = (storedTemplates: Template[] | string | undefined) => {
        const templatesData: Template[] = typeof storedTemplates === 'string'
            ? JSON.parse(storedTemplates)
            : storedTemplates || [];
        const updatedTemplates = templatesData.map(template => ({
            ...template,
            linkType: template.linkType || 'amazon'
        }));

        setTemplates(updatedTemplates);
        setSelectedTemplate(current =>
            updatedTemplates.some(template => template.id === current)
                ? current
                : (updatedTemplates.find(template => template.isDefault) || updatedTemplates[0])?.id || ''
        );

        return updatedTemplates;
    };

    const fetchTemplates = async () => {
        const storedTemplates = await browserStorage.get<Template[] | string>('templates');
        if (storedTemplates) {
            const updatedTemplates = applyStoredTemplates(storedTemplates);

            // Save the updated templates back to storage
            await browserStorage.set('templates', updatedTemplates);
        } else {
            applyStoredTemplates(undefined);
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
                await browser.tabs.sendMessage(activeTab.id, { action: "REQUEST_PRODUCT_DATA" });
            } catch (error) {
                // console.log("Error fetching product data:", error);
            }
        }
    };

    const handleProductDataUpdate = async ({ action, data, tabId }: { action: string; data: any; tabId?: number }) => {
        if (action === "UPDATE_PRODUCT_DATA") {
            const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
            if (activeTab?.id === tabId) {
                setProductData(data);
            }
        }
    };

    useEffect(() => {
        // Listen before requesting data so the active tab's response is not missed.
        browser.runtime.onMessage.addListener(handleProductDataUpdate);
        const handleStorageChanged: Parameters<typeof browser.storage.onChanged.addListener>[0] =
            (changes, areaName) => {
                if (areaName === 'local' && changes.templates) {
                    applyStoredTemplates(changes.templates.newValue as Template[] | string | undefined);
                }
            };
        browser.storage.onChanged.addListener(handleStorageChanged);
        fetchProductData();
        fetchTemplates();
        browserStorage.get<boolean>("helpfulRatingSubmitted").then(
            (submitted) => setFeedbackSubmitted(submitted === true),
            () => setFeedbackSubmitted(false)
        );
        getTrackingIds().then((ids) => {
            const normalizedIds = ids.map(({ id, country }) => ({ id: String(id), country }));
            setTrackingIds(normalizedIds);
            checkAllLinkServicesAuth(normalizedIds.length, normalizedIds[0]).then(setLinkStatuses);
        });

        return () => {
            browser.runtime.onMessage.removeListener(handleProductDataUpdate);
            browser.storage.onChanged.removeListener(handleStorageChanged);
        };
    }, []);

    const copyToClipboard = async (text: string) => {
        if (!productData || !text.trim()) return;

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
        if (!productData) return "";

        const currentTemplate = templates.find(t => t.id === selectedTemplate);
        const amz_link = await getLinkByType(productData.product_url || '', currentTemplate?.linkType || 'amazon', currentTemplate?.trackingId);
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
            const affiliate_link = await getLinkByType(productData.product_url || '', currentTemplate?.linkType || 'amazon', currentTemplate?.trackingId);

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

    const submitHelpfulRating = async ({ rating, reasons, note }: HelpfulRatingSubmission) => {
        const formData = new FormData();
        formData.append("access_key", "a5a0f298-387a-46b1-ab8d-5614395cb6b8");
        formData.append("subject", `AffiliTap feedback (${rating}/5)`);
        formData.append("from_name", "AffiliTap Helpful Rating");
        formData.append("rating", `${rating}/5`);
        formData.append("reasons", reasons.length > 0 ? reasons.join(", ") : "None selected");
        formData.append("message", note.trim() || "No additional comment");
        formData.append("device", navigator.userAgent);
        formData.append("platform", navigator.platform);
        formData.append("language", navigator.language);

        const templateDetails = templates.map((template) => ({
            name: template.name,
            linkType: template.linkType || "amazon",
            content: template.content,
        }));
        const activeTemplate = templates.find((template) => template.id === selectedTemplate);
        formData.append(
            "active_template",
            activeTemplate ? `${activeTemplate.name} (${activeTemplate.linkType || "amazon"})` : "None selected"
        );
        formData.append("templates", JSON.stringify(templateDetails));

        const response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            body: formData,
        });

        let result: { success?: boolean; message?: string };
        try {
            result = await response.json();
        } catch {
            throw new Error("Feedback service returned an invalid response. Please try again.");
        }

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Feedback could not be sent. Please try again.");
        }

        await browserStorage.set("helpfulRatingSubmitted", true);
        setFeedbackSubmitted(true);
    };

    const selectedTemplateData = templates.find(t => t.id === selectedTemplate);
    const selectedLinkType = selectedTemplateData?.linkType || 'amazon';
    const trackingIdOptions = Array.from(
        new Set([
            ...(selectedTemplateData?.trackingId ? [selectedTemplateData.trackingId] : []),
            ...trackingIds.map(({ id }) => id),
        ])
    );

    const commissionText = (() => {
        if (!productData) return null;
        if (!productData.commission_rate) {
            return { amount: null, rate: "", unavailable: true };
        }

        const rate = parseFloat(String(productData.commission_rate).replace('%', '')) / 100;
        const price = parseFloat(String(productData.current_price || '0').replace(/[^0-9.]/g, ''));
        if (Number.isNaN(rate) || Number.isNaN(price)) {
            return { amount: null, rate: productData.commission_rate, unavailable: false };
        }
        return {
            amount: `$${(price * rate).toFixed(2)}`,
            rate: productData.commission_rate,
            unavailable: false,
        };
    })();
    const previewEmptyMessage = !productData
        ? "Open an Amazon product page to load product details."
        : templates.length === 0
            ? "Create a template to preview a post for this product."
            : "No text matches this template for the current product.";

    return (
        <div className="sidepanel-font min-h-screen bg-[#f4f7fb] p-3 text-slate-900">
            <div className="mx-auto max-w-md space-y-4">
                {/* Header */}
                <header className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <a
                        href="https://affilitap.vercel.app"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center"
                    >
                        <img
                            src={logo}
                            alt="AffiliTap"
                            width={108}
                            className="h-auto w-[108px]"
                        />
                    </a>
                    <button
                        type="button"
                        onClick={handleAddTemplate}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors hover:border-blue-300 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30"
                    >
                        <Plus className="h-4 w-4 shrink-0" />
                        <span>New template</span>
                    </button>
                </header>

                <main className="space-y-4">
                    <section className="space-y-2">
                        <div className="space-y-1">
                            <p className="text-xs font-medium text-slate-600">Select Template</p>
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
                                triggerClassName="min-h-11 rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-3 text-sm font-semibold text-slate-900 hover:border-blue-300"
                                chevronClassName="ml-2 h-4 w-4 text-slate-500"
                                optionClassName="text-sm py-2.5 px-3"
                            />
                        </div>

                        {templates.length === 0 && (
                            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
                                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                                <span>No templates yet. Create one to get started.</span>
                            </div>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
                            <h2 className="shrink-0 text-sm font-semibold text-slate-900">Preview</h2>
                            {selectedTemplateData && (
                                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                                    {trackingIdOptions.length > 0 && (
                                        trackingIdOptions.length > 1 ? (
                                            <Dropdown
                                                ariaLabel="Tracking ID"
                                                value={selectedTemplateData.trackingId}
                                                placeholder="Select ID"
                                                onChange={(id) => handleTemplateFieldChange({ trackingId: id })}
                                                options={trackingIdOptions.map((id) => ({ value: id, label: id }))}
                                                leadingIcon={<Hash className="h-3.5 w-3.5 text-slate-500" />}
                                                triggerClassName="max-w-[150px] gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                                                chevronClassName="h-3.5 w-3.5 text-slate-500"
                                                optionClassName="text-xs"
                                            />
                                        ) : (
                                            <span
                                                title={trackingIdOptions[0]}
                                                className="inline-flex max-w-[150px] items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                                            >
                                                <Hash className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                                                <span className="truncate">{trackingIdOptions[0]}</span>
                                            </span>
                                        )
                                    )}

                                    <Dropdown
                                        ariaLabel="Link type"
                                        value={selectedLinkType}
                                        onChange={(linkType) => handleTemplateFieldChange({ linkType: linkType as LinkType })}
                                        options={LINK_SERVICES.map((service) => ({
                                            value: service.id,
                                            label: service.shortLabel,
                                        }))}
                                        leadingIcon={<Link className="h-3.5 w-3.5 text-blue-700" />}
                                        triggerClassName="max-w-[132px] gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                                        chevronClassName="h-3.5 w-3.5 text-blue-700"
                                        optionClassName="text-xs"
                                    />
                                </div>
                            )}
                            {selectedTemplateData && linkStatuses[selectedLinkType].state === 'logged_out' && (
                                <div className="basis-full">
                                    <span
                                        role="status"
                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700"
                                    >
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                        <span>Sign-in required for {LINK_SERVICE_MAP[selectedLinkType].shortLabel} to work properly</span>
                                        <a
                                            href={LINK_SERVICE_MAP[selectedLinkType].loginUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-semibold underline underline-offset-2 hover:text-red-900"
                                        >
                                            Sign in
                                        </a>
                                    </span>
                                </div>
                            )}
                        </div>
                        <div className="min-h-[96px] bg-[#f8fafc] px-4 py-3.5">
                            {isLoadingPreview ? (
                                <div className="flex min-h-20 flex-col items-center justify-center gap-2">
                                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-700" />
                                    <span className="text-xs text-slate-500">Loading preview...</span>
                                </div>
                            ) : (
                                <p className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed ${previewText ? 'text-slate-800' : 'text-slate-500'}`}>
                                    {previewText || previewEmptyMessage}
                                </p>
                            )}
                        </div>

                        <div className="space-y-3 border-t border-slate-100 p-3">
                            <button
                                type="button"
                                onClick={() => copyToClipboard(previewText)}
                                disabled={!productData || !previewText || isLoadingPreview}
                                className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/35 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${copied ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-blue-700 hover:bg-blue-800'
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

                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={handleAiReplaceTitle}
                                    disabled={isGeneratingTitle || !productData}
                                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-2.5 py-2 text-xs font-semibold text-purple-700 transition-colors hover:border-purple-300 hover:bg-purple-100/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                                    <span>{isGeneratingTitle ? "Shortening..." : "Shorten name"}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleAiReplacePost}
                                    disabled={isGeneratingPost || !productData}
                                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-2.5 py-2 text-xs font-semibold text-purple-700 transition-colors hover:border-purple-300 hover:bg-purple-100/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/30 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-purple-700" />
                                    <span>{isGeneratingPost ? "Writing..." : "Write AI post"}</span>
                                </button>
                            </div>

                            {aiError && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                                    <p className="whitespace-pre-line leading-relaxed">{aiError}</p>
                                </div>
                            )}

                            {remainingUsage !== null && (
                                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                                        <span className="font-medium text-slate-700">Daily AI usage</span>
                                        <span className="text-slate-500">{remainingUsage}/100 left</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-slate-200">
                                        <div
                                            className={`h-1.5 rounded-full transition-all duration-500 ${remainingUsage > 50 ? 'bg-emerald-600' : remainingUsage > 20 ? 'bg-amber-500' : 'bg-red-600'
                                                }`}
                                            style={{ width: `${Math.min(100, Math.max(0, (remainingUsage / 100) * 100))}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>

                    <ProductImageCard
                        productData={productData}
                        copyImageToClipboard={copyImageToClipboard}
                        imageCopied={imageCopied}
                        commissionText={commissionText}
                    />
                </main>

                {/* Having trouble card */}
                <HelpCard />
                {feedbackSubmitted !== null && (
                    <HelpfulRating
                        question="How helpful is AffiliTap?"
                        submitted={feedbackSubmitted}
                        onSubmit={submitHelpfulRating}
                    />
                )}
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
