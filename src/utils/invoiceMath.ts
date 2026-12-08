import type {
  CurrencyCode,
  CurrencyConfig,
  DocumentType,
  Invoice,
  InvoiceStatus,
  InvoiceTotals,
  LineItem,
  PaymentTerms,
  WorkspaceData,
} from '../types/invoice';

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
];

export const PAYMENT_TERMS_LABELS: Record<PaymentTerms, string> = {
  due_on_receipt: 'Due on receipt',
  net_7: 'Net 7 days',
  net_14: 'Net 14 days',
  net_30: 'Net 30 days',
  net_60: 'Net 60 days',
  custom: 'Custom date',
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  invoice: 'Invoice',
  quote: 'Quote',
  receipt: 'Receipt',
  credit_note: 'Credit Note',
};

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
  overdue: 'Overdue',
  void: 'Voided',
};

export function roundMoney(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function getCurrencyConfig(code: CurrencyCode): CurrencyConfig {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function calculateLineAmount(item: Pick<LineItem, 'quantity' | 'rate'>, decimals = 2): number {
  const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
  const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
  return roundMoney(qty * rate, decimals);
}

export function calculateInvoiceTotals(
  invoice: Pick<
    Invoice,
    | 'items'
    | 'discountType'
    | 'discountValue'
    | 'taxRate'
    | 'secondaryTaxRate'
    | 'shipping'
    | 'amountPaid'
    | 'currency'
  >
): InvoiceTotals {
  const { decimals } = getCurrencyConfig(invoice.currency);

  let subtotal = 0;
  let taxableSubtotal = 0;

  for (const item of invoice.items) {
    const lineAmount = calculateLineAmount(item, decimals);
    subtotal += lineAmount;
    if (item.taxable) {
      taxableSubtotal += lineAmount;
    }
  }

  subtotal = roundMoney(subtotal, decimals);
  taxableSubtotal = roundMoney(taxableSubtotal, decimals);

  const safeDiscountValue = Number.isFinite(invoice.discountValue)
    ? Math.max(0, invoice.discountValue)
    : 0;

  let discountAmount = 0;
  if (invoice.discountType === 'percent') {
    const pct = Math.min(100, safeDiscountValue);
    discountAmount = roundMoney((subtotal * pct) / 100, decimals);
  } else {
    discountAmount = roundMoney(Math.min(subtotal, safeDiscountValue), decimals);
  }

  // Distribute discount proportionally across taxable items so tax reflects net taxable amount
  const discountRatio = subtotal > 0 ? discountAmount / subtotal : 0;
  const netTaxableBase = roundMoney(
    Math.max(0, taxableSubtotal - taxableSubtotal * discountRatio),
    decimals
  );

  const safePrimaryTaxRate = Number.isFinite(invoice.taxRate) ? Math.max(0, invoice.taxRate) : 0;
  const safeSecondaryTaxRate = Number.isFinite(invoice.secondaryTaxRate)
    ? Math.max(0, invoice.secondaryTaxRate)
    : 0;

  const primaryTaxAmount = roundMoney((netTaxableBase * safePrimaryTaxRate) / 100, decimals);
  const secondaryTaxAmount = roundMoney((netTaxableBase * safeSecondaryTaxRate) / 100, decimals);
  const totalTaxAmount = roundMoney(primaryTaxAmount + secondaryTaxAmount, decimals);

  const shippingAmount = Number.isFinite(invoice.shipping)
    ? roundMoney(Math.max(0, invoice.shipping), decimals)
    : 0;

  const total = roundMoney(
    Math.max(0, subtotal - discountAmount + totalTaxAmount + shippingAmount),
    decimals
  );

  const amountPaid = Number.isFinite(invoice.amountPaid)
    ? roundMoney(Math.max(0, invoice.amountPaid), decimals)
    : 0;

  const balanceDue = roundMoney(Math.max(0, total - amountPaid), decimals);

  return {
    subtotal,
    taxableSubtotal,
    discountAmount,
    primaryTaxAmount,
    secondaryTaxAmount,
    totalTaxAmount,
    shippingAmount,
    total,
    amountPaid,
    balanceDue,
  };
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const cfg = getCurrencyConfig(currency);
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  }).format(safeAmount);
  return `${cfg.symbol}${formatted}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  date.setUTCDate(date.getUTCDate() + days);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateDueDate(issueDate: string, terms: PaymentTerms, currentDueDate?: string): string {
  switch (terms) {
    case 'due_on_receipt':
      return issueDate;
    case 'net_7':
      return addDaysToIsoDate(issueDate, 7);
    case 'net_14':
      return addDaysToIsoDate(issueDate, 14);
    case 'net_30':
      return addDaysToIsoDate(issueDate, 30);
    case 'net_60':
      return addDaysToIsoDate(issueDate, 60);
    case 'custom':
      return currentDueDate || issueDate;
  }
}

export function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate || '—';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatInvoiceNumber(prefix: string, sequenceNumber: number): string {
  const cleanPrefix = (prefix || 'INV-').trim();
  const safeSeq = Math.max(1, Math.floor(sequenceNumber || 1));
  return `${cleanPrefix}${String(safeSeq).padStart(3, '0')}`;
}

export function getNextSequenceFromInvoices(
  invoices: Pick<Invoice, 'invoiceNumber'>[],
  prefix: string,
  fallbackNext: number
): number {
  let maxNum = Math.max(0, fallbackNext - 1);
  for (const inv of invoices) {
    if (inv.invoiceNumber.startsWith(prefix)) {
      const suffix = inv.invoiceNumber.slice(prefix.length);
      if (/^\d+$/.test(suffix)) {
        const parsed = Number.parseInt(suffix, 10);
        if (parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }
  return maxNum + 1;
}

export function buildPlainTextSummary(invoice: Invoice): string {
  const totals = calculateInvoiceTotals(invoice);
  const docLabel = DOCUMENT_TYPE_LABELS[invoice.documentType];
  const lines: string[] = [
    `${docLabel} ${invoice.invoiceNumber}`,
    `From: ${invoice.from.name || 'Your Business'}`,
    `To: ${invoice.to.name || 'Client'}`,
    `Issue Date: ${formatDisplayDate(invoice.issueDate)}`,
    `Due Date: ${formatDisplayDate(invoice.dueDate)}`,
    '',
    'Line Items:',
  ];

  for (const item of invoice.items) {
    const amount = calculateLineAmount(item, getCurrencyConfig(invoice.currency).decimals);
    lines.push(
      `- ${item.description || 'Untitled item'} (${item.quantity} ${item.unit || 'units'} × ${formatCurrency(item.rate, invoice.currency)}) = ${formatCurrency(amount, invoice.currency)}`
    );
  }

  lines.push('');
  lines.push(`Subtotal: ${formatCurrency(totals.subtotal, invoice.currency)}`);
  if (totals.discountAmount > 0) {
    lines.push(`Discount: -${formatCurrency(totals.discountAmount, invoice.currency)}`);
  }
  if (totals.primaryTaxAmount > 0) {
    lines.push(
      `${invoice.taxLabel || 'Tax'} (${invoice.taxRate}%): ${formatCurrency(totals.primaryTaxAmount, invoice.currency)}`
    );
  }
  if (totals.secondaryTaxAmount > 0) {
    lines.push(
      `${invoice.secondaryTaxLabel || 'Additional Tax'} (${invoice.secondaryTaxRate}%): ${formatCurrency(totals.secondaryTaxAmount, invoice.currency)}`
    );
  }
  if (totals.shippingAmount > 0) {
    lines.push(`Shipping: ${formatCurrency(totals.shippingAmount, invoice.currency)}`);
  }
  lines.push(`Total: ${formatCurrency(totals.total, invoice.currency)}`);
  if (totals.amountPaid > 0) {
    lines.push(`Amount Paid: -${formatCurrency(totals.amountPaid, invoice.currency)}`);
    lines.push(`Balance Due: ${formatCurrency(totals.balanceDue, invoice.currency)}`);
  }

  if (invoice.paymentDetails.paymentLink) {
    lines.push('');
    lines.push(`Pay online: ${invoice.paymentDetails.paymentLink}`);
  }

  return lines.join('\n');
}

export function validateWorkspaceBackup(input: unknown): input is WorkspaceData {
  if (!input || typeof input !== 'object') return false;
  const candidate = input as Partial<WorkspaceData>;
  return (
    typeof candidate.version === 'number' &&
    Boolean(candidate.profile && typeof candidate.profile === 'object') &&
    Array.isArray(candidate.clients) &&
    Array.isArray(candidate.invoices)
  );
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
