import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  BusinessProfile,
  ClientRecord,
  CurrencyCode,
  DiscountType,
  DocumentType,
  FeatureSettings,
  Invoice,
  InvoiceStatus,
  InvoiceTemplate,
  LineItem,
  PaymentGatewayAccount,
  PaymentTerms,
  SavedCatalogItem,
  SavedInvoiceTemplate,
} from '../types/invoice';
import { INK_SWATCHES, TEMPLATE_OPTIONS, UNIT_SUGGESTIONS } from '../data/seedData';
import {
  CURRENCIES,
  DOCUMENT_TYPE_LABELS,
  PAYMENT_TERMS_LABELS,
  STATUS_LABELS,
  calculateDueDate,
  calculateInvoiceTotals,
  calculateLineAmount,
  createId,
  formatCurrency,
  getCurrencyConfig,
} from '../utils/invoiceMath';
import { getGatewayCatalogEntry } from '../utils/paymentGateways';
import {
  getInvoiceDocumentTitle,
  isIssuedInvoice,
  validateSaInvoiceCompliance,
} from '../utils/saCompliance';
import { LogoUploader } from './LogoUploader';
import { InvoicePreview } from './InvoicePreview';

interface InvoiceEditorProps {
  invoice: Invoice;
  profile: BusinessProfile;
  settings: FeatureSettings;
  clients: ClientRecord[];
  templates: SavedInvoiceTemplate[];
  catalogItems: SavedCatalogItem[];
  paymentGateways: PaymentGatewayAccount[];
  todayIso: string;
  isDirty: boolean;
  onChangeInvoice: (updated: Invoice) => void;
  onSaveInvoice: () => void;
  onChooseVatMode: (isVat: boolean) => void;
  onSaveAsTemplate: (meta: { name: string; description: string; category: string }) => void;
  onApplySavedTemplate: (template: SavedInvoiceTemplate) => void;
  onSaveClientFromInvoice: () => void;
  onSaveBusinessDefaultsFromInvoice: () => void;
  onOpenProfile: (section?: 'identity' | 'preferences' | 'gateways') => void;
  onOpenSettings: () => void;
  onDownloadPdf: () => void;
  onShareWhatsApp: () => void;
  onCopyEft: () => void;
  onPrintInvoice: () => void;
  onNotify: (message: string) => void;
}

const inputBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none transition-colors';

const labelBase = 'block text-xs font-medium text-zinc-700 mb-1.5';

export function InvoiceEditor({
  invoice,
  profile,
  settings,
  clients,
  templates,
  catalogItems,
  paymentGateways,
  todayIso,
  isDirty,
  onChangeInvoice,
  onSaveInvoice,
  onChooseVatMode,
  onSaveAsTemplate,
  onApplySavedTemplate,
  onSaveClientFromInvoice,
  onSaveBusinessDefaultsFromInvoice,
  onOpenProfile,
  onOpenSettings,
  onDownloadPdf,
  onShareWhatsApp,
  onCopyEft,
  onPrintInvoice,
  onNotify,
}: InvoiceEditorProps) {
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [copiedEft, setCopiedEft] = useState(false);
  const [showInlineFrom, setShowInlineFrom] = useState(false);
  const [showSecondaryTax, setShowSecondaryTax] = useState(invoice.secondaryTaxRate > 0);
  const [showShipping, setShowShipping] = useState(invoice.shipping > 0);
  const [showSignature, setShowSignature] = useState(Boolean(invoice.signatoryName));
  const [showSaveTemplateBox, setShowSaveTemplateBox] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [templateCategoryInput, setTemplateCategoryInput] = useState('Custom');
  const [templateNameError, setTemplateNameError] = useState<string | null>(null);

  const totals = calculateInvoiceTotals(invoice);
  const { decimals } = getCurrencyConfig(invoice.currency);
  const docTitle = getInvoiceDocumentTitle(invoice);
  const isVat = Boolean(invoice.isVatInvoice && invoice.documentType === 'invoice');
  const compliance = validateSaInvoiceCompliance(invoice, todayIso);

  const activeGateways = paymentGateways.filter(
    (g) => g.enabled && (invoice.enabledGatewayIds ?? []).includes(g.id)
  );

  const patch = (partial: Partial<Invoice>) => {
    onChangeInvoice({
      ...invoice,
      ...partial,
      updatedAt: new Date().toISOString(),
    });
  };

  const patchFrom = (partial: Partial<Invoice['from']>) => {
    patch({ from: { ...invoice.from, ...partial } });
  };

  const patchTo = (partial: Partial<Invoice['to']>) => {
    patch({ to: { ...invoice.to, ...partial } });
  };

  const patchPayment = (partial: Partial<Invoice['paymentDetails']>) => {
    patch({ paymentDetails: { ...invoice.paymentDetails, ...partial } });
  };

  const handleSelectClient = (clientId: string) => {
    if (!clientId) {
      patch({ clientId: undefined });
      return;
    }
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    const dueDate = calculateDueDate(invoice.issueDate, client.defaultPaymentTerms, invoice.dueDate);
    const hasOnlyBlankRow =
      invoice.items.length === 0 ||
      (invoice.items.length === 1 &&
        !invoice.items[0].description.trim() &&
        invoice.items[0].rate === 0);

    const nextItems =
      hasOnlyBlankRow && client.defaultItems && client.defaultItems.length > 0
        ? client.defaultItems.map((item) => ({ ...item, id: createId('li') }))
        : invoice.items;

    patch({
      clientId: client.id,
      currency: client.defaultCurrency,
      paymentTerms: client.defaultPaymentTerms,
      dueDate,
      items: nextItems,
      to: {
        name: client.name,
        contactName: client.contactName,
        email: client.email,
        phone: client.phone,
        website: '',
        address: client.address,
        taxId: isVat ? client.taxId : '',
      },
    });
    onNotify(
      hasOnlyBlankRow && client.defaultItems?.length
        ? `Loaded ${client.name} and ${client.defaultItems.length} default items.`
        : `Loaded client details for ${client.name}.`
    );
  };

  const updateLineItem = (id: string, partial: Partial<LineItem>) => {
    patch({
      items: invoice.items.map((item) => (item.id === id ? { ...item, ...partial } : item)),
    });
  };

  const addLineItem = () => {
    patch({
      items: [
        ...invoice.items,
        {
          id: createId('li'),
          description: '',
          details: '',
          quantity: 1,
          unit: 'hrs',
          rate: 0,
          taxable: true,
        },
      ],
    });
  };

  const insertSavedCatalogItem = (catalogId: string) => {
    const found = catalogItems.find((c) => c.id === catalogId);
    if (!found) return;
    const newItem: LineItem = {
      id: createId('li'),
      description: found.description,
      details: found.details,
      quantity: 1,
      unit: found.unit,
      rate: found.rate,
      taxable: found.taxable,
    };
    const isOnlyBlankRow =
      invoice.items.length === 1 &&
      !invoice.items[0].description.trim() &&
      invoice.items[0].rate === 0;
    patch({
      items: isOnlyBlankRow ? [newItem] : [...invoice.items, newItem],
    });
    onNotify(`Inserted "${found.description}".`);
  };

  const toggleInvoiceGateway = (gatewayId: string) => {
    const current = invoice.enabledGatewayIds ?? [];
    const next = current.includes(gatewayId)
      ? current.filter((id) => id !== gatewayId)
      : [...current, gatewayId];
    patch({ enabledGatewayIds: next });
  };

  const handleSaveTemplateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!templateNameInput.trim()) {
      setTemplateNameError('Enter a name for your template.');
      return;
    }
    setTemplateNameError(null);
    onSaveAsTemplate({
      name: templateNameInput.trim(),
      description: `Saved from ${invoice.invoiceNumber || 'draft'} (${invoice.currency}).`,
      category: templateCategoryInput.trim() || 'Custom',
    });
    setTemplateNameInput('');
    setShowSaveTemplateBox(false);
  };

  const duplicateLineItem = (index: number) => {
    const source = invoice.items[index];
    if (!source) return;
    const copy: LineItem = { ...source, id: createId('li') };
    const next = [...invoice.items];
    next.splice(index + 1, 0, copy);
    patch({ items: next });
  };

  const moveLineItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= invoice.items.length) return;
    const next = [...invoice.items];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    patch({ items: next });
  };

  const removeLineItem = (id: string) => {
    const remaining = invoice.items.filter((item) => item.id !== id);
    patch({
      items:
        remaining.length > 0
          ? remaining
          : [
              {
                id: createId('li'),
                description: '',
                details: '',
                quantity: 1,
                unit: 'hrs',
                rate: 0,
                taxable: true,
              },
            ],
    });
  };

  const handleCopyEftClick = () => {
    onCopyEft();
    setCopiedEft(true);
    window.setTimeout(() => setCopiedEft(false), 2000);
  };

  const initials = (invoice.from.name || profile.name || 'F')
    .split(/\s+/)
    .filter((part) => /[a-zA-Z0-9]/.test(part))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* 1-Question Non-Blocking VAT Mode Setup (M3) */}
      {!profile.vatModeChosen && (
        <section
          aria-label="Choose VAT mode"
          className="bg-white border border-zinc-200 border-l-4 border-l-[#1D4ED8] rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-950">Are you registered for VAT?</p>
            <p className="text-xs text-zinc-600 mt-0.5">
              SA 2026 threshold: compulsory at R2.3m turnover, voluntary from R120k. Non-VAT businesses issue an &ldquo;Invoice&rdquo; with no VAT.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChooseVatMode(false)}
              className="px-3.5 py-2 text-xs font-medium text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              No — Non-VAT (Invoice)
            </button>
            <button
              type="button"
              onClick={() => onChooseVatMode(true)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Yes — VAT (15% Tax Invoice)
            </button>
          </div>
        </section>
      )}

      {/* Page Title & Action Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-zinc-200">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 text-balance">
            {docTitle} {invoice.invoiceNumber || 'Draft'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
            <span className="truncate max-w-[200px] sm:max-w-none">
              {invoice.to.name || 'No client yet'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-900 font-medium">
              {formatCurrency(totals.balanceDue, invoice.currency)} due
            </span>
            <span aria-hidden="true">·</span>
            <span>{isVat ? 'VAT mode (15%)' : 'Non-VAT'}</span>
            <span aria-hidden="true">·</span>
            <span>{isDirty ? 'Unsaved edits' : 'Saved'}</span>
          </div>
        </div>

        {/* Focused Actions: Status, Copy EFT, Save, PDF, WhatsApp */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <div className="col-span-2 sm:col-span-1 flex items-center">
            <label htmlFor="invoice-status-select" className="sr-only">
              Invoice status
            </label>
            <select
              id="invoice-status-select"
              value={invoice.status}
              onChange={(e) => patch({ status: e.target.value as InvoiceStatus })}
              className="w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-zinc-800 focus:border-[#1D4ED8] focus:outline-none cursor-pointer"
            >
              {(Object.keys(STATUS_LABELS) as InvoiceStatus[]).map((statusKey) => (
                <option key={statusKey} value={statusKey}>
                  {STATUS_LABELS[statusKey]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleCopyEftClick}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedEft ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            )}
            <span>
              {copiedEft ? 'Copied' : invoice.paymentDetails.accountNumber ? 'Copy EFT' : 'Copy text'}
            </span>
          </button>

          <button
            type="button"
            onClick={onSaveInvoice}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-zinc-600" aria-hidden="true" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={onShareWhatsApp}
            className="hidden lg:inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {/* SARS VAT Act s20 Warnings (VAT mode only) */}
      {isVat && compliance.warnings.length > 0 && (
        <section
          aria-label="South African VAT checklist"
          className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-amber-950">
                VAT Tax Invoice checklist ({compliance.band === 'full' ? 'Full Tax Invoice > R5,000' : 'Abridged Tax Invoice'})
              </p>
              <ul className="space-y-0.5 text-xs text-amber-900 list-disc pl-4">
                {compliance.warnings.map((w) => (
                  <li key={w.id}>{w.message}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenProfile('identity')}
            className="self-start text-xs font-medium text-amber-950 underline underline-offset-4 whitespace-nowrap cursor-pointer"
          >
            Fix in Profile
          </button>
        </section>
      )}

      {/* Mobile Edit / Preview Switch */}
      <div className="lg:hidden grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-full sm:w-fit">
        <button
          type="button"
          onClick={() => setMobilePane('edit')}
          className={`min-h-[40px] px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mobilePane === 'edit' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
          }`}
        >
          Edit invoice
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`min-h-[40px] px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            mobilePane === 'preview' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
          }`}
        >
          Preview · {formatCurrency(totals.balanceDue, invoice.currency)}
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT COLUMN: Calm Form */}
        <div
          className={`lg:col-span-6 xl:col-span-6 space-y-6 bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 ${
            mobilePane === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* 1. Compact Saved Profile Strip */}
          <section aria-label="Your business profile summary" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
              <div className="flex items-center gap-3 min-w-0">
                {invoice.logoDataUrl ? (
                  <div className="w-10 h-10 rounded-md border border-zinc-200 bg-white flex items-center justify-center p-1 shrink-0">
                    <img
                      src={invoice.logoDataUrl}
                      alt="Business logo"
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    style={{ backgroundColor: invoice.accentColor }}
                    className="w-10 h-10 rounded-md text-white font-display font-bold text-sm flex items-center justify-center shrink-0"
                  >
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-950 truncate">
                    {invoice.from.name || 'Set up your profile'}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">
                    {invoice.from.email || 'Add your logo, VAT status & EFT details'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenProfile('identity')}
                  className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap cursor-pointer"
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={() => setShowInlineFrom((prev) => !prev)}
                  aria-expanded={showInlineFrom}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 whitespace-nowrap cursor-pointer"
                >
                  <span>Sender details</span>
                  {showInlineFrom ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {showInlineFrom && (
              <div className="p-4 rounded-md bg-zinc-50/70 border border-zinc-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-zinc-700">From (this invoice)</p>
                  <button
                    type="button"
                    onClick={onSaveBusinessDefaultsFromInvoice}
                    className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
                  >
                    Save to profile
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="from-name" className={labelBase}>
                      Business name
                    </label>
                    <input
                      id="from-name"
                      type="text"
                      value={invoice.from.name}
                      onChange={(e) => patchFrom({ name: e.target.value })}
                      placeholder="Your business name"
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="from-email" className={labelBase}>
                      Email
                    </label>
                    <input
                      id="from-email"
                      type="email"
                      value={invoice.from.email}
                      onChange={(e) => patchFrom({ email: e.target.value })}
                      placeholder="billing@studio.co.za"
                      className={inputBase}
                    />
                  </div>
                  <div className={isVat ? '' : 'sm:col-span-2'}>
                    <label htmlFor="from-address" className={labelBase}>
                      Address
                    </label>
                    <textarea
                      id="from-address"
                      rows={2}
                      value={invoice.from.address}
                      onChange={(e) => patchFrom({ address: e.target.value })}
                      placeholder="Street, city, postal code"
                      className={inputBase}
                    />
                  </div>
                  {isVat && (
                    <div>
                      <label htmlFor="from-tax-id" className={labelBase}>
                        SARS VAT number
                      </label>
                      <input
                        id="from-tax-id"
                        type="text"
                        value={invoice.from.taxId}
                        onChange={(e) => patchFrom({ taxId: e.target.value })}
                        placeholder="4120123456"
                        className={`${inputBase} font-mono`}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Optional Templates Bar */}
          {settings.showTemplates && (
            <section
              aria-label="Templates quick actions"
              className="space-y-3 pb-5 border-b border-zinc-200"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span className="text-xs font-medium text-zinc-700">Templates</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {templates.length > 0 && (
                    <>
                      <label htmlFor="apply-saved-template" className="sr-only">
                        Apply saved template
                      </label>
                      <select
                        id="apply-saved-template"
                        defaultValue=""
                        onChange={(e) => {
                          const selected = templates.find((t) => t.id === e.target.value);
                          if (selected) onApplySavedTemplate(selected);
                          e.target.value = '';
                        }}
                        className="flex-1 sm:flex-none min-w-0 rounded-md border border-zinc-300 bg-white px-2.5 py-2 sm:py-1.5 text-sm sm:text-xs text-zinc-700 focus:border-[#1D4ED8] focus:outline-none cursor-pointer sm:max-w-[200px]"
                      >
                        <option value="">Apply saved template…</option>
                        {templates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateNameError(null);
                      setShowSaveTemplateBox((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 py-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save as template</span>
                  </button>
                </div>
              </div>

              {showSaveTemplateBox && (
                <form
                  onSubmit={handleSaveTemplateSubmit}
                  className="p-3.5 rounded-md border border-zinc-200 bg-zinc-50/70 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label htmlFor="quick-tpl-name" className={labelBase}>
                        Template name
                      </label>
                      <input
                        id="quick-tpl-name"
                        type="text"
                        value={templateNameInput}
                        onChange={(e) => setTemplateNameInput(e.target.value)}
                        placeholder="e.g. Monthly ZAR Retainer"
                        className={inputBase}
                      />
                      {templateNameError && (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {templateNameError}
                        </p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="quick-tpl-cat" className={labelBase}>
                        Category
                      </label>
                      <input
                        id="quick-tpl-cat"
                        type="text"
                        value={templateCategoryInput}
                        onChange={(e) => setTemplateCategoryInput(e.target.value)}
                        placeholder="Custom"
                        className={inputBase}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowSaveTemplateBox(false)}
                      className="px-2.5 py-1.5 text-xs text-zinc-600 hover:text-zinc-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
                    >
                      Save template
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Optional Per-Invoice Branding & Style */}
          {settings.showStyleControls && (
            <section
              aria-labelledby="section-branding"
              className="space-y-4 pb-5 border-b border-zinc-200"
            >
              <h2 id="section-branding" className="font-display text-sm font-semibold text-zinc-950">
                Branding &amp; layout override
              </h2>
              <LogoUploader
                idPrefix="editor"
                logoDataUrl={invoice.logoDataUrl}
                logoHeightPx={invoice.logoHeightPx}
                onChangeLogo={(dataUrl) => patch({ logoDataUrl: dataUrl })}
                onChangeLogoHeight={(heightPx) => patch({ logoHeightPx: heightPx })}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className={labelBase}>Layout style</span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100 rounded-md">
                    {TEMPLATE_OPTIONS.map((tpl) => {
                      const active = invoice.template === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => patch({ template: tpl.id as InvoiceTemplate })}
                          className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {tpl.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <span className={labelBase}>Accent ink</span>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {INK_SWATCHES.map((swatch) => {
                      const selected =
                        invoice.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => patch({ accentColor: swatch.hex })}
                          aria-label={`Select ${swatch.name} accent color`}
                          aria-pressed={selected}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                            selected ? 'ring-2 ring-offset-2 ring-zinc-900 scale-105' : 'hover:scale-105'
                          }`}
                        />
                      );
                    })}
                    <input
                      type="color"
                      value={invoice.accentColor}
                      onChange={(e) => patch({ accentColor: e.target.value })}
                      aria-label="Custom accent color"
                      className="w-7 h-7 rounded border border-zinc-300 cursor-pointer bg-white p-0.5"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 2. Essential Invoice Details */}
          <section aria-labelledby="section-details" className="space-y-4">
            <h2 id="section-details" className="font-display text-sm font-semibold text-zinc-950">
              Invoice details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {settings.showPoAndTaxIds && (
                <div>
                  <label htmlFor="doc-type" className={labelBase}>
                    Document type
                  </label>
                  <select
                    id="doc-type"
                    value={invoice.documentType}
                    onChange={(e) => patch({ documentType: e.target.value as DocumentType })}
                    className={inputBase}
                  >
                    {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((type) => (
                      <option key={type} value={type}>
                        {type === 'invoice' && isVat ? 'Tax Invoice' : DOCUMENT_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="invoice-number" className={labelBase}>
                  Invoice number
                </label>
                <input
                  id="invoice-number"
                  type="text"
                  value={invoice.invoiceNumber}
                  onChange={(e) => patch({ invoiceNumber: e.target.value })}
                  placeholder="INV-2026-004"
                  className={`${inputBase} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="invoice-currency" className={labelBase}>
                  Currency
                </label>
                <select
                  id="invoice-currency"
                  value={invoice.currency}
                  onChange={(e) => patch({ currency: e.target.value as CurrencyCode })}
                  className={inputBase}
                >
                  {CURRENCIES.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} ({cur.symbol.trim()}) — {cur.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="issue-date" className={labelBase}>
                  Issue date
                </label>
                <input
                  id="issue-date"
                  type="date"
                  value={invoice.issueDate}
                  onChange={(e) => {
                    const nextIssue = e.target.value;
                    patch({
                      issueDate: nextIssue,
                      dueDate: calculateDueDate(nextIssue, invoice.paymentTerms, invoice.dueDate),
                    });
                  }}
                  className={`${inputBase} font-mono text-sm sm:text-xs`}
                />
              </div>

              <div>
                <label htmlFor="due-date" className={labelBase}>
                  Due date
                </label>
                <input
                  id="due-date"
                  type="date"
                  value={invoice.dueDate}
                  onChange={(e) => patch({ dueDate: e.target.value, paymentTerms: 'custom' })}
                  className={`${inputBase} font-mono text-sm sm:text-xs`}
                />
              </div>

              {settings.showPoAndTaxIds && (
                <>
                  <div>
                    <label htmlFor="payment-terms" className={labelBase}>
                      Payment terms
                    </label>
                    <select
                      id="payment-terms"
                      value={invoice.paymentTerms}
                      onChange={(e) => {
                        const nextTerms = e.target.value as PaymentTerms;
                        patch({
                          paymentTerms: nextTerms,
                          dueDate: calculateDueDate(invoice.issueDate, nextTerms, invoice.dueDate),
                        });
                      }}
                      className={inputBase}
                    >
                      {(Object.keys(PAYMENT_TERMS_LABELS) as PaymentTerms[]).map((term) => (
                        <option key={term} value={term}>
                          {PAYMENT_TERMS_LABELS[term]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="po-number" className={labelBase}>
                      PO / Reference
                    </label>
                    <input
                      id="po-number"
                      type="text"
                      value={invoice.poNumber}
                      onChange={(e) => patch({ poNumber: e.target.value })}
                      placeholder="PO-4491"
                      className={`${inputBase} font-mono`}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Optional COPY stamp for reprinted/resent VAT Tax Invoices */}
            {isVat && isIssuedInvoice(invoice.status) && (
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(invoice.isCopy)}
                  onChange={(e) => patch({ isCopy: e.target.checked })}
                  className="w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span>Mark as COPY (recommended when resending an issued VAT Tax Invoice)</span>
              </label>
            )}
          </section>

          <hr className="border-zinc-200" />

          {/* 3. Bill To (With 1-tap Repeat Client Picker) */}
          <section aria-labelledby="section-to" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 id="section-to" className="font-display text-sm font-semibold text-zinc-950">
                Bill to
              </h2>

              <div className="flex items-center gap-2.5">
                {clients.length > 0 && (
                  <>
                    <label htmlFor="load-saved-client" className="sr-only">
                      Pick repeat client
                    </label>
                    <select
                      id="load-saved-client"
                      value={invoice.clientId ?? ''}
                      onChange={(e) => handleSelectClient(e.target.value)}
                      className="flex-1 sm:flex-none min-w-0 rounded-md border border-zinc-300 bg-white px-2.5 py-2 sm:py-1.5 text-sm sm:text-xs text-zinc-700 focus:border-[#1D4ED8] focus:outline-none cursor-pointer sm:max-w-[200px]"
                    >
                      <option value="">Pick repeat client…</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <button
                  type="button"
                  onClick={onSaveClientFromInvoice}
                  disabled={!invoice.to.name.trim()}
                  className="inline-flex items-center gap-1 py-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] disabled:text-zinc-400 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save client</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="to-name" className={labelBase}>
                  Client name
                </label>
                <input
                  id="to-name"
                  type="text"
                  value={invoice.to.name}
                  onChange={(e) => patchTo({ name: e.target.value })}
                  placeholder="Client or company name"
                  className={inputBase}
                />
              </div>

              <div>
                <label htmlFor="to-phone" className={labelBase}>
                  Client WhatsApp / phone
                </label>
                <input
                  id="to-phone"
                  type="tel"
                  value={invoice.to.phone}
                  onChange={(e) => patchTo({ phone: e.target.value })}
                  placeholder="083 444 9900"
                  className={inputBase}
                />
              </div>

              <div>
                <label htmlFor="to-email" className={labelBase}>
                  Client email <span className="text-zinc-400 font-normal">(optional)</span>
                </label>
                <input
                  id="to-email"
                  type="email"
                  value={invoice.to.email}
                  onChange={(e) => patchTo({ email: e.target.value })}
                  placeholder="accounts@client.co.za"
                  className={inputBase}
                />
              </div>

              {isVat && (
                <div>
                  <label htmlFor="to-tax-id" className={labelBase}>
                    Client VAT number <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="to-tax-id"
                    type="text"
                    value={invoice.to.taxId}
                    onChange={(e) => patchTo({ taxId: e.target.value })}
                    placeholder="4120..."
                    className={`${inputBase} font-mono`}
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label htmlFor="to-address" className={labelBase}>
                  Billing address{' '}
                  <span className="text-zinc-400 font-normal">
                    {isVat && totals.total > 5000 ? '(required over R5,000)' : '(optional)'}
                  </span>
                </label>
                <textarea
                  id="to-address"
                  rows={2}
                  value={invoice.to.address}
                  onChange={(e) => patchTo({ address: e.target.value })}
                  placeholder="Street, suburb, city, postal code"
                  className={inputBase}
                />
              </div>

              {settings.showPoAndTaxIds && (
                <div>
                  <label htmlFor="to-contact" className={labelBase}>
                    Contact person
                  </label>
                  <input
                    id="to-contact"
                    type="text"
                    value={invoice.to.contactName}
                    onChange={(e) => patchTo({ contactName: e.target.value })}
                    placeholder="Thabo Ndlovu"
                    className={inputBase}
                  />
                </div>
              )}
            </div>
          </section>

          <hr className="border-zinc-200" />

          {/* 4. Line Items */}
          <section aria-labelledby="section-items" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="section-items" className="font-display text-sm font-semibold text-zinc-950">
                Items
              </h2>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {invoice.items.length} {invoice.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {settings.showItemDetails && (
              <datalist id="unit-suggestions">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            )}

            <div className="divide-y divide-zinc-200 border-y border-zinc-200">
              {invoice.items.map((item, idx) => {
                const lineAmount = calculateLineAmount(item, decimals);
                const rowNum = idx + 1;

                if (!settings.showItemDetails) {
                  return (
                    <div key={item.id} className="py-3.5 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`item-desc-${item.id}`} className="sr-only">
                          Item {rowNum} description
                        </label>
                        <input
                          id={`item-desc-${item.id}`}
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateLineItem(item.id, { description: e.target.value })
                          }
                          placeholder="Item or service description"
                          className={`${inputBase} font-medium`}
                        />
                        <button
                          type="button"
                          onClick={() => removeLineItem(item.id)}
                          aria-label={`Remove item ${rowNum}`}
                          className="p-2 text-zinc-400 hover:text-red-700 rounded shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-12 gap-2.5 items-end">
                        <div className="col-span-4 sm:col-span-3">
                          <label htmlFor={`item-qty-${item.id}`} className={labelBase}>
                            Qty
                          </label>
                          <input
                            id={`item-qty-${item.id}`}
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            value={item.quantity}
                            onChange={(e) =>
                              updateLineItem(item.id, {
                                quantity: e.target.value === '' ? 0 : Number(e.target.value),
                              })
                            }
                            className={`${inputBase} font-mono tabular-nums`}
                          />
                        </div>

                        <div className="col-span-4 sm:col-span-5">
                          <label htmlFor={`item-rate-${item.id}`} className={labelBase}>
                            Rate ({invoice.currency})
                          </label>
                          <input
                            id={`item-rate-${item.id}`}
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            value={item.rate}
                            onChange={(e) =>
                              updateLineItem(item.id, {
                                rate: e.target.value === '' ? 0 : Number(e.target.value),
                              })
                            }
                            className={`${inputBase} font-mono tabular-nums`}
                          />
                        </div>

                        <div className="col-span-4 text-right pb-2">
                          <span className="block text-[11px] text-zinc-500">Amount</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                            {formatCurrency(lineAmount, invoice.currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={item.id} className="py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                      <div className="flex sm:hidden items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-zinc-500">
                          Item #{rowNum}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveLineItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move item ${rowNum} up`}
                            className="p-2 text-zinc-500 hover:text-zinc-800 disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowUp className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLineItem(idx, 1)}
                            disabled={idx === invoice.items.length - 1}
                            aria-label={`Move item ${rowNum} down`}
                            className="p-2 text-zinc-500 hover:text-zinc-800 disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ArrowDown className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateLineItem(idx)}
                            aria-label={`Duplicate item ${rowNum}`}
                            className="p-2 text-zinc-500 hover:text-zinc-800 rounded cursor-pointer"
                          >
                            <Copy className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLineItem(item.id)}
                            aria-label={`Remove item ${rowNum}`}
                            className="p-2 text-zinc-500 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 space-y-2 min-w-0">
                        <label htmlFor={`item-desc-${item.id}`} className="sr-only">
                          Item {rowNum} description
                        </label>
                        <input
                          id={`item-desc-${item.id}`}
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateLineItem(item.id, { description: e.target.value })
                          }
                          placeholder="Service or product description"
                          className={`${inputBase} font-medium`}
                        />
                        <label htmlFor={`item-details-${item.id}`} className="sr-only">
                          Item {rowNum} additional details
                        </label>
                        <input
                          id={`item-details-${item.id}`}
                          type="text"
                          value={item.details}
                          onChange={(e) => updateLineItem(item.id, { details: e.target.value })}
                          placeholder="Optional detail line (scope, dates, deliverables)"
                          className="w-full rounded-md border border-zinc-200 bg-zinc-50/60 px-3 py-2 sm:py-1.5 text-sm sm:text-xs text-zinc-700 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none transition-colors"
                        />
                      </div>

                      <div className="hidden sm:flex items-center gap-0.5 shrink-0 pt-1">
                        <button
                          type="button"
                          onClick={() => moveLineItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move item ${rowNum} up`}
                          className="p-1.5 text-zinc-400 hover:text-zinc-700 disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLineItem(idx, 1)}
                          disabled={idx === invoice.items.length - 1}
                          aria-label={`Move item ${rowNum} down`}
                          className="p-1.5 text-zinc-400 hover:text-zinc-700 disabled:opacity-30 rounded cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateLineItem(idx)}
                          aria-label={`Duplicate item ${rowNum}`}
                          className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLineItem(item.id)}
                          aria-label={`Remove item ${rowNum}`}
                          className="p-1.5 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="col-span-1 sm:col-span-2">
                        <label htmlFor={`item-qty-${item.id}`} className={labelBase}>
                          Qty
                        </label>
                        <input
                          id={`item-qty-${item.id}`}
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(item.id, {
                              quantity: e.target.value === '' ? 0 : Number(e.target.value),
                            })
                          }
                          className={`${inputBase} font-mono tabular-nums`}
                        />
                      </div>

                      <div className="col-span-1 sm:col-span-2">
                        <label htmlFor={`item-unit-${item.id}`} className={labelBase}>
                          Unit
                        </label>
                        <input
                          id={`item-unit-${item.id}`}
                          type="text"
                          list="unit-suggestions"
                          value={item.unit}
                          onChange={(e) => updateLineItem(item.id, { unit: e.target.value })}
                          placeholder="hrs"
                          className={inputBase}
                        />
                      </div>

                      <div className="col-span-2 sm:col-span-4">
                        <label htmlFor={`item-rate-${item.id}`} className={labelBase}>
                          Rate ({invoice.currency})
                        </label>
                        <input
                          id={`item-rate-${item.id}`}
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={item.rate}
                          onChange={(e) =>
                            updateLineItem(item.id, {
                              rate: e.target.value === '' ? 0 : Number(e.target.value),
                            })
                          }
                          className={`${inputBase} font-mono tabular-nums`}
                        />
                      </div>

                      {isVat && (
                        <div className="col-span-1 sm:col-span-2 pb-1 sm:pb-2">
                          <label className="inline-flex items-center gap-2 text-xs text-zinc-600 cursor-pointer select-none py-1">
                            <input
                              type="checkbox"
                              checked={item.taxable}
                              onChange={(e) =>
                                updateLineItem(item.id, { taxable: e.target.checked })
                              }
                              className="w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                            />
                            <span>15% VAT</span>
                          </label>
                        </div>
                      )}

                      <div
                        className={`${
                          isVat ? 'col-span-1 sm:col-span-2' : 'col-span-2 sm:col-span-4'
                        } text-right pb-1 sm:pb-2`}
                      >
                        <span className="block text-[11px] text-zinc-500">Amount</span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                          {formatCurrency(lineAmount, invoice.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
              <button
                type="button"
                onClick={addLineItem}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-medium text-zinc-800 bg-zinc-50 hover:bg-zinc-100 border border-zinc-300 rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add item</span>
              </button>

              {settings.showTemplates && catalogItems.length > 0 && (
                <div className="w-full sm:w-auto">
                  <label htmlFor="insert-saved-item" className="sr-only">
                    Insert saved line item
                  </label>
                  <select
                    id="insert-saved-item"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) insertSavedCatalogItem(e.target.value);
                      e.target.value = '';
                    }}
                    className="w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-sm sm:text-xs text-zinc-700 focus:border-[#1D4ED8] focus:outline-none cursor-pointer"
                  >
                    <option value="">+ Insert saved item…</option>
                    {catalogItems.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.description} ({cat.rate} / {cat.unit})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </section>

          <hr className="border-zinc-200" />

          {/* 5. VAT (only in VAT mode) & Notes */}
          <section aria-labelledby="section-totals" className="space-y-4">
            <h2 id="section-totals" className="font-display text-sm font-semibold text-zinc-950">
              {isVat
                ? settings.showDiscountsAndDeposits
                  ? 'VAT, discounts & deposits'
                  : 'VAT & notes'
                : settings.showDiscountsAndDeposits
                  ? 'Discounts, deposits & notes'
                  : 'Notes'}
            </h2>

            {isVat && (
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="tax-label" className={labelBase}>
                    VAT label
                  </label>
                  <input
                    id="tax-label"
                    type="text"
                    value={invoice.taxLabel}
                    onChange={(e) => patch({ taxLabel: e.target.value })}
                    placeholder="VAT"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label htmlFor="tax-rate" className={labelBase}>
                    VAT rate (%)
                  </label>
                  <input
                    id="tax-rate"
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    inputMode="decimal"
                    value={invoice.taxRate}
                    onChange={(e) =>
                      patch({ taxRate: e.target.value === '' ? 0 : Number(e.target.value) })
                    }
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                </div>
              </div>
            )}

            {settings.showDiscountsAndDeposits && (
              <div className="space-y-3.5 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="discount-value" className={labelBase}>
                      Discount
                    </label>
                    <div className="flex items-stretch">
                      <input
                        id="discount-value"
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={invoice.discountValue}
                        onChange={(e) =>
                          patch({
                            discountValue: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        className={`${inputBase} rounded-r-none border-r-0 font-mono tabular-nums`}
                      />
                      <select
                        aria-label="Discount type"
                        value={invoice.discountType}
                        onChange={(e) => patch({ discountType: e.target.value as DiscountType })}
                        className="rounded-r-md border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 focus:border-[#1D4ED8] focus:outline-none cursor-pointer"
                      >
                        <option value="percent">%</option>
                        <option value="fixed">{invoice.currency}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="amount-paid" className={labelBase}>
                      Deposit / paid ({invoice.currency})
                    </label>
                    <input
                      id="amount-paid"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={invoice.amountPaid}
                      onChange={(e) =>
                        patch({
                          amountPaid: e.target.value === '' ? 0 : Number(e.target.value),
                        })
                      }
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  {isVat && (
                    <button
                      type="button"
                      onClick={() => {
                        if (showSecondaryTax) {
                          patch({ secondaryTaxLabel: '', secondaryTaxRate: 0 });
                        }
                        setShowSecondaryTax(!showSecondaryTax);
                      }}
                      className="font-medium text-zinc-600 hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
                    >
                      {showSecondaryTax ? 'Remove second tax' : '+ Second tax'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (showShipping) patch({ shipping: 0 });
                      setShowShipping(!showShipping);
                    }}
                    className="font-medium text-zinc-600 hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
                  >
                    {showShipping ? 'Remove shipping' : '+ Delivery / shipping fee'}
                  </button>
                </div>

                {isVat && showSecondaryTax && (
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="secondary-tax-label" className={labelBase}>
                        Second tax label
                      </label>
                      <input
                        id="secondary-tax-label"
                        type="text"
                        value={invoice.secondaryTaxLabel}
                        onChange={(e) => patch({ secondaryTaxLabel: e.target.value })}
                        placeholder="Levy"
                        className={inputBase}
                      />
                    </div>
                    <div>
                      <label htmlFor="secondary-tax-rate" className={labelBase}>
                        Rate (%)
                      </label>
                      <input
                        id="secondary-tax-rate"
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        inputMode="decimal"
                        value={invoice.secondaryTaxRate}
                        onChange={(e) =>
                          patch({
                            secondaryTaxRate:
                              e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        className={`${inputBase} font-mono tabular-nums`}
                      />
                    </div>
                  </div>
                )}

                {showShipping && (
                  <div className="max-w-xs">
                    <label htmlFor="shipping-amount" className={labelBase}>
                      Delivery / shipping ({invoice.currency})
                    </label>
                    <input
                      id="shipping-amount"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={invoice.shipping}
                      onChange={(e) =>
                        patch({ shipping: e.target.value === '' ? 0 : Number(e.target.value) })
                      }
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Notes */}
            <div>
              <label htmlFor="invoice-notes" className={labelBase}>
                Note to client <span className="text-zinc-400 font-normal">(optional)</span>
              </label>
              <textarea
                id="invoice-notes"
                rows={2}
                value={invoice.notes}
                onChange={(e) => patch({ notes: e.target.value })}
                placeholder="Thank you for your business."
                className={inputBase}
              />
            </div>

            {settings.showTermsAndSignature && (
              <div className="space-y-3.5 pt-1">
                <div>
                  <label htmlFor="invoice-terms" className={labelBase}>
                    Terms &amp; conditions
                  </label>
                  <textarea
                    id="invoice-terms"
                    rows={2}
                    value={invoice.terms}
                    onChange={(e) => patch({ terms: e.target.value })}
                    placeholder="Payment is due within 14 days."
                    className={inputBase}
                  />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showSignature) {
                        patch({ signatoryName: '', signatoryTitle: '' });
                      }
                      setShowSignature(!showSignature);
                    }}
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-950 underline underline-offset-4 cursor-pointer"
                  >
                    {showSignature ? 'Remove signatory footer' : '+ Add signatory name & title'}
                  </button>

                  {showSignature && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-3">
                      <div>
                        <label htmlFor="signatory-name" className={labelBase}>
                          Signatory name
                        </label>
                        <input
                          id="signatory-name"
                          type="text"
                          value={invoice.signatoryName}
                          onChange={(e) => patch({ signatoryName: e.target.value })}
                          placeholder="Lerato Mokoena"
                          className={inputBase}
                        />
                      </div>
                      <div>
                        <label htmlFor="signatory-title" className={labelBase}>
                          Title / role
                        </label>
                        <input
                          id="signatory-title"
                          type="text"
                          value={invoice.signatoryTitle}
                          onChange={(e) => patch({ signatoryTitle: e.target.value })}
                          placeholder="Founder"
                          className={inputBase}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Optional Per-Invoice Payment Gateways & Bank Override OR Calm EFT Summary */}
          {settings.showPaymentOverrides ? (
            <>
              <hr className="border-zinc-200" />
              <section aria-labelledby="section-payment" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="section-payment" className="font-display text-sm font-semibold text-zinc-950">
                    EFT &amp; payment options
                  </h2>
                  <button
                    type="button"
                    onClick={() => onOpenProfile('gateways')}
                    className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
                  >
                    Manage in Profile
                  </button>
                </div>

                {paymentGateways.filter((g) => g.enabled).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {paymentGateways
                      .filter((g) => g.enabled)
                      .map((gw) => {
                        const meta = getGatewayCatalogEntry(gw.provider);
                        const checked = (invoice.enabledGatewayIds ?? []).includes(gw.id);
                        return (
                          <label
                            key={gw.id}
                            className="flex items-start gap-2 text-xs text-zinc-800 cursor-pointer select-none p-2.5 rounded border border-zinc-200 bg-zinc-50/50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleInvoiceGateway(gw.id)}
                              className="mt-0.5 w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                            />
                            <span className="min-w-0">
                              <span className="font-medium block truncate">
                                {gw.label || meta.name}
                              </span>
                              <span className="text-[11px] text-zinc-500 block">
                                {meta.regionLabel}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="pay-bank" className={labelBase}>
                      Bank name
                    </label>
                    <input
                      id="pay-bank"
                      type="text"
                      value={invoice.paymentDetails.bankName}
                      onChange={(e) => patchPayment({ bankName: e.target.value })}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-account" className={labelBase}>
                      Account number
                    </label>
                    <input
                      id="pay-account"
                      type="text"
                      value={invoice.paymentDetails.accountNumber}
                      onChange={(e) => patchPayment({ accountNumber: e.target.value })}
                      className={`${inputBase} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-routing" className={labelBase}>
                      Branch code / SWIFT
                    </label>
                    <input
                      id="pay-routing"
                      type="text"
                      value={invoice.paymentDetails.routingOrSwift}
                      onChange={(e) => patchPayment({ routingOrSwift: e.target.value })}
                      className={`${inputBase} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="pay-link" className={labelBase}>
                      Pay-Now URL
                    </label>
                    <input
                      id="pay-link"
                      type="url"
                      value={invoice.paymentDetails.paymentLink}
                      onChange={(e) => patchPayment({ paymentLink: e.target.value })}
                      placeholder="https://pay.yoco.com/..."
                      className={inputBase}
                    />
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span className="truncate">
                {invoice.paymentDetails.bankName && invoice.paymentDetails.accountNumber
                  ? `EFT: ${invoice.paymentDetails.bankName.split(' ')[0]} · Ref ${invoice.invoiceNumber || 'INV'}`
                  : activeGateways.length > 0
                    ? `Payments: ${activeGateways.map((g) => g.label || getGatewayCatalogEntry(g.provider).name).join(', ')}`
                    : 'Add your EFT banking details or payment links'}
              </span>
              <button
                type="button"
                onClick={() => onOpenProfile('gateways')}
                className="font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap cursor-pointer"
              >
                Edit EFT &amp; gateways
              </button>
            </div>
          )}

          {/* Subtle Progressive-Disclosure Discovery Strip */}
          <div className="pt-4 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
            <span>Need discounts, templates, PO numbers, or extra fields?</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 font-medium text-zinc-800 hover:text-[#1D4ED8] whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Customize in Settings</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Real-Time Paper Preview */}
        <div
          className={`lg:col-span-6 xl:col-span-6 lg:sticky lg:top-6 ${
            mobilePane === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-xs font-medium text-zinc-600">
              Live preview · {docTitle}
            </p>
            <button
              type="button"
              onClick={onPrintInvoice}
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
          </div>
          <InvoicePreview invoice={invoice} paymentGateways={paymentGateways} />
        </div>
      </div>

      {/* Fixed Phone Quick Action Bar */}
      <div
        aria-label="Mobile invoice quick actions"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-zinc-200 px-3.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-medium text-zinc-500 leading-none">Balance due</p>
            <p className="font-mono text-sm font-bold tabular-nums text-zinc-950 truncate mt-0.5">
              {formatCurrency(totals.balanceDue, invoice.currency)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobilePane((prev) => (prev === 'edit' ? 'preview' : 'edit'));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200/80 rounded-md whitespace-nowrap cursor-pointer"
            >
              {mobilePane === 'edit' ? (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Preview</span>
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onDownloadPdf}
              aria-label="Download offline PDF"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={onShareWhatsApp}
              aria-label="Share on WhatsApp"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md whitespace-nowrap cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
