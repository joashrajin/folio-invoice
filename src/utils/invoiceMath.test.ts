import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDueDate,
  calculateInvoiceTotals,
  calculateLineAmount,
  formatCurrency,
  formatInvoiceNumber,
  getNextSequenceFromInvoices,
  buildPlainTextSummary,
  validateWorkspaceBackup,
} from './invoiceMath';
import type { Invoice } from '../types/invoice';

test('calculateLineAmount multiplies quantity and rate with proper rounding', () => {
  assert.equal(calculateLineAmount({ quantity: 3, rate: 125.5 }), 376.5);
  assert.equal(calculateLineAmount({ quantity: 1.5, rate: 33.33 }), 50);
  assert.equal(calculateLineAmount({ quantity: -2, rate: 100 }), 0);
});

test('calculateInvoiceTotals computes subtotal, percent discount, tax, shipping, and balance due', () => {
  const totals = calculateInvoiceTotals({
    currency: 'USD',
    items: [
      { id: '1', description: 'Design', details: '', quantity: 10, unit: 'hrs', rate: 100, taxable: true },
      { id: '2', description: 'Reimbursable domain', details: '', quantity: 1, unit: 'item', rate: 200, taxable: false },
    ],
    discountType: 'percent',
    discountValue: 10,
    taxRate: 15,
    secondaryTaxRate: 0,
    shipping: 25,
    amountPaid: 300,
  });

  // Subtotal = 1200, 10% discount = 120
  // Taxable subtotal = 1000, proportional net taxable = 900, 15% tax = 135
  // Total = 1200 - 120 + 135 + 25 = 1240
  // Balance due = 1240 - 300 = 940
  assert.equal(totals.subtotal, 1200);
  assert.equal(totals.discountAmount, 120);
  assert.equal(totals.primaryTaxAmount, 135);
  assert.equal(totals.total, 1240);
  assert.equal(totals.balanceDue, 940);
});

test('calculateInvoiceTotals handles fixed discount and clamps excess deposit to zero balance due', () => {
  const totals = calculateInvoiceTotals({
    currency: 'EUR',
    items: [
      { id: '1', description: 'Consulting', details: '', quantity: 2, unit: 'days', rate: 500, taxable: true },
    ],
    discountType: 'fixed',
    discountValue: 150,
    taxRate: 10,
    secondaryTaxRate: 5,
    shipping: 0,
    amountPaid: 1500,
  });

  // Subtotal = 1000, fixed discount = 150 -> net taxable = 850
  // Primary tax 10% = 85, secondary tax 5% = 42.5 -> total tax = 127.5
  // Total = 850 + 127.5 = 977.5
  // Paid 1500 -> balanceDue clamped to 0
  assert.equal(totals.discountAmount, 150);
  assert.equal(totals.primaryTaxAmount, 85);
  assert.equal(totals.secondaryTaxAmount, 42.5);
  assert.equal(totals.totalTaxAmount, 127.5);
  assert.equal(totals.total, 977.5);
  assert.equal(totals.balanceDue, 0);
});

test('formatCurrency respects decimal rules per currency', () => {
  assert.equal(formatCurrency(1250.5, 'USD'), '$1,250.50');
  assert.equal(formatCurrency(4500, 'JPY'), '¥4,500');
  assert.equal(formatCurrency(999.95, 'ZAR'), 'R999.95');
});

test('calculateDueDate adds calendar days accurately across month boundaries', () => {
  assert.equal(calculateDueDate('2026-12-08', 'due_on_receipt'), '2026-12-08');
  assert.equal(calculateDueDate('2026-12-08', 'net_14'), '2026-12-22');
  assert.equal(calculateDueDate('2026-12-08', 'net_30'), '2027-01-07');
  assert.equal(calculateDueDate('2026-12-08', 'custom', '2027-02-01'), '2027-02-01');
});

test('formatInvoiceNumber and getNextSequenceFromInvoices auto-increment cleanly', () => {
  assert.equal(formatInvoiceNumber('INV-2026-', 4), 'INV-2026-004');
  const next = getNextSequenceFromInvoices(
    [{ invoiceNumber: 'INV-2026-001' }, { invoiceNumber: 'INV-2026-009' }, { invoiceNumber: 'QT-002' }],
    'INV-2026-',
    2
  );
  assert.equal(next, 10);
});

test('buildPlainTextSummary outputs clear invoice breakdown and payment link', () => {
  const sampleInvoice: Invoice = {
    id: 'inv_1',
    documentType: 'invoice',
    invoiceNumber: 'INV-2026-004',
    poNumber: '',
    status: 'draft',
    issueDate: '2026-12-08',
    paymentTerms: 'net_14',
    dueDate: '2026-12-22',
    currency: 'USD',
    template: 'classic',
    accentColor: '#1D4ED8',
    logoDataUrl: null,
    logoHeightPx: 44,
    from: {
      name: 'Studio North',
      contactName: '',
      email: 'billing@studionorth.co',
      phone: '',
      website: '',
      address: '',
      taxId: '',
    },
    to: {
      name: 'Acme Labs',
      contactName: '',
      email: 'ap@acmelabs.io',
      phone: '',
      website: '',
      address: '',
      taxId: '',
    },
    items: [
      { id: 'i1', description: 'UI Architecture', details: '', quantity: 4, unit: 'hrs', rate: 150, taxable: true },
    ],
    discountType: 'percent',
    discountValue: 0,
    taxLabel: 'VAT',
    taxRate: 10,
    secondaryTaxLabel: '',
    secondaryTaxRate: 0,
    shipping: 0,
    amountPaid: 0,
    paymentDetails: {
      bankName: '',
      accountHolder: '',
      accountNumber: '',
      routingOrSwift: '',
      paymentLink: 'https://pay.studionorth.co/inv-004',
      instructions: '',
    },
    notes: '',
    terms: '',
    signatoryName: '',
    signatoryTitle: '',
    createdAt: '2026-12-08T00:00:00Z',
    updatedAt: '2026-12-08T00:00:00Z',
  };

  const summary = buildPlainTextSummary(sampleInvoice);
  assert.match(summary, /Invoice INV-2026-004/);
  assert.match(summary, /Total: \$660\.00/);
  assert.match(summary, /Pay online: https:\/\/pay\.studionorth\.co\/inv-004/);
});

test('validateWorkspaceBackup rejects invalid payloads and accepts valid ones', () => {
  assert.equal(validateWorkspaceBackup(null), false);
  assert.equal(validateWorkspaceBackup({ version: 1 }), false);
  assert.equal(
    validateWorkspaceBackup({ version: 1, profile: {}, clients: [], invoices: [] }),
    true
  );
});
