import { useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, FilePlus2, Pencil, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import type {
  ClientRecord,
  CurrencyCode,
  Invoice,
  LineItem,
  PaymentTerms,
  RecurringFrequency,
} from '../types/invoice';
import {
  CURRENCIES,
  PAYMENT_TERMS_LABELS,
  createId,
  formatCurrency,
  formatDisplayDate,
  getTodayIsoDate,
} from '../utils/invoiceMath';
import { findLastInvoiceForClient } from '../utils/saCompliance';

interface ClientsDirectoryProps {
  clients: ClientRecord[];
  invoices: Invoice[];
  dueRecurringClients: ClientRecord[];
  defaultCurrency: CurrencyCode;
  defaultPaymentTerms: PaymentTerms;
  onSaveClient: (client: ClientRecord) => void;
  onDeleteClient: (clientId: string) => void;
  onCreateInvoiceForClient: (client: ClientRecord) => void;
  onBillClientAgain: (client: ClientRecord) => void;
  onCreateRecurringDraft: (client: ClientRecord) => void;
}

const inputBase =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none transition-colors';

const labelBase = 'block text-xs font-medium text-zinc-700 mb-1.5';

const RECURRING_LABELS: Record<RecurringFrequency, string> = {
  none: 'No repeat reminder',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

function makeEmptyClient(
  defaultCurrency: CurrencyCode,
  defaultPaymentTerms: PaymentTerms
): ClientRecord {
  return {
    id: createId('cli'),
    name: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    taxId: '',
    defaultCurrency,
    defaultPaymentTerms,
    defaultItems: [],
    recurringSchedule: 'none',
    nextBillingDate: '',
    notes: '',
    createdAt: new Date().toISOString(),
  };
}

export function ClientsDirectory({
  clients,
  invoices,
  dueRecurringClients,
  defaultCurrency,
  defaultPaymentTerms,
  onSaveClient,
  onDeleteClient,
  onCreateInvoiceForClient,
  onBillClientAgain,
  onCreateRecurringDraft,
}: ClientsDirectoryProps) {
  const [query, setQuery] = useState('');
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [clients, query]);

  const handleAddDefaultItem = () => {
    if (!editingClient) return;
    const nextItem: LineItem = {
      id: createId('cdi'),
      description: '',
      details: '',
      quantity: 1,
      unit: 'hrs',
      rate: 0,
      taxable: true,
    };
    setEditingClient({
      ...editingClient,
      defaultItems: [...(editingClient.defaultItems ?? []), nextItem],
    });
  };

  const handleUpdateDefaultItem = (itemId: string, partial: Partial<LineItem>) => {
    if (!editingClient) return;
    setEditingClient({
      ...editingClient,
      defaultItems: (editingClient.defaultItems ?? []).map((item) =>
        item.id === itemId ? { ...item, ...partial } : item
      ),
    });
  };

  const handleRemoveDefaultItem = (itemId: string) => {
    if (!editingClient) return;
    setEditingClient({
      ...editingClient,
      defaultItems: (editingClient.defaultItems ?? []).filter((item) => item.id !== itemId),
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    if (!editingClient.name.trim()) {
      setFormError('Client or company name is required.');
      return;
    }
    setFormError(null);
    const cleanedItems = (editingClient.defaultItems ?? []).filter((item) =>
      item.description.trim()
    );
    const schedule = editingClient.recurringSchedule ?? 'none';
    onSaveClient({
      ...editingClient,
      name: editingClient.name.trim(),
      defaultItems: cleanedItems,
      recurringSchedule: schedule,
      nextBillingDate:
        schedule === 'none' ? '' : editingClient.nextBillingDate || getTodayIsoDate(),
    });
    setEditingClient(null);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
            Repeat Clients
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Save regular customers with their usual items and repeat schedule — bill them again in one tap.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setEditingClient(makeEmptyClient(defaultCurrency, defaultPaymentTerms));
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add client</span>
        </button>
      </div>

      {/* Recurring Drafts Due Banner (never auto-sends) */}
      {dueRecurringClients.length > 0 && (
        <section
          aria-label="Recurring drafts due"
          className="bg-white border border-zinc-200 border-l-4 border-l-[#1D4ED8] rounded-lg p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold text-zinc-950">
                Recurring drafts ready ({dueRecurringClients.length})
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              Creates a draft to review — Folio never sends invoices automatically.
            </p>
          </div>

          <div className="divide-y divide-zinc-200/80 border-t border-zinc-100">
            {dueRecurringClients.map((client) => (
              <div
                key={client.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-950 truncate">{client.name}</p>
                  <p className="text-xs text-zinc-500">
                    {RECURRING_LABELS[client.recurringSchedule ?? 'monthly']} · Due{' '}
                    {client.nextBillingDate ? formatDisplayDate(client.nextBillingDate) : 'today'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateRecurringDraft(client)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create draft</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Client Form */}
      {editingClient && (
        <form
          onSubmit={handleSubmit}
          aria-label="Client details form"
          className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-zinc-950">
              {clients.some((c) => c.id === editingClient.id) ? 'Edit client' : 'New client'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingClient(null);
                setFormError(null);
              }}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="client-name" className={labelBase}>
                Client or company name
              </label>
              <input
                id="client-name"
                type="text"
                value={editingClient.name}
                onChange={(e) => setEditingClient({ ...editingClient, name: e.target.value })}
                placeholder="Bayside Coffee Roasters"
                aria-invalid={Boolean(formError)}
                aria-describedby={formError ? 'client-name-error' : undefined}
                className={inputBase}
              />
              {formError && (
                <p id="client-name-error" role="alert" className="mt-1 text-xs text-red-700">
                  {formError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="client-contact" className={labelBase}>
                Contact person
              </label>
              <input
                id="client-contact"
                type="text"
                value={editingClient.contactName}
                onChange={(e) =>
                  setEditingClient({ ...editingClient, contactName: e.target.value })
                }
                placeholder="Thabo Ndlovu"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="client-phone" className={labelBase}>
                WhatsApp / phone
              </label>
              <input
                id="client-phone"
                type="tel"
                value={editingClient.phone}
                onChange={(e) => setEditingClient({ ...editingClient, phone: e.target.value })}
                placeholder="082 555 0100"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="client-email" className={labelBase}>
                Email
              </label>
              <input
                id="client-email"
                type="email"
                value={editingClient.email}
                onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })}
                placeholder="accounts@client.co.za"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="client-tax-id" className={labelBase}>
                Client VAT number <span className="text-zinc-400 font-normal">(optional)</span>
              </label>
              <input
                id="client-tax-id"
                type="text"
                value={editingClient.taxId}
                onChange={(e) => setEditingClient({ ...editingClient, taxId: e.target.value })}
                placeholder="4120..."
                className={`${inputBase} font-mono`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="client-currency" className={labelBase}>
                  Currency
                </label>
                <select
                  id="client-currency"
                  value={editingClient.defaultCurrency}
                  onChange={(e) =>
                    setEditingClient({
                      ...editingClient,
                      defaultCurrency: e.target.value as CurrencyCode,
                    })
                  }
                  className={inputBase}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="client-terms" className={labelBase}>
                  Payment terms
                </label>
                <select
                  id="client-terms"
                  value={editingClient.defaultPaymentTerms}
                  onChange={(e) =>
                    setEditingClient({
                      ...editingClient,
                      defaultPaymentTerms: e.target.value as PaymentTerms,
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
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="client-address" className={labelBase}>
                Billing address
              </label>
              <textarea
                id="client-address"
                rows={2}
                value={editingClient.address}
                onChange={(e) => setEditingClient({ ...editingClient, address: e.target.value })}
                placeholder="Street, suburb, city, postal code"
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="client-notes" className={labelBase}>
                Internal notes
              </label>
              <textarea
                id="client-notes"
                rows={2}
                value={editingClient.notes}
                onChange={(e) => setEditingClient({ ...editingClient, notes: e.target.value })}
                placeholder="Prefers WhatsApp on the 1st"
                className={inputBase}
              />
            </div>
          </div>

          {/* Default Repeat Line Items */}
          <div className="pt-4 border-t border-zinc-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-900">
                  Saved default items (for 1-tap billing)
                </h3>
                <p className="text-xs text-zinc-500">
                  Pre-filled automatically when you start a new invoice for this client.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddDefaultItem}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] self-start sm:self-auto cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add default item</span>
              </button>
            </div>

            {(editingClient.defaultItems ?? []).length > 0 && (
              <div className="space-y-2.5">
                {(editingClient.defaultItems ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-2 items-center bg-zinc-50/70 p-2.5 rounded-md border border-zinc-200"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <label htmlFor={`def-desc-${item.id}`} className="sr-only">
                        Default item description
                      </label>
                      <input
                        id={`def-desc-${item.id}`}
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          handleUpdateDefaultItem(item.id, { description: e.target.value })
                        }
                        placeholder="Monthly retainer or service"
                        className={inputBase}
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label htmlFor={`def-qty-${item.id}`} className="sr-only">
                        Quantity
                      </label>
                      <input
                        id={`def-qty-${item.id}`}
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={item.quantity}
                        onChange={(e) =>
                          handleUpdateDefaultItem(item.id, {
                            quantity: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder="Qty"
                        className={`${inputBase} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-3">
                      <label htmlFor={`def-rate-${item.id}`} className="sr-only">
                        Rate
                      </label>
                      <input
                        id={`def-rate-${item.id}`}
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={item.rate}
                        onChange={(e) =>
                          handleUpdateDefaultItem(item.id, {
                            rate: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        placeholder="Rate"
                        className={`${inputBase} font-mono tabular-nums`}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveDefaultItem(item.id)}
                        aria-label="Remove default item"
                        className="p-2 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Recurring Schedule */}
          <div className="pt-4 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="client-recurring" className={labelBase}>
                Repeat billing reminder
              </label>
              <select
                id="client-recurring"
                value={editingClient.recurringSchedule ?? 'none'}
                onChange={(e) => {
                  const nextSchedule = e.target.value as RecurringFrequency;
                  setEditingClient({
                    ...editingClient,
                    recurringSchedule: nextSchedule,
                    nextBillingDate:
                      nextSchedule === 'none'
                        ? ''
                        : editingClient.nextBillingDate || getTodayIsoDate(),
                  });
                }}
                className={inputBase}
              >
                {(Object.keys(RECURRING_LABELS) as RecurringFrequency[]).map((freq) => (
                  <option key={freq} value={freq}>
                    {RECURRING_LABELS[freq]}
                  </option>
                ))}
              </select>
            </div>

            {(editingClient.recurringSchedule ?? 'none') !== 'none' && (
              <div>
                <label htmlFor="client-next-bill" className={labelBase}>
                  Next billing date
                </label>
                <input
                  id="client-next-bill"
                  type="date"
                  value={editingClient.nextBillingDate ?? ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, nextBillingDate: e.target.value })
                  }
                  className={`${inputBase} font-mono text-sm sm:text-xs`}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-200">
            <button
              type="button"
              onClick={() => {
                setEditingClient(null);
                setFormError(null);
              }}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
            >
              Save client
            </button>
          </div>
        </form>
      )}

      {/* Search Bar */}
      <div className="relative w-full md:w-80">
        <Search
          className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <label htmlFor="client-search" className="sr-only">
          Search clients
        </label>
        <input
          id="client-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search clients…"
          className="w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none"
        />
      </div>

      {/* Clients List */}
      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 sm:p-12 text-center space-y-3">
            <p className="font-display text-base font-semibold text-zinc-900">
              {clients.length === 0 ? 'No saved clients yet' : 'No matching clients'}
            </p>
            <p className="text-sm text-zinc-500">
              {clients.length === 0
                ? 'Add your regular clients here with their usual items so you can bill them again in seconds.'
                : 'Try a different search term.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Client Cards */}
            <div className="md:hidden divide-y divide-zinc-200">
              {filtered.map((client) => {
                const isConfirming = confirmDeleteId === client.id;
                const lastInv = findLastInvoiceForClient(invoices, client);
                const defaultTotal = (client.defaultItems ?? []).reduce(
                  (sum, item) => sum + item.quantity * item.rate,
                  0
                );

                return (
                  <article key={client.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-zinc-950 break-words">
                          {client.name}
                        </p>
                        {client.contactName && (
                          <p className="text-xs text-zinc-700 mt-0.5">{client.contactName}</p>
                        )}
                        {(client.phone || client.email) && (
                          <p className="text-xs text-zinc-500 break-all mt-0.5">
                            {client.phone || client.email}
                          </p>
                        )}
                        {(client.defaultItems?.length ?? 0) > 0 && (
                          <p className="text-xs text-zinc-600 mt-1">
                            {client.defaultItems!.length}{' '}
                            {client.defaultItems!.length === 1 ? 'default item' : 'default items'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatCurrency(defaultTotal, client.defaultCurrency)}
                            </span>
                          </p>
                        )}
                        {client.recurringSchedule && client.recurringSchedule !== 'none' && (
                          <p className="text-[11px] text-[#1D4ED8] mt-0.5">
                            {RECURRING_LABELS[client.recurringSchedule]}
                            {client.nextBillingDate
                              ? ` · next ${formatDisplayDate(client.nextBillingDate)}`
                              : ''}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-xs font-medium text-zinc-900 block">
                          {client.defaultCurrency}
                        </span>
                        <span className="text-[11px] text-zinc-500 block mt-0.5">
                          {PAYMENT_TERMS_LABELS[client.defaultPaymentTerms]}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                      <button
                        type="button"
                        onClick={() =>
                          lastInv ? onBillClientAgain(client) : onCreateInvoiceForClient(client)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md cursor-pointer"
                      >
                        {lastInv ? (
                          <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{lastInv ? 'Bill again' : 'New invoice'}</span>
                      </button>

                      {isConfirming ? (
                        <div className="inline-flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteClient(client.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-semibold text-red-700 py-1 cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-zinc-500 py-1 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFormError(null);
                              setEditingClient({
                                ...client,
                                defaultItems: (client.defaultItems ?? []).map((i) => ({ ...i })),
                              });
                            }}
                            aria-label={`Edit ${client.name}`}
                            className="p-2 text-zinc-600 hover:text-zinc-900 rounded cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(client.id)}
                            aria-label={`Delete ${client.name}`}
                            className="p-2 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Clients Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium text-zinc-500">
                    <th className="py-3 pl-5 pr-3 font-medium">Client</th>
                    <th className="py-3 px-3 font-medium">Contact</th>
                    <th className="py-3 px-3 font-medium">Default items</th>
                    <th className="py-3 px-3 font-medium">Schedule</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 text-sm">
                  {filtered.map((client) => {
                    const isConfirming = confirmDeleteId === client.id;
                    const lastInv = findLastInvoiceForClient(invoices, client);
                    const defaultTotal = (client.defaultItems ?? []).reduce(
                      (sum, item) => sum + item.quantity * item.rate,
                      0
                    );
                    return (
                      <tr key={client.id} className="hover:bg-zinc-50/80 transition-colors">
                        <td className="py-3.5 pl-5 pr-3">
                          <p className="font-medium text-zinc-950">{client.name}</p>
                          <p className="text-xs text-zinc-500">
                            {client.defaultCurrency} ·{' '}
                            {PAYMENT_TERMS_LABELS[client.defaultPaymentTerms]}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-zinc-600">
                          <p className="text-zinc-900 font-medium">{client.contactName || '—'}</p>
                          <p className="text-zinc-500">{client.phone || client.email || '—'}</p>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-zinc-600">
                          {(client.defaultItems?.length ?? 0) > 0 ? (
                            <>
                              <p className="text-zinc-900 truncate max-w-[220px]">
                                {client.defaultItems![0].description}
                                {client.defaultItems!.length > 1
                                  ? ` +${client.defaultItems!.length - 1} more`
                                  : ''}
                              </p>
                              <p className="font-mono tabular-nums text-zinc-500">
                                {formatCurrency(defaultTotal, client.defaultCurrency)}
                              </p>
                            </>
                          ) : (
                            <span className="text-zinc-400">None saved</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-zinc-600 whitespace-nowrap">
                          {client.recurringSchedule && client.recurringSchedule !== 'none' ? (
                            <div>
                              <p className="font-medium text-zinc-900">
                                {RECURRING_LABELS[client.recurringSchedule]}
                              </p>
                              {client.nextBillingDate && (
                                <p className="font-mono text-zinc-500">
                                  {formatDisplayDate(client.nextBillingDate)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-zinc-400">On demand</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteClient(client.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                              >
                                Confirm delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  lastInv
                                    ? onBillClientAgain(client)
                                    : onCreateInvoiceForClient(client)
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                              >
                                {lastInv ? (
                                  <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{lastInv ? 'Bill again' : 'New invoice'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormError(null);
                                  setEditingClient({
                                    ...client,
                                    defaultItems: (client.defaultItems ?? []).map((i) => ({
                                      ...i,
                                    })),
                                  });
                                }}
                                aria-label={`Edit ${client.name}`}
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(client.id)}
                                aria-label={`Delete ${client.name}`}
                                className="p-1.5 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
