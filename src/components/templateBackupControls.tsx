import { type ChangeEvent, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

import ConfirmModal from './confirmModal';
import InfoPopup from './infoPopup';
import { LINK_SERVICES } from '@/utils/linkServices';
import { type LinkType } from '@/utils/utils';
import { type Template } from '@/utils/template_utils';

interface TemplateBackupControlsProps {
  templates: Template[];
  onImport: (templates: Template[]) => Promise<void>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isLinkType = (value: unknown): value is LinkType =>
  typeof value === 'string' && LINK_SERVICES.some((service) => service.id === value);

const parseTemplateBackup = (value: unknown): Template[] => {
  const source = Array.isArray(value) ? value : isRecord(value) ? value.templates : null;
  if (!Array.isArray(source) || source.length === 0) {
    throw new Error('The selected file does not contain any templates.');
  }

  const parsedTemplates = source.map((item, index): Template => {
    if (!isRecord(item)) {
      throw new Error(`Template ${index + 1} is invalid.`);
    }

    const { id, name, content, titleWordLimit, trackingId, isDefault, linkType } = item;
    if (
      typeof id !== 'string' ||
      !id.trim() ||
      typeof name !== 'string' ||
      !name.trim() ||
      typeof content !== 'string' ||
      typeof titleWordLimit !== 'number' ||
      !Number.isFinite(titleWordLimit) ||
      (trackingId !== undefined && typeof trackingId !== 'string') ||
      (isDefault !== undefined && typeof isDefault !== 'boolean') ||
      (linkType !== undefined && !isLinkType(linkType))
    ) {
      throw new Error(`Template ${index + 1} is missing valid template fields.`);
    }

    const normalizedLinkType: LinkType = isLinkType(linkType) ? linkType : 'amazon';

    return {
      id,
      name,
      content,
      titleWordLimit,
      trackingId: typeof trackingId === 'string' ? trackingId : '',
      isDefault: isDefault === true,
      linkType: normalizedLinkType,
    };
  });

  const ids = new Set(parsedTemplates.map((template) => template.id));
  if (ids.size !== parsedTemplates.length) {
    throw new Error('The backup contains duplicate template IDs.');
  }

  const defaultIndex = parsedTemplates.findIndex((template) => template.isDefault);
  return parsedTemplates.map((template, index) => ({
    ...template,
    isDefault: index === (defaultIndex >= 0 ? defaultIndex : 0),
  }));
};

export default function TemplateBackupControls({
  templates,
  onImport,
}: TemplateBackupControlsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingTemplates, setPendingTemplates] = useState<Template[] | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [popupMessage, setPopupMessage] = useState('');
  const [popupType, setPopupType] = useState<'success' | 'error'>('success');

  const handleExport = () => {
    const backup = {
      format: 'affilitap-template-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      templates,
    };
    const fileUrl = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    );
    const downloadLink = document.createElement('a');
    downloadLink.href = fileUrl;
    downloadLink.download = `affilitap-templates-${new Date().toISOString().slice(0, 10)}.json`;
    downloadLink.click();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 0);
    setPopupMessage('Template backup downloaded.');
    setPopupType('success');
    setIsPopupOpen(true);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setPendingTemplates(parseTemplateBackup(JSON.parse(await file.text())));
      setIsConfirmOpen(true);
    } catch (error) {
      setPopupMessage(error instanceof Error ? error.message : 'Could not read the template backup.');
      setPopupType('error');
      setIsPopupOpen(true);
    } finally {
      event.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingTemplates) return;

    setIsConfirmOpen(false);
    try {
      await onImport(pendingTemplates);
      setPopupMessage(`${pendingTemplates.length} templates imported.`);
      setPopupType('success');
    } catch (error) {
      setPopupMessage(error instanceof Error ? error.message : 'Could not save the imported templates.');
      setPopupType('error');
    } finally {
      setPendingTemplates(null);
      setIsPopupOpen(true);
    }
  };

  return (
    <>
      <div className="flex flex-col items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 sm:flex-row sm:items-center">
        <p className="text-xs font-medium text-blue-800">Back up or restore your templates</p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose a template backup file"
          />
        </div>
      </div>

      <InfoPopup
        isOpen={isPopupOpen}
        message={popupMessage}
        type={popupType}
        onClose={() => setIsPopupOpen(false)}
      />
      <ConfirmModal
        isOpen={isConfirmOpen}
        title="Replace templates?"
        message={`Importing ${pendingTemplates?.length ?? 0} templates will replace all current templates, including unsaved changes.`}
        onConfirm={handleConfirmImport}
        onCancel={() => {
          setIsConfirmOpen(false);
          setPendingTemplates(null);
        }}
        confirmText="Replace templates"
        cancelText="Keep current"
        variant="warning"
      />
    </>
  );
}
