import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInvoiceFromSavedTemplate,
  findSaBankBranchCode,
  resolveGatewayPaymentUrl,
} from './paymentGateways';
import { DEFAULT_BUSINESS_PROFILE, SEED_TEMPLATES } from '../data/seedData';
import type { PaymentGatewayAccount } from '../types/invoice';

test('resolveGatewayPaymentUrl builds dynamic SnapScan URL with amount in cents and invoice ref', () => {
  const gw: PaymentGatewayAccount = {
    id: 'gw_snap',
    provider: 'snapscan',
    enabled: true,
    label: 'SnapScan',
    paymentUrlOrHandle: 'alderloom',
    merchantId: '',
    secondaryRef: '',
    instructions: '',
    showQrCode: true,
  };

  const resolved = resolveGatewayPaymentUrl(gw, {
    balanceDue: 1495.5,
    currency: 'ZAR',
    invoiceNumber: 'INV-2026-012',
  });

  assert.equal(
    resolved.url,
    'https://pos.snapscan.io/qr/alderloom?amount=149550&id=INV-2026-012&strict=true'
  );
  assert.equal(resolved.shouldRenderQr, true);
});

test('resolveGatewayPaymentUrl builds PayPal.me link with balance and currency', () => {
  const gw: PaymentGatewayAccount = {
    id: 'gw_pp',
    provider: 'paypal',
    enabled: true,
    label: 'PayPal',
    paymentUrlOrHandle: '@alderloom',
    merchantId: '',
    secondaryRef: '',
    instructions: '',
    showQrCode: true,
  };

  const resolved = resolveGatewayPaymentUrl(gw, {
    balanceDue: 820,
    currency: 'USD',
    invoiceNumber: 'INV-2026-014',
  });

  assert.equal(resolved.url, 'https://paypal.me/alderloom/820.00USD');
});

test('resolveGatewayPaymentUrl builds PayFast Pay Now link from merchant ID and key', () => {
  const gw: PaymentGatewayAccount = {
    id: 'gw_pf',
    provider: 'payfast',
    enabled: true,
    label: 'PayFast',
    paymentUrlOrHandle: '',
    merchantId: '10000100',
    secondaryRef: '46f0cd694581a',
    instructions: '',
    showQrCode: true,
  };

  const resolved = resolveGatewayPaymentUrl(gw, {
    balanceDue: 2500,
    currency: 'ZAR',
    invoiceNumber: 'INV-2026-099',
  });

  assert.ok(resolved.url?.startsWith('https://www.payfast.co.za/eng/process?'));
  assert.match(resolved.url ?? '', /merchant_id=10000100/);
  assert.match(resolved.url ?? '', /amount=2500\.00/);
  assert.match(resolved.url ?? '', /m_payment_id=INV-2026-099/);
});

test('findSaBankBranchCode resolves universal branch codes for South African banks', () => {
  assert.equal(findSaBankBranchCode('FNB (First National Bank)'), '250655');
  assert.equal(findSaBankBranchCode('Capitec Bank'), '470010');
  assert.equal(findSaBankBranchCode('Standard Bank'), '051001');
  assert.equal(findSaBankBranchCode('TymeBank'), '678910');
});

test('resolveGatewayPaymentUrl formats South African Bank EFT with universal branch code', () => {
  const gw: PaymentGatewayAccount = {
    id: 'gw_eft',
    provider: 'sa_eft',
    enabled: true,
    label: 'FNB Business EFT',
    paymentUrlOrHandle: '62810492817',
    merchantId: 'FNB (First National Bank)',
    secondaryRef: '',
    instructions: '',
    showQrCode: false,
  };

  const resolved = resolveGatewayPaymentUrl(gw, {
    balanceDue: 3500,
    currency: 'ZAR',
    invoiceNumber: 'INV-2026-020',
  });

  assert.equal(resolved.url, null);
  assert.equal(resolved.bankDetails?.branchCode, '250655');
  assert.equal(resolved.shouldRenderQr, false);
});

test('createInvoiceFromSavedTemplate instantiates fresh invoice with template currency, tax, and cloned items', () => {
  const saTemplate = SEED_TEMPLATES.find((t) => t.currency === 'ZAR');
  assert.ok(saTemplate, 'Expected seeded South African VAT template');

  const invoice = createInvoiceFromSavedTemplate(saTemplate, DEFAULT_BUSINESS_PROFILE, 15);
  assert.equal(invoice.currency, 'ZAR');
  assert.equal(invoice.taxRate, 15);
  assert.equal(invoice.invoiceNumber, 'INV-2026-015');
  assert.equal(invoice.items.length, saTemplate.items.length);
  assert.notEqual(invoice.items[0].id, saTemplate.items[0].id);
});
