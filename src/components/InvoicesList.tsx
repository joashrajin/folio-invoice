import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CurrencyCode, Invoice, InvoiceStatus } from '../types/invoice';
import {
  STATUS_LABELS,
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
} from '../utils/invoiceMath';
import {
  getEffectiveInvoiceStatus,
  getInvoiceDocumentTitle,
  isIssuedInvoice,
} from '../utils/saCompliance';

interface InvoicesListProps {
  invoices: Invoice[];
  activeInvoiceId: string;
  defaultCurrency: CurrencyCode;
  todayIso: string;
  showBackupReminder: boolean;
  onOpenInvoice: (invoiceId: string) => void;
  onDuplicateInvoice: (invoiceId: string) => void;
  onUpdateStatus: (invoiceId: string, status: InvoiceStatus) => void;
  onRecordPayment: (invoiceId: string, amountPaid: number) => void;
  onVoidInvoice: (invoiceId: string) => void;
  onDeleteInvoice: (invoiceId: string) => void;
  onSendReminder: (invoice: Invoice) => void;
  onDownloadPdfById: (invoiceId: string) => void;
  onCreateNewInvoice: () => void;
  onExportCsv: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onDismissBackupReminder: () => void;
}

type LedgerFilter = 'all' | 'unpaid' | 'overdue' | 'draft' | 'paid' | 'void';

const STATUS_TEXT_COLOR: Record<InvoiceStatus, string> = {
  draft: 'text-zinc-600',
  sent: 'text-[#1D4ED8]',
  paid: 'text-emerald-700',
  overdue: 'text-red-700',
  void: 'text-zinc-400',
};

const FILTER_OPTIONS: { id: LedgerFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'draft', label: 'Draft' },
  { id: 'paid', label: 'Paid' },
  { id: 'void', label: 'Voided' },
];

export function InvoicesList({
  invoices,
  activeInvoiceId,
  defaultCurrency,
  todayIso,
  showBackupReminder,
  onOpenInvoice,
  onDuplicateInvoice,
  onUpdateStatus,
  onRecordPayment,
  onVoidInvoice,
  onDeleteInvoice,
  onSendReminder,
  onDownloadPdfById,
  onCreateNewInvoice,
  onExportCsv,
  onExportBackup,
  onImportBackup,
  onDismissBackupReminder,
}: InvoicesListProps) {
  const [statusFilter, setStatusFilter] = useState<LedgerFilter>('all');
  const [query, setQuery] = useState('');
  const [confirmActionId, setConfirmActionId] = useState<string | null>(null);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [paymentInput, setPaymentInput] = useState<string>('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const metrics = useMemo(() => {
    const byCurrency = new Map<
      CurrencyCode,
      { billed: number; paid: number; outstanding: number; overdueCount: number }
    >();

    let totalOverdue = 0;
    let totalPaidCount = 0;
    let draftCount = 0;

    for (const inv of invoices) {
      const effectiveStatus = getEffectiveInvoiceStatus(inv, todayIso);
      if (effectiveStatus === 'void') continue;
      if (effectiveStatus === 'draft') {
        draftCount += 1;
        continue;
      }

      const totals = calculateInvoiceTotals(inv);
      const entry = byCurrency.get(inv.currency) ?? {
        billed: 0,
        paid: 0,
        outstanding: 0,
        overdueCount: 0,
      };
      entry.billed += totals.total;
      if (effectiveStatus === 'paid') {
        entry.paid += totals.total;
        totalPaidCount += 1;
      } else {
        entry.paid += Math.min(totals.total, totals.amountPaid);
        entry.outstanding += totals.balanceDue;
      }
      if (effectiveStatus === 'overdue') {
        entry.overdueCount += 1;
        totalOverdue += 1;
      }
      byCurrency.set(inv.currency, entry);
    }

    const currencies = Array.from(byCurrency.keys());
    const primaryCurrency = byCurrency.has(defaultCurrency)
      ? defaultCurrency
      : currencies[0] ?? defaultCurrency;

    const primaryTotals = byCurrency.get(primaryCurrency) ?? {
      billed: 0,
      paid: 0,
      outstanding: 0,
      overdueCount: 0,
    };

    const issuedCount = invoices.filter(
      (i) => i.status !== 'void' && i.status !== 'draft'
    ).length;

    return {
      primaryCurrency,
      hasMultipleCurrencies: currencies.length > 1,
      currencies,
      primaryTotals,
      totalOverdue,
      totalPaidCount,
      issuedCount,
      draftCount,
    };
  }, [invoices, defaultCurrency, todayIso]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      const effectiveStatus = getEffectiveInvoiceStatus(inv, todayIso);
      if (statusFilter === 'unpaid') {
        if (effectiveStatus !== 'sent' && effectiveStatus !== 'overdue') return false;
      } else if (statusFilter !== 'all' && effectiveStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.to.name.toLowerCase().includes(q) ||
        inv.to.email.toLowerCase().includes(q) ||
        inv.poNumber.toLowerCase().includes(q)
      );
    });
  }, [invoices, statusFilter, query, todayIso]);

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
    }
    e.target.value = '';
  };

  const openPaymentBox = (inv: Invoice) => {
    const totals = calculateInvoiceTotals(inv);
    setPayingInvoiceId(inv.id);
    setPaymentInput(String(totals.balanceDue > 0 ? totals.total : totals.amountPaid));
  };

  const submitPayment = (inv: Invoice) => {
    const amount = Number(paymentInput);
    if (!Number.isFinite(amount) || amount < 0) return;
    onRecordPayment(inv.id, amount);
    setPayingInvoiceId(null);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
            Invoices
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Track unpaid balances, send polite WhatsApp reminders, and export CSV for your accountant.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="sr-only"
            aria-label="Import workspace JSON backup"
          />
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>Import</span>
          </button>
        </div>
      </div>

      {/* Gentle 30-day Backup Reminder (SARS 5-year record keeping) */}
      {showBackupReminder && (
        <section
          aria-label="Backup reminder"
          className="bg-white border border-zinc-200 border-l-4 border-l-amber-600 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-950">
                Save a backup copy of your invoices
              </p>
              <p className="text-xs text-zinc-600 mt-0.5">
                Invoices live privately on this device. SARS requires keeping business records for 5 years — save a monthly JSON or CSV copy to Google Drive, iCloud, or email.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportBackup}
              className="px-3 py-1.5 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-md whitespace-nowrap cursor-pointer"
            >
              Backup now
            </button>
            <button
              type="button"
              onClick={onDismissBackupReminder}
              className="px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 whitespace-nowrap cursor-pointer"
            >
              Later
            </button>
          </div>
        </section>
      )}

      {/* Unboxed Typographic KPI Strip */}
      <section
        aria-label="Invoice summary metrics"
        className="bg-white border border-zinc-200 rounded-lg overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200">
          <div className="p-3.5 sm:p-5 border-r border-zinc-200 lg:border-r-0 min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
              Total billed ({metrics.primaryCurrency})
            </p>
            <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums text-zinc-950 break-words">
              {formatCurrency(metrics.primaryTotals.billed, metrics.primaryCurrency)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">
              {metrics.issuedCount} issued
              {metrics.draftCount > 0 ? ` · ${metrics.draftCount} draft` : ''}
            </p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
              Collected ({metrics.primaryCurrency})
            </p>
            <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums text-emerald-700 break-words">
              {formatCurrency(metrics.primaryTotals.paid, metrics.primaryCurrency)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">
              {metrics.totalPaidCount} paid in full
            </p>
          </div>

          <div className="p-3.5 sm:p-5 border-r border-zinc-200 lg:border-r-0 min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-zinc-500 truncate">
              Outstanding ({metrics.primaryCurrency})
            </p>
            <p className="mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums text-zinc-950 break-words">
              {formatCurrency(metrics.primaryTotals.outstanding, metrics.primaryCurrency)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">Open balance due</p>
          </div>

          <div className="p-3.5 sm:p-5 min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-zinc-500">Overdue</p>
            <p
              className={`mt-1 sm:mt-1.5 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                metrics.totalOverdue > 0 ? 'text-red-700' : 'text-zinc-950'
              }`}
            >
              {metrics.totalOverdue}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-zinc-500">
              {metrics.totalOverdue === 0 ? 'All accounts current' : 'Past due date'}
            </p>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div
          role="group"
          aria-label="Filter invoices by status"
          className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg overflow-x-auto no-scrollbar max-w-full"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                aria-pressed={active}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="invoice-search" className="sr-only">
            Search invoices
          </label>
          <input
            id="invoice-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search number, client, or PO…"
            className="w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2.5 sm:py-2 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
      </div>

      {/* Ledger Table / Cards */}
      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="font-display text-base font-semibold text-zinc-900">
              {invoices.length === 0 ? 'No invoices yet' : 'No invoices match your filter'}
            </p>
            <p className="text-sm text-zinc-500 max-w-md mx-auto">
              {invoices.length === 0
                ? 'Create your first invoice with your logo, line items, and EFT details.'
                : 'Try clearing the search box or switching the status filter to All.'}
            </p>
            <div className="pt-2">
              {invoices.length === 0 ? (
                <button
                  type="button"
                  onClick={onCreateNewInvoice}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                >
                  Create first invoice
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setQuery('');
                  }}
                  className="px-4 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Invoice Cards */}
            <div className="md:hidden divide-y divide-zinc-200">
              {filtered.map((inv) => {
                const effectiveStatus = getEffectiveInvoiceStatus(inv, todayIso);
                const totals = calculateInvoiceTotals(inv);
                const isCurrent = inv.id === activeInvoiceId;
                const isConfirming = confirmActionId === inv.id;
                const isIssued = isIssuedInvoice(inv.status);
                const canRemind = effectiveStatus === 'sent' || effectiveStatus === 'overdue';
                const isPaying = payingInvoiceId === inv.id;

                return (
                  <article
                    key={inv.id}
                    className={`p-4 space-y-3 ${isCurrent ? 'bg-blue-50/30' : ''} ${
                      effectiveStatus === 'void' ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <span
                          className={`font-mono text-sm font-semibold block ${
                            effectiveStatus === 'void'
                              ? 'line-through text-zinc-500'
                              : 'text-zinc-950'
                          }`}
                        >
                          {inv.invoiceNumber || 'Untitled'}
                        </span>
                        <span className="text-xs font-medium text-zinc-700 block truncate mt-0.5">
                          {inv.to.name || 'Unnamed client'}
                        </span>
                        <span className="text-[11px] text-zinc-500 block mt-0.5">
                          {getInvoiceDocumentTitle(inv)}
                          {isCurrent ? ' · Editing' : ''} · Due {formatDisplayDate(inv.dueDate)}
                        </span>
                      </button>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                          {effectiveStatus === 'paid' || effectiveStatus === 'void'
                            ? formatCurrency(0, inv.currency)
                            : formatCurrency(totals.balanceDue, inv.currency)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-zinc-500 mt-0.5">
                          Total {formatCurrency(totals.total, inv.currency)}
                        </p>
                      </div>
                    </div>

                    {isPaying && (
                      <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-md space-y-2">
                        <label
                          htmlFor={`mobile-pay-${inv.id}`}
                          className="block text-xs font-medium text-zinc-700"
                        >
                          Total amount received ({inv.currency})
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id={`mobile-pay-${inv.id}`}
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            value={paymentInput}
                            onChange={(e) => setPaymentInput(e.target.value)}
                            className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-base font-mono tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => submitPayment(inv)}
                            className="px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayingInvoiceId(null)}
                            className="px-2 py-2 text-xs text-zinc-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`mobile-status-${inv.id}`} className="sr-only">
                          Status for {inv.invoiceNumber}
                        </label>
                        <select
                          id={`mobile-status-${inv.id}`}
                          value={effectiveStatus}
                          onChange={(e) =>
                            onUpdateStatus(inv.id, e.target.value as InvoiceStatus)
                          }
                          className={`bg-white text-xs font-semibold border border-zinc-200 rounded px-2.5 py-1.5 focus:border-[#1D4ED8] focus:outline-none cursor-pointer ${STATUS_TEXT_COLOR[effectiveStatus]}`}
                        >
                          {(Object.keys(STATUS_LABELS) as InvoiceStatus[]).map((s) => (
                            <option key={s} value={s} className="text-zinc-900">
                              {STATUS_LABELS[s]}
                            </option>
                          ))}
                        </select>

                        {canRemind && (
                          <button
                            type="button"
                            onClick={() => onSendReminder(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remind</span>
                          </button>
                        )}
                      </div>

                      {isConfirming ? (
                        <div className="inline-flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              if (isIssued) {
                                onVoidInvoice(inv.id);
                              } else {
                                onDeleteInvoice(inv.id);
                              }
                              setConfirmActionId(null);
                            }}
                            className="font-semibold text-red-700 py-1 cursor-pointer"
                          >
                            {isIssued ? 'Confirm void' : 'Confirm delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmActionId(null)}
                            className="text-zinc-500 py-1 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {effectiveStatus !== 'paid' && effectiveStatus !== 'void' && (
                            <button
                              type="button"
                              onClick={() => openPaymentBox(inv)}
                              aria-label={`Record payment for ${inv.invoiceNumber}`}
                              className="p-2 text-emerald-700 hover:text-emerald-900 rounded cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDownloadPdfById(inv.id)}
                            aria-label={`Download PDF ${inv.invoiceNumber}`}
                            className="p-2 text-zinc-600 hover:text-zinc-900 rounded cursor-pointer"
                          >
                            <Download className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateInvoice(inv.id)}
                            aria-label={`Duplicate ${inv.invoiceNumber}`}
                            className="p-2 text-zinc-600 hover:text-zinc-900 rounded cursor-pointer"
                          >
                            <Copy className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {effectiveStatus !== 'void' && (
                            <button
                              type="button"
                              onClick={() => setConfirmActionId(inv.id)}
                              aria-label={
                                isIssued
                                  ? `Void ${inv.invoiceNumber}`
                                  : `Delete ${inv.invoiceNumber}`
                              }
                              className="p-2 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                            >
                              {isIssued ? (
                                <Ban className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium text-zinc-500">
                    <th className="py-3 pl-5 pr-3 font-medium">Number</th>
                    <th className="py-3 px-3 font-medium">Client</th>
                    <th className="py-3 px-3 font-medium">Issued / Due</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 text-right font-medium">Total</th>
                    <th className="py-3 px-3 text-right font-medium">Balance due</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 text-sm">
                  {filtered.map((inv) => {
                    const effectiveStatus = getEffectiveInvoiceStatus(inv, todayIso);
                    const totals = calculateInvoiceTotals(inv);
                    const isCurrent = inv.id === activeInvoiceId;
                    const isConfirming = confirmActionId === inv.id;
                    const isIssued = isIssuedInvoice(inv.status);
                    const canRemind = effectiveStatus === 'sent' || effectiveStatus === 'overdue';
                    const isPaying = payingInvoiceId === inv.id;

                    return (
                      <tr
                        key={inv.id}
                        className={`hover:bg-zinc-50/80 transition-colors ${
                          isCurrent ? 'bg-blue-50/30' : ''
                        } ${effectiveStatus === 'void' ? 'opacity-65' : ''}`}
                      >
                        <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(inv.id)}
                            className="text-left group cursor-pointer"
                          >
                            <span
                              className={`font-mono text-sm font-semibold group-hover:text-[#1D4ED8] transition-colors ${
                                effectiveStatus === 'void'
                                  ? 'line-through text-zinc-500'
                                  : 'text-zinc-950'
                              }`}
                            >
                              {inv.invoiceNumber || 'Untitled'}
                            </span>
                            <span className="block text-xs text-zinc-500">
                              {getInvoiceDocumentTitle(inv)}
                              {isCurrent ? ' · Editing' : ''}
                            </span>
                          </button>
                        </td>

                        <td className="py-3.5 px-3 min-w-[170px]">
                          <p className="font-medium text-zinc-900">
                            {inv.to.name || 'Unnamed client'}
                          </p>
                          {(inv.to.phone || inv.to.email) && (
                            <p className="text-xs text-zinc-500 truncate max-w-[220px]">
                              {inv.to.phone || inv.to.email}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap text-xs font-mono tabular-nums text-zinc-600">
                          <span className="text-zinc-900">{formatDisplayDate(inv.issueDate)}</span>
                          <span className="block text-zinc-500">
                            Due {formatDisplayDate(inv.dueDate)}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <label htmlFor={`status-${inv.id}`} className="sr-only">
                            Status for {inv.invoiceNumber}
                          </label>
                          <select
                            id={`status-${inv.id}`}
                            value={effectiveStatus}
                            onChange={(e) =>
                              onUpdateStatus(inv.id, e.target.value as InvoiceStatus)
                            }
                            className={`bg-transparent text-xs font-semibold border border-zinc-200 hover:border-zinc-300 rounded px-2 py-1 focus:border-[#1D4ED8] focus:outline-none cursor-pointer ${STATUS_TEXT_COLOR[effectiveStatus]}`}
                          >
                            {(Object.keys(STATUS_LABELS) as InvoiceStatus[]).map((s) => (
                              <option key={s} value={s} className="text-zinc-900">
                                {STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-sm tabular-nums text-zinc-900 whitespace-nowrap">
                          {formatCurrency(totals.total, inv.currency)}
                        </td>

                        <td className="py-3.5 px-3 text-right font-mono text-sm font-medium tabular-nums text-zinc-950 whitespace-nowrap">
                          {effectiveStatus === 'paid' || effectiveStatus === 'void'
                            ? formatCurrency(0, inv.currency)
                            : formatCurrency(totals.balanceDue, inv.currency)}
                        </td>

                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {isPaying ? (
                            <div className="inline-flex items-center gap-1.5 text-xs">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                aria-label={`Amount received for ${inv.invoiceNumber}`}
                                value={paymentInput}
                                onChange={(e) => setPaymentInput(e.target.value)}
                                className="w-24 rounded border border-zinc-300 px-2 py-1 text-xs font-mono tabular-nums text-right"
                              />
                              <button
                                type="button"
                                onClick={() => submitPayment(inv)}
                                className="px-2 py-1 font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setPayingInvoiceId(null)}
                                className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : isConfirming ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isIssued) {
                                    onVoidInvoice(inv.id);
                                  } else {
                                    onDeleteInvoice(inv.id);
                                  }
                                  setConfirmActionId(null);
                                }}
                                className="font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                              >
                                {isIssued ? 'Confirm void' : 'Confirm delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmActionId(null)}
                                className="text-zinc-500 hover:text-zinc-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              {canRemind && (
                                <button
                                  type="button"
                                  onClick={() => onSendReminder(inv)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Remind</span>
                                </button>
                              )}
                              {effectiveStatus !== 'paid' && effectiveStatus !== 'void' && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentBox(inv)}
                                  className="px-2 py-1 text-xs font-medium text-zinc-700 hover:text-emerald-700 transition-colors cursor-pointer"
                                >
                                  Record pay
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenInvoice(inv.id)}
                                className="px-2 py-1 text-xs font-medium text-zinc-700 hover:text-[#1D4ED8] transition-colors cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onDownloadPdfById(inv.id)}
                                aria-label={`Download PDF ${inv.invoiceNumber}`}
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateInvoice(inv.id)}
                                aria-label={`Duplicate ${inv.invoiceNumber}`}
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              {effectiveStatus !== 'void' && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmActionId(inv.id)}
                                  aria-label={
                                    isIssued
                                      ? `Void ${inv.invoiceNumber}`
                                      : `Delete ${inv.invoiceNumber}`
                                  }
                                  title={
                                    isIssued
                                      ? 'Void issued invoice (keeps serial numbers gapless)'
                                      : 'Delete draft'
                                  }
                                  className="p-1.5 text-zinc-400 hover:text-red-700 rounded cursor-pointer"
                                >
                                  {isIssued ? (
                                    <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              )}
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
