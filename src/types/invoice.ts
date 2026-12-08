export type DocumentType = 'invoice' | 'quote' | 'receipt' | 'credit_note';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'void';

export type RecurringFrequency = 'none' | 'weekly' | 'monthly';

export type PaymentTerms =
  | 'due_on_receipt'
  | 'net_7'
  | 'net_14'
  | 'net_30'
  | 'net_60'
  | 'custom';

export type InvoiceTemplate = 'classic' | 'swiss' | 'ledger';

export type DiscountType = 'percent' | 'fixed';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'ZAR'
  | 'AUD'
  | 'CAD'
  | 'CHF'
  | 'JPY'
  | 'INR'
  | 'SGD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  decimals: number;
}

export type PaymentGatewayProvider =
  | 'payfast'
  | 'yoco'
  | 'ozow'
  | 'snapscan'
  | 'peach_payments'
  | 'zapper'
  | 'paystack'
  | 'sa_eft'
  | 'stripe'
  | 'paypal'
  | 'wise'
  | 'square'
  | 'custom_link';

export type GatewayRegion = 'south_africa' | 'global';

export interface PaymentGatewayAccount {
  id: string;
  provider: PaymentGatewayProvider;
  enabled: boolean;
  label: string;
  /** Public checkout link, Pay Now URL, PayPal.me handle, or SnapScan code */
  paymentUrlOrHandle: string;
  /** Optional Merchant ID (e.g. PayFast Merchant ID, Ozow Site Code, or SA Bank Name) */
  merchantId: string;
  /** Optional secondary public identifier (e.g. PayFast Merchant Key, SA Branch Code, or Account #) */
  secondaryRef: string;
  /** Optional note shown to the client on the invoice */
  instructions: string;
  /** Show a scannable QR code on the invoice for this gateway when a URL is available */
  showQrCode: boolean;
}

export interface LineItem {
  id: string;
  description: string;
  details: string;
  quantity: number;
  unit: string;
  rate: number;
  taxable: boolean;
}

export interface SavedCatalogItem {
  id: string;
  description: string;
  details: string;
  unit: string;
  rate: number;
  taxable: boolean;
  category: string;
}

export interface SavedInvoiceTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  documentType: DocumentType;
  layout: InvoiceTemplate;
  accentColor: string;
  currency: CurrencyCode;
  paymentTerms: PaymentTerms;
  taxLabel: string;
  taxRate: number;
  secondaryTaxLabel: string;
  secondaryTaxRate: number;
  discountType: DiscountType;
  discountValue: number;
  items: LineItem[];
  notes: string;
  terms: string;
  enabledGatewayIds: string[];
  includeLogo: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface PartyInfo {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  taxId: string;
}

export interface PaymentDetails {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  routingOrSwift: string;
  paymentLink: string;
  instructions: string;
}

export interface BusinessProfile extends PartyInfo {
  logoDataUrl: string | null;
  logoHeightPx: number;
  accentColor: string;
  defaultTemplate: InvoiceTemplate;
  defaultCurrency: CurrencyCode;
  defaultPaymentTerms: PaymentTerms;
  /** SA VAT mode: false = Non-VAT ("Invoice", no VAT), true = VAT vendor ("Tax Invoice", 15% VAT) */
  isVatRegistered?: boolean;
  /** Tracks whether the user has explicitly selected VAT vs Non-VAT mode */
  vatModeChosen?: boolean;
  defaultTaxLabel: string;
  defaultTaxRate: number;
  invoicePrefix: string;
  nextSequenceNumber: number;
  /** Monotonic sequence watermark so deleting drafts never reuses an issued number */
  highestIssuedSequence?: number;
  paymentDetails: PaymentDetails;
  paymentGateways: PaymentGatewayAccount[];
  defaultNotes: string;
  defaultTerms: string;
  signatoryName: string;
  signatoryTitle: string;
}

export interface ClientRecord {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
  defaultCurrency: CurrencyCode;
  defaultPaymentTerms: PaymentTerms;
  /** Saved default line items for one-tap repeat billing (M1) */
  defaultItems?: LineItem[];
  /** Optional recurring reminder frequency (M2 — creates drafts only, never auto-sends) */
  recurringSchedule?: RecurringFrequency;
  /** Next ISO date (YYYY-MM-DD) a recurring draft should be suggested */
  nextBillingDate?: string;
  notes: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  documentType: DocumentType;
  invoiceNumber: string;
  poNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  paymentTerms: PaymentTerms;
  dueDate: string;
  currency: CurrencyCode;
  template: InvoiceTemplate;
  accentColor: string;
  logoDataUrl: string | null;
  logoHeightPx: number;
  /** Locked per invoice so switching VAT mode later never mutates issued invoices (M3) */
  isVatInvoice?: boolean;
  /** Marks reprinted/resent VAT invoice copies as COPY (VAT Act s20(1)) */
  isCopy?: boolean;
  from: PartyInfo;
  to: PartyInfo;
  clientId?: string;
  items: LineItem[];
  discountType: DiscountType;
  discountValue: number;
  taxLabel: string;
  taxRate: number;
  secondaryTaxLabel: string;
  secondaryTaxRate: number;
  shipping: number;
  amountPaid: number;
  paymentDetails: PaymentDetails;
  enabledGatewayIds?: string[];
  notes: string;
  terms: string;
  signatoryName: string;
  signatoryTitle: string;
  updatedAt: string;
  createdAt: string;
}

export interface InvoiceTotals {
  subtotal: number;
  taxableSubtotal: number;
  discountAmount: number;
  primaryTaxAmount: number;
  secondaryTaxAmount: number;
  totalTaxAmount: number;
  shippingAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export interface FeatureSettings {
  /** Show Templates & reusable line-item catalog tab and pickers */
  showTemplates: boolean;
  /** Show Clients directory tab and saved client selector */
  showClientsDirectory: boolean;
  /** Show per-invoice logo, layout, and accent color controls in Editor */
  showStyleControls: boolean;
  /** Show item detail line, unit, taxable toggle, and reorder/duplicate actions */
  showItemDetails: boolean;
  /** Show discount, deposit/amount paid, shipping, and second tax controls */
  showDiscountsAndDeposits: boolean;
  /** Show document type switcher, PO/Ref number, contact person, and client Tax ID */
  showPoAndTaxIds: boolean;
  /** Show per-invoice payment gateway checkboxes and bank transfer override fields */
  showPaymentOverrides: boolean;
  /** Show terms & conditions and signatory fields in Editor */
  showTermsAndSignature: boolean;
}

export interface WorkspaceData {
  version: number;
  profile: BusinessProfile;
  clients: ClientRecord[];
  invoices: Invoice[];
  templates: SavedInvoiceTemplate[];
  catalogItems: SavedCatalogItem[];
  settings?: FeatureSettings;
  lastBackupAt?: string;
  backupReminderDismissedAt?: string;
}

export type ActiveTab = 'editor' | 'invoices' | 'templates' | 'clients' | 'profile' | 'settings';
