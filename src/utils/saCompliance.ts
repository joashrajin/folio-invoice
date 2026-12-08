import type {
  ClientRecord,
  Invoice,
  InvoiceStatus,
  RecurringFrequency,
} from '../types/invoice';
import {
  DOCUMENT_TYPE_LABELS,
  addDaysToIsoDate,
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
} from './invoiceMath';

export interface SaComplianceWarning {
  id: string;
  severity: 'warning' | 'info';
  message: string;
}

export type SaVatBand = 'non_vat' | 'under_50' | 'abridged' | 'full';

export interface SaComplianceCheckResult {
  band: SaVatBand;
  warnings: SaComplianceWarning[];
}

/**
 * M3: Non-VAT businesses may NEVER print "Tax Invoice" or charge VAT.
 * VAT-registered vendors issue "Tax Invoice" for standard invoices.
 */
export function getInvoiceDocumentTitle(
  invoice: Pick<Invoice, 'documentType' | 'isVatInvoice'>
): string {
  if (invoice.documentType === 'invoice') {
    return invoice.isVatInvoice ? 'Tax Invoice' : 'Invoice';
  }
  return DOCUMENT_TYPE_LABELS[invoice.documentType];
}

export function isIssuedInvoice(status: InvoiceStatus): boolean {
  return status === 'sent' || status === 'paid' || status === 'overdue' || status === 'void';
}

export function getEffectiveInvoiceStatus(
  invoice: Pick<Invoice, 'status' | 'dueDate'>,
  todayIso: string
): InvoiceStatus {
  if (invoice.status === 'sent' && invoice.dueDate && invoice.dueDate < todayIso) {
    return 'overdue';
  }
  return invoice.status;
}

export function daysBetweenIsoDates(fromIso: string, toIso: string): number {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toIso);
  if (!m1 || !m2) return 0;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.floor((t2 - t1) / (1000 * 60 * 60 * 24));
}

/**
 * Validates South African VAT Act s20 invoice fields for VAT-registered businesses.
 * Non-VAT invoices always return zero VAT warnings.
 */
export function validateSaInvoiceCompliance(
  invoice: Invoice,
  todayIso: string
): SaComplianceCheckResult {
  if (!invoice.isVatInvoice || invoice.documentType !== 'invoice') {
    return { band: 'non_vat', warnings: [] };
  }

  const totals = calculateInvoiceTotals(invoice);
  const warnings: SaComplianceWarning[] = [];

  let band: SaVatBand = 'abridged';
  if (totals.total < 50) {
    band = 'under_50';
  } else if (totals.total > 5000) {
    band = 'full';
  }

  if (!invoice.from.name.trim()) {
    warnings.push({
      id: 'missing_supplier_name',
      severity: 'warning',
      message: 'Supplier name is required on a VAT Tax Invoice (update in Profile).',
    });
  }
  if (!invoice.from.address.trim()) {
    warnings.push({
      id: 'missing_supplier_address',
      severity: 'warning',
      message: 'Supplier business address is required on a VAT Tax Invoice (update in Profile).',
    });
  }
  if (!invoice.from.taxId.trim()) {
    warnings.push({
      id: 'missing_supplier_vat',
      severity: 'warning',
      message: 'Your SARS VAT registration number is required on a Tax Invoice (add in Profile).',
    });
  }

  if (band === 'full') {
    if (!invoice.to.name.trim()) {
      warnings.push({
        id: 'missing_recipient_name',
        severity: 'warning',
        message: 'Invoices over R5,000 require the recipient name for a full Tax Invoice.',
      });
    }
    if (!invoice.to.address.trim()) {
      warnings.push({
        id: 'missing_recipient_address',
        severity: 'warning',
        message: 'Invoices over R5,000 require the recipient address for a full Tax Invoice.',
      });
    }
  }

  if (invoice.status === 'draft' && invoice.issueDate) {
    const ageDays = daysBetweenIsoDates(invoice.issueDate, todayIso);
    if (ageDays > 21) {
      warnings.push({
        id: 'vat_21_day_rule',
        severity: 'info',
        message: `Draft is ${ageDays} days old. VAT vendors should issue a Tax Invoice within 21 days of supply (VAT Act s20(1)).`,
      });
    }
  }

  return { band, warnings };
}

/**
 * Advances a recurring schedule date cleanly (+7 days for weekly, +1 calendar month clamped for monthly).
 */
export function advanceRecurringDate(
  isoDate: string,
  frequency: RecurringFrequency
): string {
  if (frequency === 'weekly') {
    return addDaysToIsoDate(isoDate, 7);
  }
  if (frequency === 'monthly') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return isoDate;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const targetMonthIndex = month + 1;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = targetMonthIndex % 12;
    const lastDayOfTargetMonth = new Date(
      Date.UTC(targetYear, normalizedMonth + 1, 0)
    ).getUTCDate();
    const clampedDay = Math.min(day, lastDayOfTargetMonth);
    return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(
      clampedDay
    ).padStart(2, '0')}`;
  }
  return isoDate;
}

export function getDueRecurringClients(
  clients: ClientRecord[],
  todayIso: string
): ClientRecord[] {
  return clients.filter(
    (c) =>
      c.recurringSchedule &&
      c.recurringSchedule !== 'none' &&
      Boolean(c.nextBillingDate) &&
      (c.nextBillingDate as string) <= todayIso
  );
}

export function findLastInvoiceForClient(
  invoices: Invoice[],
  client: Pick<ClientRecord, 'id' | 'name'>
): Invoice | null {
  const targetName = client.name.trim().toLowerCase();
  const matches = invoices.filter((inv) => {
    if (inv.status === 'void') return false;
    if (inv.clientId && inv.clientId === client.id) return true;
    return targetName.length > 0 && inv.to.name.trim().toLowerCase() === targetName;
  });
  if (matches.length === 0) return null;
  return [...matches].sort((a, b) =>
    (b.issueDate || b.createdAt).localeCompare(a.issueDate || a.createdAt)
  )[0];
}

export function buildEftCopyBlock(invoice: Invoice): string {
  const lines: string[] = [];
  if (invoice.paymentDetails.bankName) {
    lines.push(`Bank: ${invoice.paymentDetails.bankName}`);
  }
  if (invoice.paymentDetails.accountHolder) {
    lines.push(`Account holder: ${invoice.paymentDetails.accountHolder}`);
  }
  if (invoice.paymentDetails.accountNumber) {
    lines.push(`Account number: ${invoice.paymentDetails.accountNumber}`);
  }
  if (invoice.paymentDetails.routingOrSwift) {
    lines.push(`Branch code: ${invoice.paymentDetails.routingOrSwift}`);
  }
  lines.push(`Reference: ${invoice.invoiceNumber || 'Invoice'}`);
  return lines.join('\n');
}

export function buildWhatsAppInvoiceMessage(invoice: Invoice): string {
  const totals = calculateInvoiceTotals(invoice);
  const title = getInvoiceDocumentTitle(invoice);
  const greetingName = invoice.to.contactName || invoice.to.name || 'there';
  const amountText = formatCurrency(totals.balanceDue, invoice.currency);
  const lines: string[] = [
    `Hi ${greetingName},`,
    `Please find ${title} ${invoice.invoiceNumber} from ${invoice.from.name || 'us'} for ${amountText}, due ${formatDisplayDate(invoice.dueDate)}.`,
  ];

  if (invoice.paymentDetails.accountNumber) {
    lines.push('');
    lines.push('EFT payment details:');
    lines.push(buildEftCopyBlock(invoice));
  }

  if (invoice.paymentDetails.paymentLink) {
    lines.push('');
    lines.push(`Pay online: ${invoice.paymentDetails.paymentLink}`);
  }

  lines.push('');
  lines.push('Thank you!');
  return lines.join('\n');
}

export function buildWhatsAppReminderMessage(invoice: Invoice, todayIso: string): string {
  const totals = calculateInvoiceTotals(invoice);
  const title = getInvoiceDocumentTitle(invoice);
  const greetingName = invoice.to.contactName || invoice.to.name || 'there';
  const amountText = formatCurrency(totals.balanceDue, invoice.currency);
  const overdueDays = invoice.dueDate ? daysBetweenIsoDates(invoice.dueDate, todayIso) : 0;

  const duePhrase =
    overdueDays > 0
      ? `which was due on ${formatDisplayDate(invoice.dueDate)} (${overdueDays} ${
          overdueDays === 1 ? 'day' : 'days'
        } ago)`
      : `due on ${formatDisplayDate(invoice.dueDate)}`;

  const lines: string[] = [
    `Hi ${greetingName},`,
    `Friendly reminder about ${title} ${invoice.invoiceNumber} from ${invoice.from.name || 'us'} for ${amountText}, ${duePhrase}.`,
  ];

  if (invoice.paymentDetails.accountNumber) {
    lines.push('');
    lines.push('EFT details:');
    lines.push(buildEftCopyBlock(invoice));
  }

  lines.push('');
  lines.push('If you have already paid, please ignore this message. Thank you!');
  return lines.join('\n');
}

/**
 * Normalizes South African and international phone numbers for wa.me deep links.
 * Converts local SA 10-digit numbers starting with 0 (e.g. 082 555 1234) to 27825551234.
 */
export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('0')) {
    return `27${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * M9: Exports structured invoice records as an accountant-ready CSV for SARS 5-year record keeping.
 */
export function buildInvoicesCsv(invoices: Invoice[]): string {
  const headers = [
    'Invoice Number',
    'Document Title',
    'VAT Mode',
    'Status',
    'Issue Date',
    'Due Date',
    'Client Name',
    'Client VAT Number',
    'Currency',
    'Subtotal',
    'VAT / Tax',
    'Total',
    'Amount Paid',
    'Balance Due',
  ];

  const rows = invoices.map((inv) => {
    const totals = calculateInvoiceTotals(inv);
    const isVoid = inv.status === 'void';
    return [
      inv.invoiceNumber,
      getInvoiceDocumentTitle(inv),
      inv.isVatInvoice ? 'VAT' : 'Non-VAT',
      inv.status,
      inv.issueDate,
      inv.dueDate,
      inv.to.name,
      inv.to.taxId,
      inv.currency,
      isVoid ? 0 : totals.subtotal.toFixed(2),
      isVoid ? 0 : totals.totalTaxAmount.toFixed(2),
      isVoid ? 0 : totals.total.toFixed(2),
      isVoid ? 0 : totals.amountPaid.toFixed(2),
      isVoid || inv.status === 'paid' ? '0.00' : totals.balanceDue.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function isBackupReminderDue(
  lastBackupAt: string | undefined,
  dismissedAt: string | undefined,
  invoiceCount: number,
  todayIso: string
): boolean {
  if (invoiceCount <= 0) return false;
  if (dismissedAt) {
    const dismissedDate = dismissedAt.slice(0, 10);
    if (daysBetweenIsoDates(dismissedDate, todayIso) < 7) {
      return false;
    }
  }
  if (!lastBackupAt) return true;
  const backupDate = lastBackupAt.slice(0, 10);
  return daysBetweenIsoDates(backupDate, todayIso) >= 30;
}
