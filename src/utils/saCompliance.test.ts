import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClientRecord, Invoice } from '../types/invoice';
import {
  advanceRecurringDate,
  buildInvoicesCsv,
  buildWhatsAppInvoiceMessage,
  buildWhatsAppReminderMessage,
  buildWhatsAppUrl,
  getDueRecurringClients,
  getEffectiveInvoiceStatus,
  getInvoiceDocumentTitle,
  isBackupReminderDue,
  normalizeWhatsAppPhone,
  validateSaInvoiceCompliance,
} from './saCompliance';

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv_1',
    documentType: 'invoice',
    invoiceNumber: 'INV-2026-001',
    poNumber: '',
    status: 'draft',
    issueDate: '2026-12-01',
    paymentTerms: 'net_14',
    dueDate: '2026-12-15',
    currency: 'ZAR',
    template: 'classic',
    accentColor: '#1D4ED8',
    logoDataUrl: null,
    logoHeightPx: 44,
    isVatInvoice: false,
    from: {
      name: 'Karoocraft Studio',
      contactName: 'Lerato Mokoena',
      email: 'lerato@karoocraft.example',
      phone: '082 555 0192',
      website: '',
      address: '14 Kloof Street, Cape Town, 8001',
      taxId: '',
    },
    to: {
      name: 'Bayside Guesthouse',
      contactName: 'Thabo',
      email: 'accounts@bayside.example',
      phone: '083 444 9900',
      website: '',
      address: '22 Beach Road, Camps Bay',
      taxId: '',
    },
    items: [
      {
        id: 'li_1',
        description: 'Monthly Garden Maintenance',
        details: '',
        quantity: 1,
        unit: 'mo',
        rate: 2500,
        taxable: true,
      },
    ],
    discountType: 'percent',
    discountValue: 0,
    taxLabel: 'VAT',
    taxRate: 0,
    secondaryTaxLabel: '',
    secondaryTaxRate: 0,
    shipping: 0,
    amountPaid: 0,
    paymentDetails: {
      bankName: 'FNB',
      accountHolder: 'Karoocraft Studio',
      accountNumber: '62819940211',
      routingOrSwift: '250655',
      paymentLink: '',
      instructions: 'Use invoice number as EFT reference.',
    },
    notes: '',
    terms: '',
    signatoryName: '',
    signatoryTitle: '',
    updatedAt: '2026-12-01T10:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

test('getInvoiceDocumentTitle never prints Tax Invoice in Non-VAT mode', () => {
  assert.equal(getInvoiceDocumentTitle({ documentType: 'invoice', isVatInvoice: false }), 'Invoice');
  assert.equal(getInvoiceDocumentTitle({ documentType: 'invoice', isVatInvoice: true }), 'Tax Invoice');
  assert.equal(getInvoiceDocumentTitle({ documentType: 'quote', isVatInvoice: true }), 'Quote');
});

test('validateSaInvoiceCompliance warns on missing VAT details and Full Tax Invoice > R5,000 rules', () => {
  const nonVat = validateSaInvoiceCompliance(makeInvoice({ isVatInvoice: false }), '2026-12-08');
  assert.equal(nonVat.band, 'non_vat');
  assert.equal(nonVat.warnings.length, 0);

  const highValueVat = validateSaInvoiceCompliance(
    makeInvoice({
      isVatInvoice: true,
      taxRate: 15,
      from: {
        name: 'Karoocraft Studio',
        contactName: '',
        email: '',
        phone: '',
        website: '',
        address: '14 Kloof St',
        taxId: '', // Missing VAT number!
      },
      to: {
        name: 'Big Client',
        contactName: '',
        email: '',
        phone: '',
        website: '',
        address: '', // Missing address for > R5,000!
        taxId: '',
      },
      items: [
        { id: '1', description: 'Website Build', details: '', quantity: 1, unit: 'flat', rate: 6000, taxable: true },
      ],
    }),
    '2026-12-08'
  );

  assert.equal(highValueVat.band, 'full');
  assert.ok(highValueVat.warnings.some((w) => w.id === 'missing_supplier_vat'));
  assert.ok(highValueVat.warnings.some((w) => w.id === 'missing_recipient_address'));
});

test('validateSaInvoiceCompliance flags VAT drafts older than 21 days', () => {
  const oldDraft = validateSaInvoiceCompliance(
    makeInvoice({
      isVatInvoice: true,
      taxRate: 15,
      issueDate: '2026-11-01',
      from: {
        name: 'Karoocraft',
        contactName: '',
        email: '',
        phone: '',
        website: '',
        address: 'Cape Town',
        taxId: '4120291048',
      },
    }),
    '2026-12-08'
  );
  assert.ok(oldDraft.warnings.some((w) => w.id === 'vat_21_day_rule'));
});

test('advanceRecurringDate handles weekly and end-of-month monthly clamping', () => {
  assert.equal(advanceRecurringDate('2026-12-08', 'weekly'), '2026-12-15');
  assert.equal(advanceRecurringDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(advanceRecurringDate('2026-12-15', 'monthly'), '2027-01-15');
});

test('getDueRecurringClients finds due schedules without mutating non-recurring clients', () => {
  const clients: ClientRecord[] = [
    {
      id: 'c1',
      name: 'Due Client',
      contactName: '',
      email: '',
      phone: '',
      address: '',
      taxId: '',
      defaultCurrency: 'ZAR',
      defaultPaymentTerms: 'net_7',
      recurringSchedule: 'monthly',
      nextBillingDate: '2026-12-01',
      notes: '',
      createdAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'c2',
      name: 'Future Client',
      contactName: '',
      email: '',
      phone: '',
      address: '',
      taxId: '',
      defaultCurrency: 'ZAR',
      defaultPaymentTerms: 'net_7',
      recurringSchedule: 'monthly',
      nextBillingDate: '2026-12-25',
      notes: '',
      createdAt: '2026-11-01T00:00:00Z',
    },
  ];
  const due = getDueRecurringClients(clients, '2026-12-08');
  assert.equal(due.length, 1);
  assert.equal(due[0].id, 'c1');
});

test('WhatsApp phone normalization and messages include EFT reference and SA +27 prefix', () => {
  assert.equal(normalizeWhatsAppPhone('082 555 0192'), '27825550192');
  const inv = makeInvoice();
  const msg = buildWhatsAppInvoiceMessage(inv);
  assert.ok(msg.includes('Invoice INV-2026-001'));
  assert.ok(msg.includes('Reference: INV-2026-001'));
  assert.ok(msg.includes('250655'));

  const reminder = buildWhatsAppReminderMessage(inv, '2026-12-20');
  assert.ok(reminder.includes('5 days ago'));
  const url = buildWhatsAppUrl('083 444 9900', reminder);
  assert.ok(url.startsWith('https://wa.me/27834449900?text='));
});

test('getEffectiveInvoiceStatus auto-marks sent invoices past due date as overdue', () => {
  assert.equal(
    getEffectiveInvoiceStatus({ status: 'sent', dueDate: '2026-12-01' }, '2026-12-08'),
    'overdue'
  );
  assert.equal(
    getEffectiveInvoiceStatus({ status: 'paid', dueDate: '2026-12-01' }, '2026-12-08'),
    'paid'
  );
});

test('buildInvoicesCsv outputs accountant-ready CSV and zeroes voided invoices', () => {
  const csv = buildInvoicesCsv([
    makeInvoice({ invoiceNumber: 'INV-001', status: 'sent' }),
    makeInvoice({ invoiceNumber: 'INV-002', status: 'void' }),
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes('INV-001,Invoice,Non-VAT,sent'));
  assert.ok(lines[2].includes('INV-002,Invoice,Non-VAT,void'));
  assert.ok(lines[2].endsWith(',0,0,0,0,0.00'));
});

test('isBackupReminderDue prompts after 30 days and respects 7-day snooze', () => {
  assert.equal(isBackupReminderDue(undefined, undefined, 0, '2026-12-08'), false);
  assert.equal(isBackupReminderDue(undefined, undefined, 2, '2026-12-08'), true);
  assert.equal(isBackupReminderDue('2026-12-01T00:00:00Z', undefined, 2, '2026-12-08'), false);
  assert.equal(isBackupReminderDue('2026-10-01T00:00:00Z', undefined, 2, '2026-12-08'), true);
  assert.equal(isBackupReminderDue('2026-10-01T00:00:00Z', '2026-12-06T00:00:00Z', 2, '2026-12-08'), false);
});
