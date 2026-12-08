import { useEffect, useState, type FormEvent } from 'react';
import type {
  BusinessProfile,
  CurrencyCode,
  InvoiceTemplate,
  PaymentTerms,
} from '../types/invoice';
import { INK_SWATCHES, TEMPLATE_OPTIONS } from '../data/seedData';
import {
  CURRENCIES,
  PAYMENT_TERMS_LABELS,
  formatInvoiceNumber,
} from '../utils/invoiceMath';
import { SOUTH_AFRICAN_BANKS, getGatewayCatalogEntry } from '../utils/paymentGateways';
import { LogoUploader } from './LogoUploader';
import { PaymentGatewaysPanel } from './PaymentGatewaysPanel';

export type ProfileSection = 'identity' | 'preferences' | 'gateways';

interface ProfileViewProps {
  profile: BusinessProfile;
  initialSection?: ProfileSection;
  onSaveProfile: (profile: BusinessProfile, applyToCurrentDraft: boolean) => void;
}

const inputBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none transition-colors';

const labelBase = 'block text-xs font-medium text-zinc-700 mb-1.5';

export function ProfileView({
  profile,
  initialSection = 'identity',
  onSaveProfile,
}: ProfileViewProps) {
  const [draft, setDraft] = useState<BusinessProfile>(profile);
  const [section, setSection] = useState<ProfileSection>(initialSection);
  const [applyToCurrent, setApplyToCurrent] = useState(true);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const patch = (partial: Partial<BusinessProfile>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
  };

  const patchPayment = (partial: Partial<BusinessProfile['paymentDetails']>) => {
    setDraft((prev) => ({
      ...prev,
      paymentDetails: { ...prev.paymentDetails, ...partial },
    }));
  };

  const handleSetVatMode = (isVat: boolean) => {
    patch({
      isVatRegistered: isVat,
      vatModeChosen: true,
      defaultTaxLabel: isVat ? 'VAT' : 'Tax',
      defaultTaxRate: isVat ? (draft.defaultTaxRate > 0 ? draft.defaultTaxRate : 15) : 0,
    });
  };

  const handleSelectSaBank = (bankName: string) => {
    const found = SOUTH_AFRICAN_BANKS.find((b) => b.name === bankName);
    if (found) {
      patchPayment({
        bankName: found.name,
        routingOrSwift: found.universalBranchCode,
      });
    } else {
      patchPayment({ bankName });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft, applyToCurrent);
  };

  const activeGateways = (draft.paymentGateways ?? []).filter((g) => g.enabled);
  const isVat = Boolean(draft.isVatRegistered);
  const initials = (draft.name || 'F')
    .split(/\s+/)
    .filter((part) => /[a-zA-Z0-9]/.test(part))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const sectionTabs: { id: ProfileSection; label: string }[] = [
    { id: 'identity', label: 'Logo & Business' },
    { id: 'preferences', label: 'VAT & Preferences' },
    {
      id: 'gateways',
      label:
        draft.paymentDetails.accountNumber || activeGateways.length > 0
          ? 'EFT & Gateways'
          : 'EFT & Gateways',
    },
  ];

  return (
    <div className="max-w-[960px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      <div className="pb-4 sm:pb-5 border-b border-zinc-200">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
          Your Profile
        </h1>
        <p className="text-sm text-zinc-600 mt-1">
          Save your logo, VAT status, EFT banking details, and payment links once. Every new invoice starts ready to send.
        </p>
      </div>

      {/* Live Saved Profile Summary Strip */}
      <div className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {draft.logoDataUrl ? (
            <div className="w-12 h-12 rounded-md border border-zinc-200 bg-white flex items-center justify-center p-1.5 shrink-0">
              <img
                src={draft.logoDataUrl}
                alt="Your business logo"
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              style={{ backgroundColor: draft.accentColor }}
              className="w-12 h-12 rounded-md text-white font-display font-bold text-base flex items-center justify-center shrink-0"
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <p className="font-display text-base font-semibold text-zinc-950 truncate">
              {draft.name || 'Unnamed business'}
            </p>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              {draft.email || 'Add your billing email below'}
            </p>
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs border-t sm:border-t-0 border-zinc-100 pt-3 sm:pt-0">
          <div>
            <dt className="text-zinc-500">VAT status</dt>
            <dd className="font-semibold text-zinc-950 mt-0.5">
              {isVat ? `VAT (${draft.defaultTaxRate || 15}%)` : 'Non-VAT'}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Currency</dt>
            <dd className="font-mono font-semibold text-zinc-950 mt-0.5">
              {draft.defaultCurrency}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">EFT / Gateways</dt>
            <dd className="font-medium text-zinc-950 mt-0.5 truncate max-w-[180px]">
              {draft.paymentDetails.bankName
                ? `${draft.paymentDetails.bankName.split(' ')[0]} EFT`
                : activeGateways.length > 0
                  ? activeGateways
                      .map((g) => g.label || getGatewayCatalogEntry(g.provider).name)
                      .join(', ')
                  : 'Not set'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Sub-Section Tabs */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-full sm:w-fit"
      >
        {sectionTabs.map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className={`min-h-[40px] sm:min-h-0 px-2.5 sm:px-4 py-2 text-xs font-medium rounded-md transition-colors text-center whitespace-nowrap truncate cursor-pointer ${
                active
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Profile Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-7 space-y-6"
      >
        {/* TAB 1: LOGO & BUSINESS */}
        {section === 'identity' && (
          <div className="space-y-6">
            <section aria-labelledby="profile-logo-heading" className="space-y-4">
              <h2
                id="profile-logo-heading"
                className="font-display text-base font-semibold text-zinc-950"
              >
                Business logo
              </h2>
              <LogoUploader
                idPrefix="profile"
                logoDataUrl={draft.logoDataUrl}
                logoHeightPx={draft.logoHeightPx}
                onChangeLogo={(logoDataUrl) => patch({ logoDataUrl })}
                onChangeLogoHeight={(logoHeightPx) => patch({ logoHeightPx })}
              />
            </section>

            <hr className="border-zinc-200" />

            <section aria-labelledby="profile-business-heading" className="space-y-4">
              <h2
                id="profile-business-heading"
                className="font-display text-base font-semibold text-zinc-950"
              >
                Business details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bp-name" className={labelBase}>
                    Business name
                  </label>
                  <input
                    id="bp-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) => patch({ name: e.target.value })}
                    placeholder="Karoocraft Studio"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label htmlFor="bp-email" className={labelBase}>
                    Billing email
                  </label>
                  <input
                    id="bp-email"
                    type="email"
                    value={draft.email}
                    onChange={(e) => patch({ email: e.target.value })}
                    placeholder="billing@yourbusiness.co.za"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label htmlFor="bp-phone" className={labelBase}>
                    WhatsApp / Phone <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="bp-phone"
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => patch({ phone: e.target.value })}
                    placeholder="082 555 0194"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label htmlFor="bp-website" className={labelBase}>
                    Website <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="bp-website"
                    type="text"
                    value={draft.website}
                    onChange={(e) => patch({ website: e.target.value })}
                    placeholder="yourbusiness.co.za"
                    className={inputBase}
                  />
                </div>
                {isVat && (
                  <div>
                    <label htmlFor="bp-tax-id" className={labelBase}>
                      SARS VAT registration number
                    </label>
                    <input
                      id="bp-tax-id"
                      type="text"
                      value={draft.taxId}
                      onChange={(e) => patch({ taxId: e.target.value })}
                      placeholder="4120123456"
                      className={`${inputBase} font-mono`}
                    />
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Required on South African Tax Invoices (VAT Act s20).
                    </p>
                  </div>
                )}
                <div className={isVat ? '' : 'sm:col-span-2'}>
                  <label htmlFor="bp-address" className={labelBase}>
                    Business address
                  </label>
                  <textarea
                    id="bp-address"
                    rows={2}
                    value={draft.address}
                    onChange={(e) => patch({ address: e.target.value })}
                    placeholder="Street, suburb, city, postal code"
                    className={inputBase}
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: VAT & PREFERENCES */}
        {section === 'preferences' && (
          <div className="space-y-6">
            {/* Explicit VAT vs Non-VAT Mode (M3) */}
            <section aria-labelledby="profile-vat-heading" className="space-y-3">
              <h2
                id="profile-vat-heading"
                className="font-display text-base font-semibold text-zinc-950"
              >
                South African VAT registration
              </h2>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Non-VAT businesses must issue an <strong>Invoice</strong> with no VAT line. Only VAT-registered vendors may issue a <strong>Tax Invoice</strong> and charge 15% VAT. Switching modes later never alters already-issued invoices.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleSetVatMode(false)}
                  aria-pressed={!isVat}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    !isVat
                      ? 'border-[#1D4ED8] bg-blue-50/40'
                      : 'border-zinc-200 bg-white hover:border-zinc-300'
                  }`}
                >
                  <p className="text-sm font-semibold text-zinc-950">Non-VAT business</p>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Prints &ldquo;Invoice&rdquo; with no VAT lines or VAT number.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSetVatMode(true)}
                  aria-pressed={isVat}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    isVat
                      ? 'border-[#1D4ED8] bg-blue-50/40'
                      : 'border-zinc-200 bg-white hover:border-zinc-300'
                  }`}
                >
                  <p className="text-sm font-semibold text-zinc-950">VAT-registered vendor</p>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    Prints &ldquo;Tax Invoice&rdquo; with 15% VAT and SARS compliance checks.
                  </p>
                </button>
              </div>

              <p className="text-[11px] text-zinc-500">
                SA 2026 VAT thresholds: compulsory registration at R2.3m annual turnover; voluntary registration from R120k.
              </p>

              {isVat && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div>
                    <label htmlFor="bp-pref-vat-num" className={labelBase}>
                      SARS VAT number
                    </label>
                    <input
                      id="bp-pref-vat-num"
                      type="text"
                      value={draft.taxId}
                      onChange={(e) => patch({ taxId: e.target.value })}
                      placeholder="4120123456"
                      className={`${inputBase} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="bp-tax-label" className={labelBase}>
                      Tax label
                    </label>
                    <input
                      id="bp-tax-label"
                      type="text"
                      value={draft.defaultTaxLabel}
                      onChange={(e) => patch({ defaultTaxLabel: e.target.value })}
                      placeholder="VAT"
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="bp-tax-rate" className={labelBase}>
                      Default VAT rate (%)
                    </label>
                    <input
                      id="bp-tax-rate"
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      inputMode="decimal"
                      value={draft.defaultTaxRate}
                      onChange={(e) =>
                        patch({
                          defaultTaxRate: e.target.value === '' ? 0 : Number(e.target.value),
                        })
                      }
                      className={`${inputBase} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              )}
            </section>

            <hr className="border-zinc-200" />

            <section aria-labelledby="profile-billing-heading" className="space-y-4">
              <h2
                id="profile-billing-heading"
                className="font-display text-base font-semibold text-zinc-950"
              >
                Currency, payment terms &amp; numbering
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bp-currency" className={labelBase}>
                    Default currency
                  </label>
                  <select
                    id="bp-currency"
                    value={draft.defaultCurrency}
                    onChange={(e) =>
                      patch({ defaultCurrency: e.target.value as CurrencyCode })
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
                  <label htmlFor="bp-terms" className={labelBase}>
                    Default payment terms
                  </label>
                  <select
                    id="bp-terms"
                    value={draft.defaultPaymentTerms}
                    onChange={(e) =>
                      patch({ defaultPaymentTerms: e.target.value as PaymentTerms })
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
                  <label htmlFor="bp-prefix" className={labelBase}>
                    Invoice number prefix
                  </label>
                  <input
                    id="bp-prefix"
                    type="text"
                    value={draft.invoicePrefix}
                    onChange={(e) => patch({ invoicePrefix: e.target.value })}
                    className={`${inputBase} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="bp-next-seq" className={labelBase}>
                    Next sequence number
                  </label>
                  <input
                    id="bp-next-seq"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={draft.nextSequenceNumber}
                    onChange={(e) =>
                      patch({
                        nextSequenceNumber: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                  <p className="mt-1 text-xs text-zinc-500">
                    Next invoice:{' '}
                    <span className="font-mono text-zinc-800">
                      {formatInvoiceNumber(draft.invoicePrefix, draft.nextSequenceNumber)}
                    </span>
                  </p>
                </div>
              </div>
            </section>

            <hr className="border-zinc-200" />

            <section aria-labelledby="profile-style-heading" className="space-y-4">
              <h2
                id="profile-style-heading"
                className="font-display text-base font-semibold text-zinc-950"
              >
                Invoice look &amp; default text
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bp-template" className={labelBase}>
                    Default layout
                  </label>
                  <select
                    id="bp-template"
                    value={draft.defaultTemplate}
                    onChange={(e) =>
                      patch({ defaultTemplate: e.target.value as InvoiceTemplate })
                    }
                    className={inputBase}
                  >
                    {TEMPLATE_OPTIONS.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label} — {tpl.summary}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className={labelBase}>Accent color</span>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                    {INK_SWATCHES.map((swatch) => {
                      const selected =
                        draft.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => patch({ accentColor: swatch.hex })}
                          aria-label={`Set default ${swatch.name} color`}
                          aria-pressed={selected}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-8 h-8 sm:w-7 sm:h-7 rounded-full cursor-pointer transition-transform ${
                            selected
                              ? 'ring-2 ring-offset-2 ring-zinc-900 scale-105'
                              : 'hover:scale-105'
                          }`}
                        />
                      );
                    })}
                    <input
                      type="color"
                      value={draft.accentColor}
                      onChange={(e) => patch({ accentColor: e.target.value })}
                      aria-label="Custom default accent color"
                      className="w-8 h-8 sm:w-7 sm:h-7 rounded border border-zinc-300 cursor-pointer bg-white p-0.5 ml-0.5"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bp-notes" className={labelBase}>
                    Default note to client
                  </label>
                  <textarea
                    id="bp-notes"
                    rows={2}
                    value={draft.defaultNotes}
                    onChange={(e) => patch({ defaultNotes: e.target.value })}
                    placeholder="Thank you for your business."
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="bp-terms-text" className={labelBase}>
                    Default terms &amp; conditions
                  </label>
                  <textarea
                    id="bp-terms-text"
                    rows={2}
                    value={draft.defaultTerms}
                    onChange={(e) => patch({ defaultTerms: e.target.value })}
                    placeholder="Payment is due within 14 days."
                    className={inputBase}
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SA EFT BANKING DETAILS (PRIMARY) + OPTIONAL PAYMENT GATEWAYS */}
        {section === 'gateways' && (
          <div className="space-y-6">
            <section aria-labelledby="bp-eft-heading" className="space-y-4">
              <div>
                <h2
                  id="bp-eft-heading"
                  className="font-display text-base font-semibold text-zinc-950"
                >
                  EFT banking details
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Printed clearly on every invoice and PDF with{' '}
                  <span className="font-mono text-zinc-800">Payment reference: &lt;Invoice #&gt;</span>{' '}
                  so clients can copy and pay straight from their banking app.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bp-sa-bank-select" className={labelBase}>
                    South African bank (auto-fills universal branch code)
                  </label>
                  <select
                    id="bp-sa-bank-select"
                    value={
                      SOUTH_AFRICAN_BANKS.some((b) => b.name === draft.paymentDetails.bankName)
                        ? draft.paymentDetails.bankName
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        handleSelectSaBank(e.target.value);
                      }
                    }}
                    className={inputBase}
                  >
                    {SOUTH_AFRICAN_BANKS.map((bank) => (
                      <option key={bank.name} value={bank.name}>
                        {bank.name} ({bank.universalBranchCode})
                      </option>
                    ))}
                    <option value="__custom__">Other / International bank</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="bp-bank" className={labelBase}>
                    Bank name (shown on invoice)
                  </label>
                  <input
                    id="bp-bank"
                    type="text"
                    value={draft.paymentDetails.bankName}
                    onChange={(e) => patchPayment({ bankName: e.target.value })}
                    placeholder="FNB (First National Bank)"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="bp-holder" className={labelBase}>
                    Account holder
                  </label>
                  <input
                    id="bp-holder"
                    type="text"
                    value={draft.paymentDetails.accountHolder}
                    onChange={(e) => patchPayment({ accountHolder: e.target.value })}
                    placeholder="Karoocraft Studio"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="bp-account" className={labelBase}>
                    Account number / IBAN
                  </label>
                  <input
                    id="bp-account"
                    type="text"
                    value={draft.paymentDetails.accountNumber}
                    onChange={(e) => patchPayment({ accountNumber: e.target.value })}
                    placeholder="62819940211"
                    className={`${inputBase} font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="bp-routing" className={labelBase}>
                    Universal branch code / SWIFT
                  </label>
                  <input
                    id="bp-routing"
                    type="text"
                    value={draft.paymentDetails.routingOrSwift}
                    onChange={(e) => patchPayment({ routingOrSwift: e.target.value })}
                    placeholder="250655"
                    className={`${inputBase} font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="bp-link" className={labelBase}>
                    Optional Pay-Now link (Yoco / PayFast / SnapScan)
                  </label>
                  <input
                    id="bp-link"
                    type="url"
                    value={draft.paymentDetails.paymentLink}
                    onChange={(e) => patchPayment({ paymentLink: e.target.value })}
                    placeholder="https://pay.yoco.com/your-business"
                    className={inputBase}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="bp-instructions" className={labelBase}>
                    Payment instructions
                  </label>
                  <input
                    id="bp-instructions"
                    type="text"
                    value={draft.paymentDetails.instructions}
                    onChange={(e) => patchPayment({ instructions: e.target.value })}
                    placeholder="Please use the invoice number as your EFT payment reference."
                    className={inputBase}
                  />
                </div>
              </div>
            </section>

            <hr className="border-zinc-200" />

            <PaymentGatewaysPanel
              gateways={draft.paymentGateways ?? []}
              defaultCurrency={draft.defaultCurrency}
              onChangeGateways={(paymentGateways) => patch({ paymentGateways })}
            />
          </div>
        )}

        {/* Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-zinc-200">
          <label className="inline-flex items-start sm:items-center gap-2.5 text-xs text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={applyToCurrent}
              onChange={(e) => setApplyToCurrent(e.target.checked)}
              className="mt-0.5 sm:mt-0 w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8] shrink-0"
            />
            <span>
              Apply logo, business details, EFT &amp; preferences to the open draft (never alters already-issued invoices)
            </span>
          </label>

          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-3 sm:py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save profile
          </button>
        </div>
      </form>
    </div>
  );
}
