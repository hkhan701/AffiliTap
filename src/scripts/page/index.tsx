import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useRef, useState } from 'react';

import { browserStorage } from "@/utils/browserStorage";
import { getTrackingIds, type LinkType } from "@/utils/utils";
import {
  INITIAL_LINK_AUTH_STATUSES,
  LINK_SERVICES,
  checkAllLinkServicesAuth,
  type LinkAuthStatus,
} from "@/utils/linkServices";

import ConfirmModal from '../../components/confirmModal';
import Dropdown, { type DropdownOption } from '../../components/dropdown';
import Footer from "../../components/footer";
import InfoPopup from '../../components/infoPopup';
import LinkStatusBadge from "../../components/linkStatusBadge";
import Placeholders from "../../components/placeholders";
import TemplateBackupControls from "@/components/templateBackupControls";

import {
  ExternalLink,
  FileText,
  Globe,
  Link,
  PencilLine,
  Plus,
  Save,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Type,
} from 'lucide-react';
// @ts-ignore
import logo from 'src/assets/images/logo.svg'
// @ts-ignore -- CSS is bundled at runtime and has no TypeScript module declaration.
import "../../globals.css"
import LinkTypeNotice from "./linktype-notice";
import { Template } from "@/utils/template_utils";
import PromptEditor from "./prompt-editor";
import FacebookGroupInvitationCard from "@/components/facebookGroupInvitationCard";

interface TrackingIdOption {
  id: string;
  country: string;
}

export default function Page() {
  const [trackingIds, setTrackingIds] = useState<TrackingIdOption[]>([])
  const [linkStatuses, setLinkStatuses] = useState<Record<LinkType, LinkAuthStatus>>(
    INITIAL_LINK_AUTH_STATUSES
  )
  const [isRefreshingStatuses, setIsRefreshingStatuses] = useState(false)
  const lastCheckAtRef = useRef(0)
  const defaultContent = '🎉 Limited Time Offer! 🎉\n{product_name}\n\n{if:discount_percentage}{discount_percentage}% OFF!{/if}\n{if:coupon_$}Save an extra ${coupon_$} with clip on coupon{/if}\n#ad\n{amz_link}'
  const defaultTemplate = {
    id: "default",
    name: 'Default Template',
    content: defaultContent,
    titleWordLimit: 10,
    trackingId: trackingIds[0]?.id || '',
    isDefault: true,
    linkType: 'amazon',
  }

  const [templates, setTemplates] = useState([defaultTemplate] as Template[])
  const [activeTemplateId, setActiveTemplateId] = useState(defaultTemplate.id)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [hasChanges, setHasChanges] = useState(false)
  const [activeTab, setActiveTab] = useState<'templates' | 'prompts'>('templates')

  const [isPopupOpen, setIsPopupOpen] = useState(false)
  const [popupMessage, setPopupMessage] = useState("")
  const [popupType, setPopupType] = useState<'success' | 'error'>('success')
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  const activeTemplate = templates.find(t => t.id === activeTemplateId) || defaultTemplate

  const handleClosePopup = () => setIsPopupOpen(false)

  const handleAddTemplate = () => {
    if (newTemplateName.trim()) {
      const id = Date.now().toString(36) + Math.random().toString(36).substring(2)
      const newTemplate = {
        id,
        name: newTemplateName,
        content: '',
        titleWordLimit: 10,
        trackingId: trackingIds[0]?.id || '',
        isDefault: false,
        linkType: 'amazon'
      } as Template;
      setTemplates([...templates, newTemplate])
      setActiveTemplateId(newTemplate.id)
      setNewTemplateName('')
      setHasChanges(true)
    }
  }

  const handleConfirmDeleteTemplate = () => {
    setIsConfirmModalOpen(false)
    const updatedTemplates = templates.filter(template => template.id !== activeTemplateId)
    if (updatedTemplates.length === 0) {
      setPopupMessage("Cannot delete the last template")
      setPopupType('error')
      setIsPopupOpen(true)
      return
    }

    // If deleting the default template, set the first remaining template as default
    if (activeTemplate.isDefault && updatedTemplates.length > 0) {
      updatedTemplates[0].isDefault = true
    }

    try {
      browserStorage.set('templates', updatedTemplates)
      setTemplates(updatedTemplates)
      setActiveTemplateId(updatedTemplates[0].id)
    } catch {
      setPopupMessage("Error deleting templates")
      setPopupType('error')
    }
  }

  const handleSaveTemplate = () => {
    const updatedTemplates = templates.map(template =>
      template.id === activeTemplateId ? activeTemplate : template
    )

    try {
      browserStorage.set('templates', updatedTemplates)
      setTemplates(updatedTemplates as Template[])
      setPopupMessage("Template saved successfully")
      setPopupType('success')
      setHasChanges(false)
    } catch {
      setPopupMessage("Error saving templates")
      setPopupType('error')
    }
    setIsPopupOpen(true)
  }

  const updateActiveTemplate = (updates: Partial<Template>) => {
    setTemplates(templates.map(template =>
      template.id === activeTemplateId
        ? { ...template, ...updates }
        : template
    ))
    setHasChanges(true)
  }

  const fetchTemplates = async () => {
    const storedTemplates = await browserStorage.get<Template[] | string>('templates')
    if (storedTemplates) {
      const templatesData: Template[] = typeof storedTemplates === 'string'
        ? JSON.parse(storedTemplates)
        : storedTemplates
      const currentDefaultTemplateId =
        templatesData.find((template) => template?.isDefault)?.id ?? templatesData[0]?.id
      const previousDefaultContents = new Set([
        '🎉 Limited Time Offer! 🎉\n{product_name}\n\n{discount_percentage} OFF!\nSave an extra ${coupon_$} with clip on coupon\n#ad\n{amz_link}',
        '🎉 Limited Time Offer! 🎉\n{product_name}\n\n{discount_percentage}% OFF!\nSave an extra ${coupon_$} with clip on coupon\n#ad\n{amz_link}',
      ])
      // Ensure all templates have a linkType (default to 'amazon' for backward compatibility)
      const updatedTemplates = templatesData.map(template => ({
        ...template,
        linkType: template.linkType || 'amazon',
        content:
          template.id === currentDefaultTemplateId && previousDefaultContents.has(template.content)
            ? defaultContent
            : template.content,
      }));
      setTemplates(updatedTemplates)

      // Save the updated templates back to storage
      await browserStorage.set('templates', updatedTemplates);

      const defaultTemplate = updatedTemplates.find(t => t?.isDefault) || updatedTemplates[0]
      if (defaultTemplate) {
        setActiveTemplateId(defaultTemplate.id)
      }
    }
  }

  const handleSetDefaultTemplate = () => {
    const updatedTemplates = templates.map(template => ({
      ...template,
      isDefault: template.id === activeTemplateId
    }))

    try {
      browserStorage.set('templates', updatedTemplates)
      setTemplates(updatedTemplates)
      setPopupMessage("Default template updated successfully")
      setPopupType('success')
      setIsPopupOpen(true)
    } catch {
      setPopupMessage("Error updating default template")
      setPopupType('error')
      setIsPopupOpen(true)
    }
  }

  const handleImportTemplates = async (importedTemplates: Template[]) => {
    await browserStorage.set('templates', importedTemplates);
    setTemplates(importedTemplates);
    setActiveTemplateId(
      importedTemplates.find((template) => template.isDefault)?.id ??
        importedTemplates[0].id
    );
    setHasChanges(false);
  };

  const refreshLinkStatuses = useCallback(async (knownTrackingIds?: TrackingIdOption[]) => {
    setIsRefreshingStatuses(true)
    lastCheckAtRef.current = Date.now()
    try {
      const ids =
        knownTrackingIds ??
        (await getTrackingIds()).map(({ id, country }) => ({
          id: String(id),
          country,
        }))
      if (!knownTrackingIds) {
        setTrackingIds(ids)
      }
      const statuses = await checkAllLinkServicesAuth(ids.length, ids[0])
      setLinkStatuses(statuses)
    } finally {
      setIsRefreshingStatuses(false)
    }
  }, [])

  useEffect(() => {
    fetchTemplates()
    refreshLinkStatuses()
  }, [refreshLinkStatuses])

  useEffect(() => {
    const handleFocus = () => {
      // Re-check automatically when returning from logging in on another tab
      if (Date.now() - lastCheckAtRef.current > 3000) {
        refreshLinkStatuses()
      }
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [refreshLinkStatuses])

  const templateDropdownOptions: DropdownOption[] = templates.map((template) => ({
    value: template.id,
    label: template.name,
    badge: template.isDefault ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
        Default
      </span>
    ) : undefined,
  }))

  const trackingDropdownOptions: DropdownOption[] = trackingIds.map(({ id, country }) => ({
    value: id,
    label: id,
    badge: (
      <span className="inline-flex items-center rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600">
        {country}
      </span>
    ),
  }))

  const activeLinkType = (activeTemplate.linkType || 'amazon') as LinkType

  const linkTypeDropdownOptions: DropdownOption[] = LINK_SERVICES.map((service) => {
    const status = linkStatuses[service.id] || { state: 'unverified' as const }
    return {
      value: service.id,
      label: service.label,
      badge: <LinkStatusBadge state={status.state} />,
      action:
        status.state === 'logged_out' ? (
          <a
            href={service.loginUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 transition-colors"
          >
            Log in
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        ) : undefined,
    }
  })

  return (
    <div className="min-h-screen flex flex-col bg-gray-100 relative">
      <div
        className="absolute inset-0 opacity-[0.50] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(#3B82F6 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
          filter: 'blur(1px)',
        }}
      ></div>

      {/* Header */}
      <header className="bg-blue-100 shadow-md z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center gap-4">
          <div className="flex items-center">
            <div className="p-1 border-b border-gray-200">
              <a href="https://affilitap.vercel.app" target="_blank" rel="noopener noreferrer">
                <img src={logo} alt="logo" width={200} className="transform transition-transform duration-300 hover:scale-105" />
              </a>
            </div>
          </div>

          <TemplateBackupControls templates={templates} onImport={handleImportTemplates} />
        </div>

      </header>

      <main className="flex-grow container mx-auto px-4 py-8 relative z-10">
        <div className="flex items-stretch gap-6 mb-6">
          <div className="flex-1">
            {/* <FacebookGroupInvitationCard /> */}
            {/* <DealsPromotionCard /> */}
          </div>
          <div className="flex-1">

          </div>
        </div>

        <div className="relative bg-white rounded-lg shadow-sm border border-gray-200 p-6">

          {/* Tab Navigation */}
          <div className="flex border-b border-gray-200 mb-6">
            <button
              onClick={() => setActiveTab('templates')}
              className={`px-6 py-3 font-medium text-sm transition-all duration-200 border-b-2 ${activeTab === 'templates'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
            >
              <div className="flex items-center gap-2">
                <FileText size={18} />
                Templates
              </div>
            </button>
            <button
              onClick={() => setActiveTab('prompts')}
              className={`px-6 py-3 font-medium text-sm transition-all duration-200 border-b-2 ${activeTab === 'prompts'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
            >
              <div className="flex items-center gap-2">
                <Sparkles size={18} />
                AI Post Generator
              </div>
            </button>
          </div>

          {/* Templates Tab Content */}
          {activeTab === 'templates' && (
            <>
              {/* Edit Template Header */}
              <div className="bg-gradient-to-r from-blue-50 to-blue-100 rounded-xl shadow-sm border border-blue-200">
                <div className="px-6 py-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    {/* Header with Edit Icon */}
                    <div className="flex items-center text-blue-800">
                      <PencilLine size={20} className="mr-2" />
                      <h2 className="text-lg font-semibold">Edit Template</h2>
                      {hasChanges && (
                        <span className="ml-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-orange-100 text-orange-700 text-xs font-semibold rounded-full border border-orange-200">
                          <div className="w-2 h-2 bg-orange-500 rounded-full animate-pulse"></div>
                          Unsaved Changes
                        </span>
                      )}
                    </div>

                    {/* Template Selector Dropdown */}
                    <div className="flex-1 min-w-0 max-w-xl">
                      <Dropdown
                        fullWidth
                        ariaLabel="Select template to edit"
                        value={activeTemplateId}
                        placeholder="Select a template"
                        onChange={(value) => setActiveTemplateId(value)}
                        options={templateDropdownOptions}
                        triggerClassName="px-4 py-2.5 bg-white border border-blue-200 rounded-lg shadow-sm text-sm font-medium text-gray-900 hover:border-blue-300"
                        chevronClassName="ml-2 h-4 w-4 text-gray-500"
                        optionClassName="text-sm py-2.5 px-3"
                      />
                    </div>

                    {/* Set Default Button */}
                    <button
                      onClick={handleSetDefaultTemplate}
                      disabled={activeTemplate?.isDefault}
                      className={`group min-w-[160px] px-4 py-2.5 rounded-lg font-medium
                      focus:outline-none focus:ring-2 focus:ring-offset-2 
                      transition-all duration-200 flex items-center justify-center
                      ${!activeTemplate?.isDefault
                          ? 'bg-amber-500 hover:bg-amber-600 text-white focus:ring-amber-500'
                          : activeTemplate?.isDefault
                            ? 'bg-amber-100 text-amber-700 cursor-default'
                            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        }`}
                    >
                      <Star
                        size={18}
                        className={`mr-2 ${activeTemplate?.isDefault
                          ? 'fill-amber-500'
                          : 'group-hover:fill-white transition-colors duration-200'
                          }`}
                      />
                      {activeTemplate?.isDefault ? 'Default Template' : 'Set as Default'}
                    </button>
                  </div>
                </div>
              </div>


              {/* Add New Template Header */}
              <div className="flex items-center space-x-4 pb-6 pt-4">
                <div className="flex-1 max-w-md">
                  <div className="relative">
                    <input
                      type="text"
                      value={newTemplateName}
                      onChange={(e) => setNewTemplateName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddTemplate()}
                      placeholder="Enter new template name..."
                      className="w-full pl-4 pr-10 py-2.5 border border-gray-200 rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 disabled:text-gray-500 transition-all placeholder:text-gray-400"
                    />
                    <button
                      onClick={handleAddTemplate}
                      disabled={!newTemplateName.trim()}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md bg-blue-500 text-white hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors group"
                    >
                      <Plus size={18} className="transition-transform duration-200 group-hover:rotate-90" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Main Content Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                {/* Left Column - Main Form */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Template Name */}
                  <div className="space-y-2">
                    <label className="flex items-center text-sm font-medium text-gray-700">
                      <FileText size={16} className="mr-2" />
                      Template Name
                    </label>
                    <input
                      type="text"
                      value={activeTemplate.name}
                      onChange={(e) => updateActiveTemplate({ name: e.target.value })}
                      className="w-full p-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 transition-all"
                    />
                  </div>

                  {/* Template Content */}
                  <div className="space-y-2">
                    <label className="flex items-center text-sm font-medium text-gray-700">
                      <Type size={16} className="mr-2" />
                      Template Content
                    </label>
                    <textarea
                      value={activeTemplate.content}
                      onChange={(e) => updateActiveTemplate({ content: e.target.value })}
                      placeholder={defaultContent}
                      className="w-full min-h-64 p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm disabled:bg-gray-50 transition-all resize-none"
                    />
                  </div>

                  {/* Settings Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Tracking ID */}
                    <div className="space-y-2">
                      <label className="flex items-center text-sm font-medium text-gray-700">
                        <Globe size={16} className="mr-2" />
                        Tracking ID
                      </label>
                      <Dropdown
                        fullWidth
                        ariaLabel="Tracking ID"
                        value={activeTemplate.trackingId}
                        placeholder={
                          isRefreshingStatuses && trackingIds.length === 0
                            ? 'Loading tracking IDs...'
                            : 'No tracking IDs found'
                        }
                        onChange={(value) => updateActiveTemplate({ trackingId: value })}
                        options={trackingDropdownOptions}
                        triggerClassName="p-2.5 px-3 border border-gray-200 rounded-lg bg-white text-sm text-gray-900 hover:border-blue-300"
                        chevronClassName="ml-2 h-4 w-4 text-gray-500"
                        optionClassName="text-sm py-2 px-3"
                      />
                      <p className="text-xs text-gray-500 mt-1">Country codes are shown next to each tracking ID</p>
                    </div>

                    {/* Word Limit */}
                    <div className="space-y-2">
                      <label className="flex items-center text-sm font-medium text-gray-700">
                        <Tag size={16} className="mr-2" />
                        Title Word Limit
                      </label>
                      <input
                        type="number"
                        value={activeTemplate.titleWordLimit}
                        onChange={(e) => updateActiveTemplate({ titleWordLimit: parseInt(e.target.value, 10) || 0 })}
                        className="w-full p-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-50 transition-all"
                      />
                      <p className="text-xs text-gray-500 mt-1">The maximum number of words in the product title</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="flex items-center text-sm font-medium text-gray-700">
                        <Link size={16} className="mr-2" />
                        Link Generation Type
                      </label>
                      <Dropdown
                        fullWidth
                        ariaLabel="Link Generation Type"
                        value={activeLinkType}
                        onChange={(value) => updateActiveTemplate({ linkType: value as LinkType })}
                        options={linkTypeDropdownOptions}
                        triggerClassName="p-2.5 px-3 border border-gray-200 rounded-lg bg-white text-sm font-medium text-gray-900 hover:border-blue-300"
                        chevronClassName="ml-2 h-4 w-4 text-gray-500"
                        optionClassName="text-sm py-2.5 px-3"
                      />
                      <p className="text-xs text-gray-500 mt-1">Choose how affiliate links will be generated for this template</p>
                    </div>

                    {/* Login Status Notice */}
                    <LinkTypeNotice
                      linkType={activeLinkType}
                      status={linkStatuses[activeLinkType] || { state: 'unverified' }}
                      onRefresh={() => refreshLinkStatuses()}
                      isRefreshing={isRefreshingStatuses}
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center space-x-4 pt-4">
                    <button
                      onClick={handleSaveTemplate}
                      disabled={!hasChanges}
                      className={`flex items-center space-x-2 px-4 py-3 border rounded-lg transition-all duration-200 font-medium ${hasChanges
                        ? 'bg-green-50 border-green-300 hover:bg-green-100 text-green-800'
                        : 'bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed'
                        }`}
                    >
                      <Save className={`h-5 w-5 ${hasChanges ? 'text-green-500' : 'text-gray-400'}`} />
                      <span>Save Changes</span>
                      {hasChanges && <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>}
                    </button>

                    <button
                      onClick={() => setIsConfirmModalOpen(true)}
                      className="flex items-center space-x-2 px-4 py-3 bg-red-50 border border-red-300 hover:bg-red-100 text-red-800 rounded-lg transition-all duration-200 font-medium"
                    >
                      <Trash2 className="h-5 w-5 text-red-500" />
                      <span>Delete Template</span>
                    </button>
                  </div>
                </div>

                {/* Right Column - Placeholders */}
                <div className="lg:col-span-1">
                  <div className="sticky top-6">
                    <Placeholders />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Prompts Tab Content */}
          {activeTab === 'prompts' && (
            <PromptEditor />
          )}

        </div>
      </main>

      <InfoPopup
        isOpen={isPopupOpen}
        message={popupMessage}
        type={popupType}
        onClose={handleClosePopup}
      />
      <ConfirmModal
        isOpen={isConfirmModalOpen}
        title="Confirm Deletion"
        message="Are you sure you want to delete this template?"
        onConfirm={handleConfirmDeleteTemplate}
        onCancel={() => setIsConfirmModalOpen(false)}
      />
      <Footer />
    </div>
  )
}

createRoot(document.getElementById("root")!).render(<Page />)