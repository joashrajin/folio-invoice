import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  CurrencyCode,
  GatewayRegion,
  PaymentGatewayAccount,
  PaymentGatewayProvider,
} from '../types/invoice';
import {
  PAYMENT_GATEWAY_CATALOG,
  SOUTH_AFRICAN_BANKS,
  findSaBankBranchCode,
  getGatewayCatalogEntry,
  resolveGatewayPaymentUrl,
} from '../utils/paymentGateways';
import { createId } from '../utils/invoiceMath';

interface PaymentGatewaysPanelProps {
  gateways: PaymentGatewayAccount[];
  defaultCurrency: CurrencyCode;
  onChangeGateways: (next: PaymentGatewayAccount[]) => void;
}

const inputBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none transition-colors';
const labelBase = 'block text-xs font-medium text-zinc-700 mb-1.5';

export function PaymentGatewaysPanel({
  gateways,
  defaultCurrency,
  onChangeGateways,
}: PaymentGatewaysPanelProps) {
  const [regionFilter, setRegionFilter] = useState<'all' | GatewayRegion>('all');

  const catalogFiltered = useMemo(() => {
    if (regionFilter === 'all') return PAYMENT_GATEWAY_CATALOG;
    return PAYMENT_GATEWAY_CATALOG.filter((entry) => entry.region === regionFilter);
  }, [regionFilter]);

  const addGateway = (provider: PaymentGatewayProvider) => {
    const meta = getGatewayCatalogEntry(provider);
    const isSaEft = provider === 'sa_eft';
    const next: PaymentGatewayAccount = {
      id: createId(`gw_${provider}`),
      provider,
      enabled: true,
      label: meta.name,
      paymentUrlOrHandle: '',
      merchantId: isSaEft ? SOUTH_AFRICAN_BANKS[0].name : '',
      secondaryRef: isSaEft ? SOUTH_AFRICAN_BANKS[0].universalBranchCode : '',
      instructions: meta.defaultInstructions,
      showQrCode: meta.supportsQr,
    };
    onChangeGateways([next, ...gateways]);
  };

  const updateGateway = (id: string, partial: Partial<PaymentGatewayAccount>) => {
    onChangeGateways(
      gateways.map((gw) => (gw.id === id ? { ...gw, ...partial } : gw))
    );
  };

  const removeGateway = (id: string) => {
    onChangeGateways(gateways.filter((gw) => gw.id !== id));
  };

  return (
    <section aria-labelledby="bp-gateways" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 id="bp-gateways" className="font-display text-base font-semibold text-zinc-950">
            Payment gateways (South Africa &amp; Global)
          </h2>
          <p className="text-xs text-zinc-600 mt-1">
            Add your public payment links, SnapScan code, PayFast Pay Now ID, or South African EFT details. Clients see clickable payment buttons and scannable QR codes right on your invoices. Never paste private API secret keys here.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter available payment gateways by region"
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-md w-full sm:w-auto shrink-0"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'south_africa', label: 'South Africa' },
              { id: 'global', label: 'Global' },
            ] as const
          ).map((opt) => {
            const active = regionFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRegionFilter(opt.id)}
                aria-pressed={active}
                className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 sm:py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Add Gateway Quick Picker */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-zinc-700">Add a gateway</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {catalogFiltered.map((entry) => {
            const alreadyAdded = gateways.some((g) => g.provider === entry.provider);
            return (
              <div
                key={entry.provider}
                className="flex items-start justify-between gap-3 p-3 rounded-md border border-zinc-200 bg-zinc-50/50"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-900">
                    {entry.name}
                    <span className="font-normal text-zinc-500"> · {entry.regionLabel}</span>
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                    {entry.methodsSummary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addGateway(entry.provider)}
                  aria-label={`Add ${entry.name} gateway`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>{alreadyAdded ? 'Add another' : 'Add'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Configured Gateways List */}
      <div className="space-y-4">
        <p className="text-xs font-medium text-zinc-700">
          Configured gateways ({gateways.length})
        </p>

        {gateways.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 border border-dashed border-zinc-300 rounded-md text-center">
            No payment gateways added yet. Pick any South African or global provider above.
          </p>
        ) : (
          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg bg-white">
            {gateways.map((gw) => {
              const meta = getGatewayCatalogEntry(gw.provider);
              const sampleResolved = resolveGatewayPaymentUrl(gw, {
                balanceDue: 1250,
                currency: defaultCurrency,
                invoiceNumber: 'INV-2026-004',
              });

              return (
                <div key={gw.id} className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={gw.enabled}
                          onChange={(e) =>
                            updateGateway(gw.id, { enabled: e.target.checked })
                          }
                          className="w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <span className="text-sm font-semibold text-zinc-950">
                          {gw.label || meta.name}
                        </span>
                      </label>
                      <span className="text-xs text-zinc-500">
                        {meta.name} · {meta.regionLabel}
                        {gw.enabled ? ' · Active' : ' · Paused'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeGateway(gw.id)}
                      aria-label={`Remove ${gw.label || meta.name}`}
                      className="inline-flex items-center gap-1 py-1 text-xs text-zinc-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor={`gw-label-${gw.id}`} className={labelBase}>
                        Display name on invoice
                      </label>
                      <input
                        id={`gw-label-${gw.id}`}
                        type="text"
                        value={gw.label}
                        onChange={(e) => updateGateway(gw.id, { label: e.target.value })}
                        placeholder={meta.name}
                        className={inputBase}
                      />
                    </div>

                    {gw.provider === 'sa_eft' ? (
                      <>
                        <div>
                          <label htmlFor={`gw-bank-${gw.id}`} className={labelBase}>
                            South African Bank
                          </label>
                          <select
                            id={`gw-bank-${gw.id}`}
                            value={gw.merchantId}
                            onChange={(e) => {
                              const bankName = e.target.value;
                              const branch = findSaBankBranchCode(bankName) ?? gw.secondaryRef;
                              updateGateway(gw.id, {
                                merchantId: bankName,
                                secondaryRef: branch,
                              });
                            }}
                            className={inputBase}
                          >
                            {SOUTH_AFRICAN_BANKS.map((bank) => (
                              <option key={bank.name} value={bank.name}>
                                {bank.name} ({bank.universalBranchCode})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor={`gw-primary-${gw.id}`} className={labelBase}>
                            {meta.primaryFieldLabel}
                          </label>
                          <input
                            id={`gw-primary-${gw.id}`}
                            type="text"
                            value={gw.paymentUrlOrHandle}
                            onChange={(e) =>
                              updateGateway(gw.id, { paymentUrlOrHandle: e.target.value })
                            }
                            placeholder={meta.primaryPlaceholder}
                            className={`${inputBase} font-mono`}
                          />
                        </div>

                        <div>
                          <label htmlFor={`gw-branch-${gw.id}`} className={labelBase}>
                            {meta.secondaryRefLabel}
                          </label>
                          <input
                            id={`gw-branch-${gw.id}`}
                            type="text"
                            value={gw.secondaryRef}
                            onChange={(e) =>
                              updateGateway(gw.id, { secondaryRef: e.target.value })
                            }
                            placeholder={meta.secondaryRefPlaceholder}
                            className={`${inputBase} font-mono`}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label htmlFor={`gw-primary-${gw.id}`} className={labelBase}>
                            {meta.primaryFieldLabel}
                          </label>
                          <input
                            id={`gw-primary-${gw.id}`}
                            type="text"
                            value={gw.paymentUrlOrHandle}
                            onChange={(e) =>
                              updateGateway(gw.id, { paymentUrlOrHandle: e.target.value })
                            }
                            placeholder={meta.primaryPlaceholder}
                            className={`${inputBase} font-mono text-xs`}
                          />
                        </div>

                        {meta.merchantIdLabel && (
                          <div>
                            <label htmlFor={`gw-merchant-${gw.id}`} className={labelBase}>
                              {meta.merchantIdLabel}
                            </label>
                            <input
                              id={`gw-merchant-${gw.id}`}
                              type="text"
                              value={gw.merchantId}
                              onChange={(e) =>
                                updateGateway(gw.id, { merchantId: e.target.value })
                              }
                              placeholder={meta.merchantIdPlaceholder}
                              className={`${inputBase} font-mono`}
                            />
                          </div>
                        )}

                        {meta.secondaryRefLabel && (
                          <div>
                            <label htmlFor={`gw-secondary-${gw.id}`} className={labelBase}>
                              {meta.secondaryRefLabel}
                            </label>
                            <input
                              id={`gw-secondary-${gw.id}`}
                              type="text"
                              value={gw.secondaryRef}
                              onChange={(e) =>
                                updateGateway(gw.id, { secondaryRef: e.target.value })
                              }
                              placeholder={meta.secondaryRefPlaceholder}
                              className={`${inputBase} font-mono`}
                            />
                          </div>
                        )}
                      </>
                    )}

                    <div className="sm:col-span-2">
                      <label htmlFor={`gw-note-${gw.id}`} className={labelBase}>
                        Client payment note
                      </label>
                      <input
                        id={`gw-note-${gw.id}`}
                        type="text"
                        value={gw.instructions}
                        onChange={(e) =>
                          updateGateway(gw.id, { instructions: e.target.value })
                        }
                        placeholder={meta.defaultInstructions}
                        className={inputBase}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 pt-1 text-xs min-w-0">
                    {meta.supportsQr ? (
                      <label className="inline-flex items-center gap-2 text-zinc-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={gw.showQrCode}
                          onChange={(e) =>
                            updateGateway(gw.id, { showQrCode: e.target.checked })
                          }
                          className="w-4 h-4 rounded border-zinc-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                        />
                        <span>Render scannable QR code on invoice PDF</span>
                      </label>
                    ) : (
                      <span className="text-zinc-500">
                        Universal branch code auto-fills for instant EFT accuracy
                      </span>
                    )}

                    {sampleResolved.url && (
                      <span className="font-mono text-[11px] text-zinc-500 break-all sm:truncate sm:max-w-md min-w-0">
                        Preview link: {sampleResolved.url}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
