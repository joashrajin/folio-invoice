import type {
  BusinessProfile,
  CurrencyCode,
  GatewayRegion,
  Invoice,
  PaymentGatewayAccount,
  PaymentGatewayProvider,
  SavedInvoiceTemplate,
} from '../types/invoice';
import { calculateDueDate, createId, formatInvoiceNumber, getTodayIsoDate } from './invoiceMath';

export interface GatewayCatalogEntry {
  provider: PaymentGatewayProvider;
  name: string;
  region: GatewayRegion;
  regionLabel: string;
  methodsSummary: string;
  primaryFieldLabel: string;
  primaryPlaceholder: string;
  merchantIdLabel?: string;
  merchantIdPlaceholder?: string;
  secondaryRefLabel?: string;
  secondaryRefPlaceholder?: string;
  supportsDynamicAmount: boolean;
  supportsQr: boolean;
  defaultInstructions: string;
}

export interface SouthAfricanBank {
  name: string;
  universalBranchCode: string;
  swift: string;
}

export const SOUTH_AFRICAN_BANKS: SouthAfricanBank[] = [
  { name: 'FNB (First National Bank)', universalBranchCode: '250655', swift: 'FIRNZAJJ' },
  { name: 'Standard Bank', universalBranchCode: '051001', swift: 'SBZAZAJJ' },
  { name: 'Capitec Bank', universalBranchCode: '470010', swift: 'CABLZAJJ' },
  { name: 'Nedbank', universalBranchCode: '198765', swift: 'NEDSZAJJ' },
  { name: 'Absa Bank', universalBranchCode: '632005', swift: 'ABSAZAJJ' },
  { name: 'Investec Bank', universalBranchCode: '580105', swift: 'IVESZAJJ' },
  { name: 'TymeBank', universalBranchCode: '678910', swift: 'CBZAZAJJ' },
  { name: 'Discovery Bank', universalBranchCode: '679000', swift: 'DISCZAJJ' },
  { name: 'African Bank', universalBranchCode: '430000', swift: 'AFRCZAJJ' },
];

export const PAYMENT_GATEWAY_CATALOG: GatewayCatalogEntry[] = [
  // Popular South African Gateways
  {
    provider: 'payfast',
    name: 'PayFast',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Cards, Instant EFT, Apple Pay, Samsung Pay, SnapScan, Zapper',
    primaryFieldLabel: 'PayFast Pay Now URL (or leave blank to build from Merchant ID)',
    primaryPlaceholder: 'https://www.payfast.co.za/eng/process?...',
    merchantIdLabel: 'PayFast Merchant ID (optional)',
    merchantIdPlaceholder: '10000100',
    secondaryRefLabel: 'PayFast Merchant Key (public Pay Now key, optional)',
    secondaryRefPlaceholder: '46f0cd694581a',
    supportsDynamicAmount: true,
    supportsQr: true,
    defaultInstructions: 'Pay securely in ZAR via Card, Instant EFT, or SnapScan.',
  },
  {
    provider: 'yoco',
    name: 'Yoco',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Visa, Mastercard, Apple Pay, Instant EFT via Yoco Link',
    primaryFieldLabel: 'Yoco Payment Link',
    primaryPlaceholder: 'https://pay.yoco.com/your-business',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Open the Yoco link and enter the balance due with your invoice number.',
  },
  {
    provider: 'snapscan',
    name: 'SnapScan',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Mobile QR code & card payments (auto-fills exact ZAR amount)',
    primaryFieldLabel: 'SnapScan Code or QR URL',
    primaryPlaceholder: 'YourSnapCode or https://pos.snapscan.io/qr/YourSnapCode',
    supportsDynamicAmount: true,
    supportsQr: true,
    defaultInstructions: 'Scan the QR code with the SnapScan app or tap the link to pay.',
  },
  {
    provider: 'ozow',
    name: 'Ozow',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Instant EFT across all major South African banks',
    primaryFieldLabel: 'Ozow Payment Link',
    primaryPlaceholder: 'https://pay.ozow.com/your-business',
    merchantIdLabel: 'Ozow Site Code (optional)',
    merchantIdPlaceholder: 'TST-TST-001',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Instant bank-to-bank EFT with zero card fees. Use invoice number as reference.',
  },
  {
    provider: 'peach_payments',
    name: 'Peach Payments',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Cards, Instant EFT, 1Voucher, Apple Pay, Mobicred',
    primaryFieldLabel: 'Peach Payment Link / Hosted Checkout URL',
    primaryPlaceholder: 'https://pay.peachpayments.com/...',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Click the Peach Payments link to settle online.',
  },
  {
    provider: 'zapper',
    name: 'Zapper',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'QR mobile wallet & card payments across South Africa',
    primaryFieldLabel: 'Zapper Payment Link / QR URL',
    primaryPlaceholder: 'https://zapper.com/url/...',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Scan or tap to pay with Zapper.',
  },
  {
    provider: 'paystack',
    name: 'Paystack',
    region: 'south_africa',
    regionLabel: 'South Africa & Africa',
    methodsSummary: 'ZAR/USD/NGN Cards, EFT, SnapScan, Apple Pay',
    primaryFieldLabel: 'Paystack Payment Page URL',
    primaryPlaceholder: 'https://paystack.com/pay/your-business',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Pay online via Paystack using Card, Instant EFT, or SnapScan.',
  },
  {
    provider: 'sa_eft',
    name: 'South African Bank EFT',
    region: 'south_africa',
    regionLabel: 'South Africa',
    methodsSummary: 'Direct EFT with universal branch code (FNB, Standard, Capitec, Nedbank, Absa)',
    primaryFieldLabel: 'Account Number',
    primaryPlaceholder: '6281 0492 817',
    merchantIdLabel: 'South African Bank',
    merchantIdPlaceholder: 'FNB (First National Bank)',
    secondaryRefLabel: 'Universal Branch Code',
    secondaryRefPlaceholder: '250655',
    supportsDynamicAmount: false,
    supportsQr: false,
    defaultInstructions: 'Use the invoice number as beneficiary reference and email proof of payment.',
  },

  // Popular Global Gateways
  {
    provider: 'stripe',
    name: 'Stripe',
    region: 'global',
    regionLabel: 'Global',
    methodsSummary: 'Cards, Apple Pay, Google Pay, ACH, SEPA via Stripe Payment Link',
    primaryFieldLabel: 'Stripe Payment Link',
    primaryPlaceholder: 'https://buy.stripe.com/...',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Pay securely by card, Apple Pay, or Google Pay via Stripe.',
  },
  {
    provider: 'paypal',
    name: 'PayPal',
    region: 'global',
    regionLabel: 'Global',
    methodsSummary: 'PayPal.me link with automatic invoice balance & currency',
    primaryFieldLabel: 'PayPal.me Username or Full URL',
    primaryPlaceholder: 'yourstudio or https://paypal.me/yourstudio',
    supportsDynamicAmount: true,
    supportsQr: true,
    defaultInstructions: 'Pay via PayPal balance or card using the link below.',
  },
  {
    provider: 'wise',
    name: 'Wise Business',
    region: 'global',
    regionLabel: 'Global',
    methodsSummary: 'Low-fee international transfers (USD, EUR, GBP, ZAR, AUD)',
    primaryFieldLabel: 'Wise Payment Link (wise.com/pay/...)',
    primaryPlaceholder: 'https://wise.com/pay/business/yourstudio',
    secondaryRefLabel: 'Wise Tag or IBAN / Routing (optional)',
    secondaryRefPlaceholder: '@yourstudio',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'International transfer via Wise with mid-market exchange rates.',
  },
  {
    provider: 'square',
    name: 'Square',
    region: 'global',
    regionLabel: 'Global',
    methodsSummary: 'Cards, Cash App Pay, Apple Pay via Square Checkout Link',
    primaryFieldLabel: 'Square Payment Link',
    primaryPlaceholder: 'https://square.link/u/...',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Settle online via Square Checkout.',
  },
  {
    provider: 'custom_link',
    name: 'Custom Payment Link',
    region: 'global',
    regionLabel: 'Global',
    methodsSummary: 'Any hosted checkout (Lemon Squeezy, Paddle, Revolut, GoCardless)',
    primaryFieldLabel: 'Payment URL',
    primaryPlaceholder: 'https://pay.yourdomain.com/...',
    supportsDynamicAmount: false,
    supportsQr: true,
    defaultInstructions: 'Follow the payment link and include your invoice number.',
  },
];

export function getGatewayCatalogEntry(
  provider: PaymentGatewayProvider
): GatewayCatalogEntry {
  return (
    PAYMENT_GATEWAY_CATALOG.find((entry) => entry.provider === provider) ??
    PAYMENT_GATEWAY_CATALOG[PAYMENT_GATEWAY_CATALOG.length - 1]
  );
}

export function findSaBankBranchCode(bankName: string): string | null {
  const normalized = bankName.trim().toLowerCase();
  const match = SOUTH_AFRICAN_BANKS.find(
    (b) =>
      b.name.toLowerCase() === normalized ||
      b.name.toLowerCase().includes(normalized) && normalized.length >= 3
  );
  return match?.universalBranchCode ?? null;
}

function ensureHttps(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export interface ResolvedGatewayLink {
  gateway: PaymentGatewayAccount;
  providerName: string;
  url: string | null;
  displayValue: string;
  bankDetails?: {
    bankName: string;
    branchCode: string;
    accountNumber: string;
  };
  shouldRenderQr: boolean;
}

/**
 * Builds a live, invoice-aware payment URL (including exact balance due and invoice reference
 * where the gateway supports query/path parameters such as SnapScan, PayPal.me, and PayFast Pay Now).
 */
export function resolveGatewayPaymentUrl(
  gateway: PaymentGatewayAccount,
  context: {
    balanceDue: number;
    currency: CurrencyCode;
    invoiceNumber: string;
  }
): ResolvedGatewayLink {
  const meta = getGatewayCatalogEntry(gateway.provider);
  const raw = gateway.paymentUrlOrHandle.trim();
  const safeAmount = Number.isFinite(context.balanceDue) ? Math.max(0, context.balanceDue) : 0;
  const invRef = (context.invoiceNumber || 'Invoice').trim();

  if (gateway.provider === 'sa_eft') {
    const bankName = gateway.merchantId.trim() || 'South African Bank';
    const branchCode = gateway.secondaryRef.trim() || findSaBankBranchCode(bankName) || '';
    const accountNumber = raw;
    return {
      gateway,
      providerName: gateway.label || meta.name,
      url: null,
      displayValue: [bankName, accountNumber ? `Acc ${accountNumber}` : '', branchCode ? `Branch ${branchCode}` : '']
        .filter(Boolean)
        .join(' · '),
      bankDetails: {
        bankName,
        branchCode,
        accountNumber,
      },
      shouldRenderQr: false,
    };
  }

  if (gateway.provider === 'snapscan') {
    if (!raw) {
      return {
        gateway,
        providerName: gateway.label || meta.name,
        url: null,
        displayValue: '',
        shouldRenderQr: false,
      };
    }
    const base = /^https?:\/\//i.test(raw)
      ? raw.split('?')[0]
      : `https://pos.snapscan.io/qr/${encodeURIComponent(raw.replace(/^@/, ''))}`;
    const params = new URLSearchParams();
    if (safeAmount > 0) {
      params.set('amount', String(Math.round(safeAmount * 100)));
    }
    if (invRef) {
      params.set('id', invRef);
    }
    params.set('strict', 'true');
    const url = `${base}?${params.toString()}`;
    return {
      gateway,
      providerName: gateway.label || meta.name,
      url,
      displayValue: url,
      shouldRenderQr: gateway.showQrCode,
    };
  }

  if (gateway.provider === 'paypal') {
    if (!raw) {
      return {
        gateway,
        providerName: gateway.label || meta.name,
        url: null,
        displayValue: '',
        shouldRenderQr: false,
      };
    }
    const cleanHandle = raw
      .replace(/^https?:\/\/(www\.)?paypal\.me\//i, '')
      .replace(/^@/, '')
      .replace(/\/.*$/, '');
    const amountPart =
      safeAmount > 0 ? `/${safeAmount.toFixed(2)}${context.currency}` : '';
    const url = `https://paypal.me/${encodeURIComponent(cleanHandle)}${amountPart}`;
    return {
      gateway,
      providerName: gateway.label || meta.name,
      url,
      displayValue: url,
      shouldRenderQr: gateway.showQrCode,
    };
  }

  if (gateway.provider === 'payfast') {
    if (raw) {
      const url = ensureHttps(raw);
      return {
        gateway,
        providerName: gateway.label || meta.name,
        url,
        displayValue: url,
        shouldRenderQr: gateway.showQrCode,
      };
    }
    const merchantId = gateway.merchantId.trim();
    const merchantKey = gateway.secondaryRef.trim();
    if (merchantId && merchantKey) {
      const params = new URLSearchParams({
        cmd: '_paynow',
        receiver: merchantId,
        merchant_id: merchantId,
        merchant_key: merchantKey,
        item_name: `Invoice ${invRef}`,
        m_payment_id: invRef,
      });
      if (safeAmount > 0) {
        params.set('amount', safeAmount.toFixed(2));
      }
      const url = `https://www.payfast.co.za/eng/process?${params.toString()}`;
      return {
        gateway,
        providerName: gateway.label || meta.name,
        url,
        displayValue: `PayFast Pay Now (Merchant ${merchantId})`,
        shouldRenderQr: gateway.showQrCode,
      };
    }
    return {
      gateway,
      providerName: gateway.label || meta.name,
      url: null,
      displayValue: '',
      shouldRenderQr: false,
    };
  }

  // Standard link-based gateways (Yoco, Ozow, Peach Payments, Zapper, Paystack, Stripe, Wise, Square, Custom)
  const url = raw ? ensureHttps(raw) : null;
  return {
    gateway,
    providerName: gateway.label || meta.name,
    url,
    displayValue: url ?? '',
    shouldRenderQr: Boolean(url && gateway.showQrCode),
  };
}

export function createInvoiceFromSavedTemplate(
  template: SavedInvoiceTemplate,
  profile: BusinessProfile,
  sequenceNumber: number
): Invoice {
  const today = getTodayIsoDate();
  const now = new Date().toISOString();

  // Keep only gateway IDs that still exist and are enabled, or fall back to profile enabled gateways
  const validProfileGatewayIds = profile.paymentGateways
    .filter((g) => g.enabled)
    .map((g) => g.id);

  const selectedGatewayIds =
    template.enabledGatewayIds.length > 0
      ? template.enabledGatewayIds.filter((id) => validProfileGatewayIds.includes(id))
      : validProfileGatewayIds;

  return {
    id: createId('inv'),
    documentType: template.documentType,
    invoiceNumber: formatInvoiceNumber(profile.invoicePrefix, sequenceNumber),
    poNumber: '',
    status: 'draft',
    issueDate: today,
    paymentTerms: template.paymentTerms,
    dueDate: calculateDueDate(today, template.paymentTerms),
    currency: template.currency,
    template: template.layout,
    accentColor: template.accentColor,
    logoDataUrl: template.includeLogo ? profile.logoDataUrl : null,
    logoHeightPx: profile.logoHeightPx,
    from: {
      name: profile.name,
      contactName: profile.contactName,
      email: profile.email,
      phone: profile.phone,
      website: profile.website,
      address: profile.address,
      taxId: profile.taxId,
    },
    to: {
      name: '',
      contactName: '',
      email: '',
      phone: '',
      website: '',
      address: '',
      taxId: '',
    },
    items:
      template.items.length > 0
        ? template.items.map((item) => ({ ...item, id: createId('li') }))
        : [
            {
              id: createId('li'),
              description: '',
              details: '',
              quantity: 1,
              unit: 'hrs',
              rate: 0,
              taxable: true,
            },
          ],
    discountType: template.discountType,
    discountValue: template.discountValue,
    taxLabel: template.taxLabel,
    taxRate: template.taxRate,
    secondaryTaxLabel: template.secondaryTaxLabel,
    secondaryTaxRate: template.secondaryTaxRate,
    shipping: 0,
    amountPaid: 0,
    paymentDetails: { ...profile.paymentDetails },
    enabledGatewayIds: selectedGatewayIds,
    notes: template.notes,
    terms: template.terms,
    signatoryName: profile.signatoryName,
    signatoryTitle: profile.signatoryTitle,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSavedTemplateFromInvoice(
  invoice: Invoice,
  meta: { name: string; description: string; category: string }
): SavedInvoiceTemplate {
  const now = new Date().toISOString();
  return {
    id: createId('tpl'),
    name: meta.name.trim() || 'Untitled Template',
    description: meta.description.trim(),
    category: meta.category.trim() || 'Custom',
    documentType: invoice.documentType,
    layout: invoice.template,
    accentColor: invoice.accentColor,
    currency: invoice.currency,
    paymentTerms: invoice.paymentTerms,
    taxLabel: invoice.taxLabel,
    taxRate: invoice.taxRate,
    secondaryTaxLabel: invoice.secondaryTaxLabel,
    secondaryTaxRate: invoice.secondaryTaxRate,
    discountType: invoice.discountType,
    discountValue: invoice.discountValue,
    items: invoice.items.map((item) => ({ ...item, id: createId('li') })),
    notes: invoice.notes,
    terms: invoice.terms,
    enabledGatewayIds: [...(invoice.enabledGatewayIds ?? [])],
    includeLogo: Boolean(invoice.logoDataUrl),
    createdAt: now,
    updatedAt: now,
  };
}
