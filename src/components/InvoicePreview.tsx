import type { Invoice, PaymentGatewayAccount } from '../types/invoice';
import {
  PAYMENT_TERMS_LABELS,
  calculateInvoiceTotals,
  calculateLineAmount,
  formatCurrency,
  formatDisplayDate,
  getCurrencyConfig,
} from '../utils/invoiceMath';
import { resolveGatewayPaymentUrl } from '../utils/paymentGateways';
import { getInvoiceDocumentTitle } from '../utils/saCompliance';
import { PaymentQrCode } from './PaymentQrCode';

interface InvoicePreviewProps {
  invoice: Invoice;
  paymentGateways?: PaymentGatewayAccount[];
  isPrintClone?: boolean;
}

export function InvoicePreview({
  invoice,
  paymentGateways = [],
  isPrintClone = false,
}: InvoicePreviewProps) {
  const totals = calculateInvoiceTotals(invoice);
  const { decimals } = getCurrencyConfig(invoice.currency);
  const docTitle = getInvoiceDocumentTitle(invoice);
  const isVat = Boolean(invoice.isVatInvoice && invoice.documentType === 'invoice');
  const accent = invoice.accentColor || '#1D4ED8';
  const isSwiss = invoice.template === 'swiss';
  const isLedger = invoice.template === 'ledger';

  const activeGatewayIds = invoice.enabledGatewayIds ?? [];
  const resolvedGateways = paymentGateways
    .filter((gw) => gw.enabled && activeGatewayIds.includes(gw.id))
    .map((gw) =>
      resolveGatewayPaymentUrl(gw, {
        balanceDue: totals.balanceDue,
        currency: invoice.currency,
        invoiceNumber: invoice.invoiceNumber,
      })
    )
    .filter((entry) => Boolean(entry.url || entry.bankDetails?.accountNumber));

  const primaryQrGateway = resolvedGateways.find((entry) => entry.shouldRenderQr && entry.url);

  const hasBankTransferDetails = Boolean(
    invoice.paymentDetails.bankName ||
      invoice.paymentDetails.accountHolder ||
      invoice.paymentDetails.accountNumber ||
      invoice.paymentDetails.routingOrSwift ||
      invoice.paymentDetails.paymentLink ||
      invoice.paymentDetails.instructions
  );

  const hasFooterText = Boolean(invoice.notes || invoice.terms);

  return (
    <article
      data-testid={isPrintClone ? 'invoice-print-sheet' : 'invoice-preview-sheet'}
      aria-label={isPrintClone ? undefined : 'Live invoice document preview'}
      aria-hidden={isPrintClone ? true : undefined}
      className={
        isPrintClone
          ? 'print-only-sheet hidden bg-white text-zinc-950'
          : 'bg-white text-zinc-950 border border-zinc-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_10px_30px_-14px_rgba(0,0,0,0.12)] rounded-sm overflow-hidden'
      }
    >
      {/* Top hairline or Swiss accent bar */}
      <div
        aria-hidden="true"
        style={{ backgroundColor: accent }}
        className={isSwiss ? 'h-1.5 w-full' : 'h-1 w-full'}
      />

      <div className={isLedger ? 'p-4 sm:p-8' : 'p-5 sm:p-10'}>
        {/* Header: Brand/Logo + Document Title & Reference */}
        <div
          className={`flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-6 ${
            isSwiss
              ? 'pb-5 sm:pb-7 border-b border-zinc-900'
              : 'pb-5 sm:pb-7 border-b border-zinc-200'
          }`}
        >
          <div className="space-y-2.5 sm:space-y-3 min-w-0">
            {invoice.logoDataUrl ? (
              <img
                src={invoice.logoDataUrl}
                alt={`${invoice.from.name || 'Company'} logo`}
                referrerPolicy="no-referrer"
                style={{ height: `${invoice.logoHeightPx}px` }}
                className="max-w-full sm:max-w-[240px] object-contain object-left"
              />
            ) : null}

            <div className="min-w-0">
              <p
                className={`font-display font-bold tracking-tight text-zinc-950 break-words ${
                  invoice.logoDataUrl ? 'text-base' : 'text-lg sm:text-xl'
                }`}
              >
                {invoice.from.name || 'Your Business Name'}
              </p>
              {invoice.from.address && (
                <p className="text-xs text-zinc-600 whitespace-pre-line mt-1 leading-relaxed break-words">
                  {invoice.from.address}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500 break-all">
                {invoice.from.email && <span>{invoice.from.email}</span>}
                {invoice.from.phone && <span>{invoice.from.phone}</span>}
                {invoice.from.website && <span>{invoice.from.website}</span>}
              </div>
              {isVat && invoice.from.taxId && (
                <p className="text-xs font-mono text-zinc-700 mt-1 break-all">
                  VAT No: {invoice.from.taxId}
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0 space-y-1.5 sm:space-y-2">
            <h2
              style={{ color: isSwiss ? '#09090B' : accent }}
              className={`font-display font-bold tracking-tight leading-none ${
                isSwiss ? 'text-2xl sm:text-4xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              {docTitle}
            </h2>
            <p className="font-mono text-sm font-medium text-zinc-900 tabular-nums">
              {invoice.invoiceNumber || 'INV-001'}
            </p>
            {invoice.isCopy && (
              <p className="text-xs font-mono font-bold tracking-wider text-amber-700">COPY</p>
            )}
            {invoice.status === 'paid' && (
              <p className="text-xs font-semibold text-emerald-700">Paid in full</p>
            )}
            {invoice.status === 'void' && (
              <p className="text-xs font-mono font-bold tracking-wider text-red-700">VOIDED</p>
            )}
          </div>
        </div>

        {/* Bill To + Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 py-5 sm:py-6 border-b border-zinc-200">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-zinc-500">Bill to</p>
            <p className="text-sm font-semibold text-zinc-950 break-words">
              {invoice.to.name || 'Client Name'}
            </p>
            {invoice.to.contactName && (
              <p className="text-xs text-zinc-700">Attn: {invoice.to.contactName}</p>
            )}
            {invoice.to.address && (
              <p className="text-xs text-zinc-600 whitespace-pre-line leading-relaxed break-words">
                {invoice.to.address}
              </p>
            )}
            {(invoice.to.email || invoice.to.phone) && (
              <div className="space-y-0.5 text-xs text-zinc-500 pt-0.5 break-all">
                {invoice.to.email && <p>{invoice.to.email}</p>}
                {invoice.to.phone && <p>{invoice.to.phone}</p>}
              </div>
            )}
            {isVat && invoice.to.taxId && (
              <p className="text-xs font-mono text-zinc-600 pt-0.5 break-all">
                Client VAT: {invoice.to.taxId}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:justify-items-end">
            <div className="sm:text-right">
              <dt className="text-zinc-500">Issue date</dt>
              <dd className="font-mono font-medium text-zinc-900 tabular-nums mt-0.5">
                {formatDisplayDate(invoice.issueDate)}
              </dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-zinc-500">Due date</dt>
              <dd className="font-mono font-medium text-zinc-900 tabular-nums mt-0.5">
                {formatDisplayDate(invoice.dueDate)}
              </dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-zinc-500">Payment terms</dt>
              <dd className="font-medium text-zinc-800 mt-0.5">
                {PAYMENT_TERMS_LABELS[invoice.paymentTerms]}
              </dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-zinc-500">{invoice.poNumber ? 'PO / Reference' : 'Currency'}</dt>
              <dd className="font-mono font-medium text-zinc-900 mt-0.5 break-all">
                {invoice.poNumber || invoice.currency}
              </dd>
            </div>
          </dl>
        </div>

        {/* Line Items */}
        <div className="mt-5 sm:mt-6">
          {!isPrintClone && (
            <div className="sm:hidden">
              <div
                className={`flex items-center justify-between py-2 text-[11px] font-medium text-zinc-500 ${
                  isLedger
                    ? 'border-y border-zinc-300 bg-zinc-50 px-2'
                    : 'border-b border-zinc-300'
                }`}
              >
                <span>Item &amp; rate</span>
                <span>Amount</span>
              </div>
              {invoice.items.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">No line items added yet.</p>
              ) : (
                <div className="divide-y divide-zinc-200/80 text-xs">
                  {invoice.items.map((item) => {
                    const lineTotal = calculateLineAmount(item, decimals);
                    return (
                      <div key={item.id} className={`py-3 space-y-1.5 ${isLedger ? 'px-2' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-zinc-950 break-words">
                              {item.description || 'Untitled line item'}
                              {isVat && !item.taxable ? (
                                <span className="text-zinc-500 font-normal"> (Zero-rated)</span>
                              ) : null}
                            </p>
                            {item.details && (
                              <p className="text-zinc-500 mt-0.5 leading-relaxed break-words">
                                {item.details}
                              </p>
                            )}
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-zinc-950 whitespace-nowrap shrink-0">
                            {formatCurrency(lineTotal, invoice.currency)}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                          {item.quantity}
                          {item.unit ? ` ${item.unit}` : ''} ×{' '}
                          {formatCurrency(item.rate, invoice.currency)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <table
            className={`${isPrintClone ? 'table' : 'hidden sm:table'} w-full border-collapse text-left`}
          >
            <thead>
              <tr
                className={
                  isLedger
                    ? 'border-y border-zinc-300 bg-zinc-50 text-xs font-medium text-zinc-600'
                    : 'border-b border-zinc-300 text-xs font-medium text-zinc-500'
                }
              >
                <th className={`py-2.5 pr-3 font-medium ${isLedger ? 'pl-2' : ''}`}>Description</th>
                <th className="py-2.5 px-2 text-right font-medium w-20">Qty</th>
                <th className="py-2.5 px-2 text-right font-medium w-28">
                  {isVat ? 'Rate (excl.)' : 'Rate'}
                </th>
                <th className={`py-2.5 pl-2 text-right font-medium w-28 ${isLedger ? 'pr-2' : ''}`}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/80 text-xs">
              {invoice.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-zinc-400">
                    No line items added yet.
                  </td>
                </tr>
              ) : (
                invoice.items.map((item) => {
                  const lineTotal = calculateLineAmount(item, decimals);
                  return (
                    <tr key={item.id} className="align-top">
                      <td className={`py-3 pr-3 ${isLedger ? 'py-2 pl-2' : ''}`}>
                        <p className="font-medium text-zinc-950">
                          {item.description || 'Untitled line item'}
                          {isVat && !item.taxable ? (
                            <span className="text-zinc-500 font-normal"> (Zero-rated)</span>
                          ) : null}
                        </p>
                        {item.details && (
                          <p className="text-zinc-500 mt-0.5 leading-relaxed">{item.details}</p>
                        )}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap ${
                          isLedger ? 'py-2' : ''
                        }`}
                      >
                        {item.quantity}
                        {item.unit ? <span className="text-zinc-400 ml-1">{item.unit}</span> : null}
                      </td>
                      <td
                        className={`py-3 px-2 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap ${
                          isLedger ? 'py-2' : ''
                        }`}
                      >
                        {formatCurrency(item.rate, invoice.currency)}
                      </td>
                      <td
                        className={`py-3 pl-2 text-right font-mono tabular-nums font-medium text-zinc-950 whitespace-nowrap ${
                          isLedger ? 'py-2 pr-2' : ''
                        }`}
                      >
                        {formatCurrency(lineTotal, invoice.currency)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Totals Block — strict VAT vs Non-VAT discipline */}
        <div className="mt-6 flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-xs">
            {(isVat ||
              totals.discountAmount > 0 ||
              totals.shippingAmount > 0 ||
              totals.amountPaid > 0) && (
              <div className="flex items-center justify-between text-zinc-600">
                <span>{isVat ? 'Subtotal (excl. VAT)' : 'Subtotal'}</span>
                <span className="font-mono tabular-nums text-zinc-900">
                  {formatCurrency(totals.subtotal, invoice.currency)}
                </span>
              </div>
            )}

            {totals.discountAmount > 0 && (
              <div className="flex items-center justify-between text-zinc-600">
                <span>
                  Discount
                  {invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}
                </span>
                <span className="font-mono tabular-nums text-zinc-900">
                  −{formatCurrency(totals.discountAmount, invoice.currency)}
                </span>
              </div>
            )}

            {isVat && invoice.taxRate > 0 && (
              <div className="flex items-center justify-between text-zinc-600">
                <span>
                  {invoice.taxLabel || 'VAT'} ({invoice.taxRate}%)
                </span>
                <span className="font-mono tabular-nums text-zinc-900">
                  {formatCurrency(totals.primaryTaxAmount, invoice.currency)}
                </span>
              </div>
            )}

            {isVat && invoice.secondaryTaxRate > 0 && (
              <div className="flex items-center justify-between text-zinc-600">
                <span>
                  {invoice.secondaryTaxLabel || 'Additional Tax'} ({invoice.secondaryTaxRate}%)
                </span>
                <span className="font-mono tabular-nums text-zinc-900">
                  {formatCurrency(totals.secondaryTaxAmount, invoice.currency)}
                </span>
              </div>
            )}

            {totals.shippingAmount > 0 && (
              <div className="flex items-center justify-between text-zinc-600">
                <span>Shipping &amp; handling</span>
                <span className="font-mono tabular-nums text-zinc-900">
                  {formatCurrency(totals.shippingAmount, invoice.currency)}
                </span>
              </div>
            )}

            <div className="pt-2.5 border-t border-zinc-200 flex items-center justify-between text-sm font-semibold text-zinc-950">
              <span>{isVat ? 'Total (incl. VAT)' : 'Total'}</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(totals.total, invoice.currency)}
              </span>
            </div>

            {totals.amountPaid > 0 && (
              <>
                <div className="flex items-center justify-between text-zinc-600">
                  <span>Amount paid</span>
                  <span className="font-mono tabular-nums text-emerald-700">
                    −{formatCurrency(totals.amountPaid, invoice.currency)}
                  </span>
                </div>
                <div
                  style={{ borderTopColor: accent }}
                  className="pt-2.5 border-t-2 flex items-center justify-between text-base font-bold text-zinc-950"
                >
                  <span>Balance due</span>
                  <span style={{ color: accent }} className="font-mono tabular-nums">
                    {formatCurrency(totals.balanceDue, invoice.currency)}
                  </span>
                </div>
              </>
            )}

            {totals.amountPaid === 0 && (
              <div
                style={{ borderTopColor: accent }}
                className="pt-2 border-t-2 flex items-center justify-between text-xs font-medium text-zinc-600"
              >
                <span>Amount due ({invoice.currency})</span>
                <span style={{ color: accent }} className="font-mono text-sm font-bold tabular-nums">
                  {formatCurrency(totals.balanceDue, invoice.currency)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Online Payment Gateways */}
        {resolvedGateways.length > 0 && (
          <div className="mt-7 pt-5 border-t border-zinc-200">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2.5 flex-1 min-w-0 text-xs">
                <p className="font-semibold text-zinc-900">Online &amp; instant payment options</p>
                <div className="space-y-2">
                  {resolvedGateways.map((entry) => (
                    <div key={entry.gateway.id} className="space-y-0.5">
                      <p className="font-medium text-zinc-900">{entry.providerName}</p>
                      {entry.url ? (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: accent }}
                          className="block font-mono text-[11px] underline break-all"
                        >
                          {entry.displayValue}
                        </a>
                      ) : entry.bankDetails ? (
                        <p className="font-mono text-[11px] text-zinc-700">
                          {entry.bankDetails.bankName} · Acc {entry.bankDetails.accountNumber}
                          {entry.bankDetails.branchCode
                            ? ` · Branch ${entry.bankDetails.branchCode}`
                            : ''}
                        </p>
                      ) : null}
                      {entry.gateway.instructions && (
                        <p className="text-[11px] text-zinc-500">{entry.gateway.instructions}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {primaryQrGateway && primaryQrGateway.url && (
                <div className="flex sm:flex-col items-center gap-2 shrink-0 sm:text-center">
                  <PaymentQrCode
                    value={primaryQrGateway.url}
                    label={primaryQrGateway.providerName}
                    size={76}
                  />
                  <div className="text-[10px] text-zinc-500 leading-tight max-w-[92px]">
                    <p className="font-medium text-zinc-800">Scan to pay</p>
                    <p>{primaryQrGateway.providerName}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* EFT Bank Transfer + Payment Reference & Notes */}
        {(hasBankTransferDetails || hasFooterText) && (
          <div className="mt-6 pt-6 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            {hasBankTransferDetails && (
              <div className="space-y-1.5">
                <p className="font-semibold text-zinc-900">EFT / Bank transfer details</p>
                <div className="space-y-1 text-zinc-600">
                  {invoice.paymentDetails.bankName && (
                    <p>
                      <span className="text-zinc-500">Bank: </span>
                      <span className="text-zinc-900">{invoice.paymentDetails.bankName}</span>
                    </p>
                  )}
                  {invoice.paymentDetails.accountHolder && (
                    <p>
                      <span className="text-zinc-500">Account holder: </span>
                      <span className="text-zinc-900">{invoice.paymentDetails.accountHolder}</span>
                    </p>
                  )}
                  {invoice.paymentDetails.accountNumber && (
                    <p>
                      <span className="text-zinc-500">Account number: </span>
                      <span className="font-mono text-zinc-900">
                        {invoice.paymentDetails.accountNumber}
                      </span>
                    </p>
                  )}
                  {invoice.paymentDetails.routingOrSwift && (
                    <p>
                      <span className="text-zinc-500">Branch / SWIFT: </span>
                      <span className="font-mono text-zinc-900">
                        {invoice.paymentDetails.routingOrSwift}
                      </span>
                    </p>
                  )}
                  <p className="pt-0.5">
                    <span className="text-zinc-500">Payment reference: </span>
                    <span className="font-mono font-semibold text-zinc-950">
                      {invoice.invoiceNumber || 'INV-001'}
                    </span>
                  </p>
                  {invoice.paymentDetails.paymentLink && (
                    <p className="pt-0.5 break-all">
                      <span className="text-zinc-500">Pay online: </span>
                      <a
                        href={invoice.paymentDetails.paymentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: accent }}
                        className="underline"
                      >
                        {invoice.paymentDetails.paymentLink}
                      </a>
                    </p>
                  )}
                  {invoice.paymentDetails.instructions && (
                    <p className="pt-1 text-zinc-600 leading-relaxed">
                      {invoice.paymentDetails.instructions}
                    </p>
                  )}
                </div>
              </div>
            )}

            {hasFooterText && (
              <div className="space-y-3">
                {invoice.notes && (
                  <div className="space-y-1">
                    <p className="font-semibold text-zinc-900">Notes</p>
                    <p className="text-zinc-600 whitespace-pre-line leading-relaxed">
                      {invoice.notes}
                    </p>
                  </div>
                )}
                {invoice.terms && (
                  <div className="space-y-1">
                    <p className="font-semibold text-zinc-900">Terms</p>
                    <p className="text-zinc-500 whitespace-pre-line leading-relaxed">
                      {invoice.terms}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Optional Signatory Footer */}
        {invoice.signatoryName && (
          <div className="mt-8 pt-5 border-t border-zinc-100 flex items-end justify-between gap-4 text-xs">
            <div>
              <p className="font-display text-sm font-semibold text-zinc-900">
                {invoice.signatoryName}
              </p>
              {invoice.signatoryTitle && (
                <p className="text-zinc-500">{invoice.signatoryTitle}</p>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-400">{invoice.invoiceNumber}</p>
          </div>
        )}
      </div>
    </article>
  );
}
