import { useMemo, useState, type FormEvent } from 'react';
import { Copy, FilePlus2, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  BusinessProfile,
  CurrencyCode,
  DocumentType,
  InvoiceTemplate,
  PaymentTerms,
  SavedCatalogItem,
  SavedInvoiceTemplate,
} from '../types/invoice';
import { INK_SWATCHES, TEMPLATE_OPTIONS, UNIT_SUGGESTIONS } from '../data/seedData';
import {
  CURRENCIES,
  DOCUMENT_TYPE_LABELS,
  PAYMENT_TERMS_LABELS,
  calculateInvoiceTotals,
  createId,
  formatCurrency,
} from '../utils/invoiceMath';

interface TemplatesStudioProps {
  templates: SavedInvoiceTemplate[];
  catalogItems: SavedCatalogItem[];
  profile: BusinessProfile;
  onUseTemplate: (template: SavedInvoiceTemplate) => void;
  onSaveTemplate: (template: SavedInvoiceTemplate) => void;
  onDuplicateTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onSaveCatalogItem: (item: SavedCatalogItem) => void;
  onDeleteCatalogItem: (itemId: string) => void;
}

const inputBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none transition-colors';
const labelBase = 'block text-xs font-medium text-zinc-700 mb-1.5';

function createBlankTemplate(profile: BusinessProfile): SavedInvoiceTemplate {
  const now = new Date().toISOString();
  return {
    id: createId('tpl'),
    name: '',
    description: '',
    category: 'Custom',
    documentType: 'invoice',
    layout: profile.defaultTemplate,
    accentColor: profile.accentColor,
    currency: profile.defaultCurrency,
    paymentTerms: profile.defaultPaymentTerms,
    taxLabel: profile.defaultTaxLabel || 'Tax',
    taxRate: profile.defaultTaxRate || 0,
    secondaryTaxLabel: '',
    secondaryTaxRate: 0,
    discountType: 'percent',
    discountValue: 0,
    items: [
      {
        id: createId('tli'),
        description: 'Consulting Services',
        details: '',
        quantity: 1,
        unit: 'hrs',
        rate: 120,
        taxable: true,
      },
    ],
    notes: profile.defaultNotes,
    terms: profile.defaultTerms,
    enabledGatewayIds: (profile.paymentGateways ?? [])
      .filter((g) => g.enabled)
      .map((g) => g.id),
    includeLogo: true,
    createdAt: now,
    updatedAt: now,
  };
}

function createBlankCatalogItem(): SavedCatalogItem {
  return {
    id: createId('cat'),
    description: '',
    details: '',
    unit: 'hrs',
    rate: 0,
    taxable: true,
    category: 'Services',
  };
}

/**
 * Miniature real-layout thumbnail showing the template's exact accent bar,
 * layout architecture (classic / swiss / ledger), line items, and totals.
 */
function TemplateThumbnail({
  template,
  profile,
}: {
  template: SavedInvoiceTemplate;
  profile: BusinessProfile;
}) {
  const totals = calculateInvoiceTotals({
    items: template.items,
    discountType: template.discountType,
    discountValue: template.discountValue,
    taxRate: template.taxRate,
    secondaryTaxRate: template.secondaryTaxRate,
    shipping: 0,
    amountPaid: 0,
    currency: template.currency,
  });

  const isSwiss = template.layout === 'swiss';
  const isLedger = template.layout === 'ledger';

  return (
    <div
      aria-hidden="true"
      className="bg-[#F6F6F4] p-4 border-b border-zinc-200 flex items-center justify-center"
    >
      <div className="w-full bg-white border border-zinc-200/90 shadow-xs rounded-[2px] overflow-hidden text-[9px] leading-tight text-zinc-800">
        <div
          style={{ backgroundColor: template.accentColor }}
          className={isSwiss ? 'h-1.5 w-full' : 'h-1 w-full'}
        />
        <div className="p-3.5 space-y-2.5">
          <div
            className={`flex items-start justify-between gap-2 pb-2 ${
              isSwiss ? 'border-b border-zinc-900' : 'border-b border-zinc-200'
            }`}
          >
            <div className="min-w-0">
              {template.includeLogo && profile.logoDataUrl ? (
                <img
                  src={profile.logoDataUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-3.5 max-w-[70px] object-contain mb-1"
                />
              ) : null}
              <p className="font-display font-bold text-[10px] text-zinc-950 truncate">
                {profile.name || 'Your Business'}
              </p>
              <p className="text-[8px] text-zinc-400 truncate">
                {template.currency} · {PAYMENT_TERMS_LABELS[template.paymentTerms]}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p
                style={{ color: isSwiss ? '#09090B' : template.accentColor }}
                className="font-display font-bold text-[11px]"
              >
                {DOCUMENT_TYPE_LABELS[template.documentType]}
              </p>
              <p className="font-mono text-[8px] text-zinc-400">INV-001</p>
            </div>
          </div>

          <div className="space-y-1">
            <div
              className={`grid grid-cols-12 text-[7.5px] text-zinc-400 pb-0.5 ${
                isLedger ? 'bg-zinc-50 px-1 py-0.5 border-y border-zinc-200' : 'border-b border-zinc-100'
              }`}
            >
              <span className="col-span-8">Description</span>
              <span className="col-span-4 text-right">Amount</span>
            </div>
            {template.items.slice(0, 2).map((item) => (
              <div key={item.id} className="grid grid-cols-12 gap-1 text-[8px] py-0.5">
                <span className="col-span-8 truncate text-zinc-800 font-medium">
                  {item.description || 'Line item'}
                </span>
                <span className="col-span-4 text-right font-mono tabular-nums text-zinc-600">
                  {formatCurrency(item.quantity * item.rate, template.currency)}
                </span>
              </div>
            ))}
            {template.items.length > 2 && (
              <p className="text-[7.5px] text-zinc-400">
                +{template.items.length - 2} more {template.items.length - 2 === 1 ? 'item' : 'items'}
              </p>
            )}
          </div>

          <div className="pt-1.5 border-t border-zinc-200 flex items-center justify-between">
            <span className="text-[8px] text-zinc-500">
              {template.taxRate > 0 ? `${template.taxLabel} ${template.taxRate}%` : 'Total'}
            </span>
            <span
              style={{ color: template.accentColor }}
              className="font-mono font-bold text-[10px] tabular-nums"
            >
              {formatCurrency(totals.total, template.currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TemplatesStudio({
  templates,
  catalogItems,
  profile,
  onUseTemplate,
  onSaveTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onSaveCatalogItem,
  onDeleteCatalogItem,
}: TemplatesStudioProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [editingTemplate, setEditingTemplate] = useState<SavedInvoiceTemplate | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);

  const [editingCatalog, setEditingCatalog] = useState<SavedCatalogItem | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const unique = new Set<string>(['All']);
    for (const t of templates) {
      if (t.category) unique.add(t.category);
    }
    return Array.from(unique);
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    if (categoryFilter === 'All') return templates;
    return templates.filter((t) => t.category === categoryFilter);
  }, [templates, categoryFilter]);

  const handleTemplateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    if (!editingTemplate.name.trim()) {
      setTemplateError('Please enter a name for this template.');
      return;
    }
    setTemplateError(null);
    onSaveTemplate({
      ...editingTemplate,
      name: editingTemplate.name.trim(),
      category: editingTemplate.category.trim() || 'Custom',
      updatedAt: new Date().toISOString(),
    });
    setEditingTemplate(null);
  };

  const handleCatalogSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingCatalog) return;
    if (!editingCatalog.description.trim()) {
      setCatalogError('Item description is required.');
      return;
    }
    setCatalogError(null);
    onSaveCatalogItem({
      ...editingCatalog,
      description: editingCatalog.description.trim(),
      category: editingCatalog.category.trim() || 'Services',
    });
    setEditingCatalog(null);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-8 sm:space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
            Templates &amp; reusable items
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Save reusable invoice blueprints with pre-filled line items, tax rates, currencies, colors, and payment gateways.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setTemplateError(null);
            setEditingTemplate(createBlankTemplate(profile));
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New template</span>
        </button>
      </div>

      {/* Template Editor Form (when creating/editing a template) */}
      {editingTemplate && (
        <form
          onSubmit={handleTemplateSubmit}
          aria-label="Template editor form"
          className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-6"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-zinc-950">
              {templates.some((t) => t.id === editingTemplate.id)
                ? 'Edit saved template'
                : 'Create reusable template'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingTemplate(null);
                setTemplateError(null);
              }}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tpl-name" className={labelBase}>
                Template name
              </label>
              <input
                id="tpl-name"
                type="text"
                value={editingTemplate.name}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, name: e.target.value })
                }
                placeholder="Cape Town Consulting Retainer"
                aria-invalid={Boolean(templateError)}
                className={inputBase}
              />
              {templateError && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {templateError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="tpl-category" className={labelBase}>
                Category
              </label>
              <input
                id="tpl-category"
                type="text"
                value={editingTemplate.category}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, category: e.target.value })
                }
                placeholder="Retainer, South Africa, Quotes…"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="tpl-doc-type" className={labelBase}>
                Document type
              </label>
              <select
                id="tpl-doc-type"
                value={editingTemplate.documentType}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    documentType: e.target.value as DocumentType,
                  })
                }
                className={inputBase}
              >
                {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((type) => (
                  <option key={type} value={type}>
                    {DOCUMENT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="tpl-desc" className={labelBase}>
                Short description
              </label>
              <input
                id="tpl-desc"
                type="text"
                value={editingTemplate.description}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, description: e.target.value })
                }
                placeholder="When to use this template (e.g. Monthly ZAR VAT billing)"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="tpl-layout" className={labelBase}>
                Layout style
              </label>
              <select
                id="tpl-layout"
                value={editingTemplate.layout}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    layout: e.target.value as InvoiceTemplate,
                  })
                }
                className={inputBase}
              >
                {TEMPLATE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tpl-currency" className={labelBase}>
                Currency
              </label>
              <select
                id="tpl-currency"
                value={editingTemplate.currency}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    currency: e.target.value as CurrencyCode,
                  })
                }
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
              <label htmlFor="tpl-terms" className={labelBase}>
                Payment terms
              </label>
              <select
                id="tpl-terms"
                value={editingTemplate.paymentTerms}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    paymentTerms: e.target.value as PaymentTerms,
                  })
                }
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
              <label htmlFor="tpl-tax-label" className={labelBase}>
                Tax label
              </label>
              <input
                id="tpl-tax-label"
                type="text"
                value={editingTemplate.taxLabel}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, taxLabel: e.target.value })
                }
                placeholder="VAT, Sales Tax, GST"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="tpl-tax-rate" className={labelBase}>
                Tax rate (%)
              </label>
              <input
                id="tpl-tax-rate"
                type="number"
                min={0}
                max={100}
                step="any"
                value={editingTemplate.taxRate}
                onChange={(e) =>
                  setEditingTemplate({
                    ...editingTemplate,
                    taxRate: e.target.value === '' ? 0 : Number(e.target.value),
                  })
                }
                className={`${inputBase} font-mono tabular-nums`}
              />
            </div>

            <div>
              <span className={labelBase}>Accent ink</span>
              <div className="flex items-center gap-2 pt-1">
                {INK_SWATCHES.map((sw) => {
                  const selected =
                    editingTemplate.accentColor.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() =>
                        setEditingTemplate({ ...editingTemplate, accentColor: sw.hex })
                      }
                      aria-label={`Select ${sw.name} ink`}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-6 h-6 rounded-full cursor-pointer ${
                        selected ? 'ring-2 ring-offset-2 ring-zinc-900' : ''
                      }`}
                    />
                  );
                })}
                <input
                  type="color"
                  value={editingTemplate.accentColor}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, accentColor: e.target.value })
                  }
                  aria-label="Custom template accent color"
                  className="w-6 h-6 rounded border border-zinc-300 p-0.5 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Starter Line Items */}
          <div className="space-y-3 pt-2 border-t border-zinc-200">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900">Starter line items</h3>
              <button
                type="button"
                onClick={() =>
                  setEditingTemplate({
                    ...editingTemplate,
                    items: [
                      ...editingTemplate.items,
                      {
                        id: createId('tli'),
                        description: '',
                        details: '',
                        quantity: 1,
                        unit: 'hrs',
                        rate: 0,
                        taxable: true,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add starter item</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {editingTemplate.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-2 items-center bg-zinc-50/70 border border-zinc-200 rounded-md p-3 sm:p-2.5"
                >
                  <div className="col-span-2 sm:col-span-5">
                    <input
                      type="text"
                      aria-label={`Starter item ${idx + 1} description`}
                      value={item.description}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          items: editingTemplate.items.map((it) =>
                            it.id === item.id ? { ...it, description: e.target.value } : it
                          ),
                        })
                      }
                      placeholder="Deliverable or service"
                      className={inputBase}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      aria-label={`Starter item ${idx + 1} quantity`}
                      value={item.quantity}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          items: editingTemplate.items.map((it) =>
                            it.id === item.id
                              ? { ...it, quantity: e.target.value === '' ? 0 : Number(e.target.value) }
                              : it
                          ),
                        })
                      }
                      placeholder="Qty"
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="text"
                      aria-label={`Starter item ${idx + 1} unit`}
                      value={item.unit}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          items: editingTemplate.items.map((it) =>
                            it.id === item.id ? { ...it, unit: e.target.value } : it
                          ),
                        })
                      }
                      placeholder="hrs"
                      className={inputBase}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      aria-label={`Starter item ${idx + 1} rate`}
                      value={item.rate}
                      onChange={(e) =>
                        setEditingTemplate({
                          ...editingTemplate,
                          items: editingTemplate.items.map((it) =>
                            it.id === item.id
                              ? { ...it, rate: e.target.value === '' ? 0 : Number(e.target.value) }
                              : it
                          ),
                        })
                      }
                      placeholder="Rate"
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTemplate({
                          ...editingTemplate,
                          items: editingTemplate.items.filter((it) => it.id !== item.id),
                        })
                      }
                      aria-label={`Remove starter item ${idx + 1}`}
                      className="inline-flex items-center gap-1 p-2 sm:p-1.5 text-xs text-zinc-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      <span className="sm:hidden">Remove</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tpl-notes" className={labelBase}>
                Default notes
              </label>
              <textarea
                id="tpl-notes"
                rows={2}
                value={editingTemplate.notes}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, notes: e.target.value })
                }
                className={inputBase}
              />
            </div>
            <div>
              <label htmlFor="tpl-terms-text" className={labelBase}>
                Default terms
              </label>
              <textarea
                id="tpl-terms-text"
                rows={2}
                value={editingTemplate.terms}
                onChange={(e) =>
                  setEditingTemplate({ ...editingTemplate, terms: e.target.value })
                }
                className={inputBase}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-200">
            <button
              type="button"
              onClick={() => {
                setEditingTemplate(null);
                setTemplateError(null);
              }}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
            >
              Save template
            </button>
          </div>
        </form>
      )}

      {/* Category Filter */}
      <section aria-labelledby="saved-templates-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 id="saved-templates-heading" className="font-display text-lg font-semibold text-zinc-950">
            Saved invoice templates
          </h2>
          <div
            role="group"
            aria-label="Filter templates by category"
            className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto no-scrollbar max-w-full"
          >
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  aria-pressed={active}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Templates Grid with Miniature Previews */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredTemplates.map((tpl) => {
            const isConfirming = confirmDeleteTplId === tpl.id;
            return (
              <article
                key={tpl.id}
                className="bg-white border border-zinc-200 rounded-lg overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <TemplateThumbnail template={tpl} profile={profile} />
                  <div className="p-5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-base font-semibold text-zinc-950">
                        {tpl.name}
                      </h3>
                      <span className="font-mono text-xs text-zinc-500 whitespace-nowrap shrink-0">
                        {tpl.currency}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {tpl.description || 'Reusable invoice configuration with saved style and items.'}
                    </p>
                    <p className="text-xs text-zinc-500 pt-1">
                      {tpl.category}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {TEMPLATE_OPTIONS.find((o) => o.id === tpl.layout)?.label}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {tpl.items.length} {tpl.items.length === 1 ? 'item' : 'items'}
                      {tpl.taxRate > 0 ? ` · ${tpl.taxLabel} ${tpl.taxRate}%` : ''}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-zinc-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Use template</span>
                  </button>

                  {isConfirming ? (
                    <div className="inline-flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTemplate(tpl.id);
                          setConfirmDeleteTplId(null);
                        }}
                        className="font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTplId(null)}
                        className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateError(null);
                          setEditingTemplate({
                            ...tpl,
                            items: tpl.items.map((item) => ({ ...item })),
                          });
                        }}
                        aria-label={`Edit template ${tpl.name}`}
                        className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateTemplate(tpl.id)}
                        aria-label={`Duplicate template ${tpl.name}`}
                        className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTplId(tpl.id)}
                        aria-label={`Delete template ${tpl.name}`}
                        className="p-1.5 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Reusable Line-Item Catalog */}
      <section aria-labelledby="catalog-heading" className="pt-8 border-t border-zinc-200 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 id="catalog-heading" className="font-display text-lg font-semibold text-zinc-950">
              Saved line items &amp; services
            </h2>
            <p className="text-xs text-zinc-600 mt-0.5">
              Drop recurring services, day rates, or products into any invoice with one click from the Editor.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCatalogError(null);
              setEditingCatalog(createBlankCatalogItem());
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add saved item</span>
          </button>
        </div>

        {editingCatalog && (
          <form
            onSubmit={handleCatalogSubmit}
            className="bg-white border border-zinc-200 rounded-lg p-5 space-y-4"
          >
            <datalist id="catalog-units">
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-5">
                <label htmlFor="cat-desc" className={labelBase}>
                  Service or product name
                </label>
                <input
                  id="cat-desc"
                  type="text"
                  value={editingCatalog.description}
                  onChange={(e) =>
                    setEditingCatalog({ ...editingCatalog, description: e.target.value })
                  }
                  placeholder="Monthly Maintenance Retainer"
                  className={inputBase}
                />
                {catalogError && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {catalogError}
                  </p>
                )}
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="cat-category" className={labelBase}>
                  Category
                </label>
                <input
                  id="cat-category"
                  type="text"
                  value={editingCatalog.category}
                  onChange={(e) =>
                    setEditingCatalog({ ...editingCatalog, category: e.target.value })
                  }
                  placeholder="Consulting"
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="cat-unit" className={labelBase}>
                  Unit
                </label>
                <input
                  id="cat-unit"
                  type="text"
                  list="catalog-units"
                  value={editingCatalog.unit}
                  onChange={(e) =>
                    setEditingCatalog({ ...editingCatalog, unit: e.target.value })
                  }
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="cat-rate" className={labelBase}>
                  Rate
                </label>
                <input
                  id="cat-rate"
                  type="number"
                  min={0}
                  step="any"
                  value={editingCatalog.rate}
                  onChange={(e) =>
                    setEditingCatalog({
                      ...editingCatalog,
                      rate: e.target.value === '' ? 0 : Number(e.target.value),
                    })
                  }
                  className={`${inputBase} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-9">
                <label htmlFor="cat-details" className={labelBase}>
                  Default detail description <span className="text-zinc-400 font-normal">(optional)</span>
                </label>
                <input
                  id="cat-details"
                  type="text"
                  value={editingCatalog.details}
                  onChange={(e) =>
                    setEditingCatalog({ ...editingCatalog, details: e.target.value })
                  }
                  placeholder="Scope or deliverables included"
                  className={inputBase}
                />
              </div>
              <div className="sm:col-span-3 flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCatalog(null)}
                  className="px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
                >
                  Save item
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          {catalogItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              No saved line items yet. Add frequently billed services to reuse across invoices.
            </div>
          ) : (
            <>
              {/* Mobile Saved Catalog Cards */}
              <div className="md:hidden divide-y divide-zinc-200">
                {catalogItems.map((item) => (
                  <div key={item.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm text-zinc-950 break-words">
                        {item.description}
                      </p>
                      {item.details && (
                        <p className="text-xs text-zinc-500 mt-0.5 break-words">{item.details}</p>
                      )}
                      <p className="text-xs text-zinc-500 mt-1.5">
                        <span>{item.category}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span className="font-mono font-medium text-zinc-900 tabular-nums">
                          {formatCurrency(item.rate, profile.defaultCurrency)}
                          {item.unit ? ` / ${item.unit}` : ''}
                        </span>
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogError(null);
                          setEditingCatalog({ ...item });
                        }}
                        aria-label={`Edit saved item ${item.description}`}
                        className="p-2 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCatalogItem(item.id)}
                        aria-label={`Delete saved item ${item.description}`}
                        className="p-2 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Saved Catalog Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium text-zinc-500">
                      <th className="py-3 pl-5 pr-3 font-medium">Item</th>
                      <th className="py-3 px-3 font-medium">Category</th>
                      <th className="py-3 px-3 text-right font-medium">Default rate</th>
                      <th className="py-3 pl-3 pr-5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/80 text-sm">
                    {catalogItems.map((item) => (
                      <tr key={item.id} className="hover:bg-zinc-50/80">
                        <td className="py-3 pl-5 pr-3">
                          <p className="font-medium text-zinc-950">{item.description}</p>
                          {item.details && (
                            <p className="text-xs text-zinc-500">{item.details}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-zinc-600 whitespace-nowrap">
                          {item.category}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-sm tabular-nums text-zinc-900 whitespace-nowrap">
                          {formatCurrency(item.rate, profile.defaultCurrency)}
                          {item.unit ? (
                            <span className="text-xs text-zinc-400 ml-1">/ {item.unit}</span>
                          ) : null}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCatalogError(null);
                                setEditingCatalog({ ...item });
                              }}
                              aria-label={`Edit saved item ${item.description}`}
                              className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCatalogItem(item.id)}
                              aria-label={`Delete saved item ${item.description}`}
                              className="p-1.5 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
