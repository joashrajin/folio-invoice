import type { FeatureSettings } from '../types/invoice';

/**
 * Simple-first defaults: keeps the invoice builder calm, focused, and clutter-free.
 * Every advanced feature can be toggled on anytime in Settings.
 */
export const DEFAULT_FEATURE_SETTINGS: FeatureSettings = {
  showTemplates: false,
  showClientsDirectory: true,
  showStyleControls: false,
  showItemDetails: false,
  showDiscountsAndDeposits: false,
  showPoAndTaxIds: false,
  showPaymentOverrides: false,
  showTermsAndSignature: false,
};

export const ALL_FEATURES_SETTINGS: FeatureSettings = {
  showTemplates: true,
  showClientsDirectory: true,
  showStyleControls: true,
  showItemDetails: true,
  showDiscountsAndDeposits: true,
  showPoAndTaxIds: true,
  showPaymentOverrides: true,
  showTermsAndSignature: true,
};

export interface FeatureToggleDefinition {
  key: keyof FeatureSettings;
  group: 'workspace' | 'editor';
  label: string;
  description: string;
}

export const FEATURE_TOGGLE_DEFINITIONS: FeatureToggleDefinition[] = [
  {
    key: 'showTemplates',
    group: 'workspace',
    label: 'Templates & reusable items',
    description: 'Adds the Templates tab and lets you save or apply reusable invoice blueprints and catalog items.',
  },
  {
    key: 'showClientsDirectory',
    group: 'workspace',
    label: 'Saved clients directory',
    description: 'Adds the Clients tab and a one-click saved client picker inside the invoice editor.',
  },
  {
    key: 'showStyleControls',
    group: 'editor',
    label: 'Per-invoice branding & style',
    description: 'Override your logo, layout style, and accent color per invoice instead of using Profile defaults.',
  },
  {
    key: 'showItemDetails',
    group: 'editor',
    label: 'Detailed line items',
    description: 'Show extra description sub-lines, units (hrs/days/flat), taxable checkboxes, and reorder buttons.',
  },
  {
    key: 'showDiscountsAndDeposits',
    group: 'editor',
    label: 'Discounts, deposits & shipping',
    description: 'Add percentage or fixed discounts, partial payments/deposits, shipping fees, and a second tax.',
  },
  {
    key: 'showPoAndTaxIds',
    group: 'editor',
    label: 'Document types, PO & tax IDs',
    description: 'Switch between Invoice, Quote, Receipt, or Credit Note and enter PO numbers, payment terms, and client tax IDs.',
  },
  {
    key: 'showPaymentOverrides',
    group: 'editor',
    label: 'Per-invoice payment overrides',
    description: 'Choose specific payment gateways or edit bank transfer details per invoice instead of using Profile defaults.',
  },
  {
    key: 'showTermsAndSignature',
    group: 'editor',
    label: 'Terms & signatory footer',
    description: 'Edit custom terms & conditions and add a signatory name and title directly in the editor.',
  },
];

export function normalizeFeatureSettings(
  raw?: Partial<FeatureSettings> | null
): FeatureSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_FEATURE_SETTINGS };
  }
  return {
    showTemplates: Boolean(raw.showTemplates),
    showClientsDirectory:
      raw.showClientsDirectory === undefined
        ? DEFAULT_FEATURE_SETTINGS.showClientsDirectory
        : Boolean(raw.showClientsDirectory),
    showStyleControls: Boolean(raw.showStyleControls),
    showItemDetails: Boolean(raw.showItemDetails),
    showDiscountsAndDeposits: Boolean(raw.showDiscountsAndDeposits),
    showPoAndTaxIds: Boolean(raw.showPoAndTaxIds),
    showPaymentOverrides: Boolean(raw.showPaymentOverrides),
    showTermsAndSignature: Boolean(raw.showTermsAndSignature),
  };
}

export function countEnabledFeatures(settings: FeatureSettings): number {
  return FEATURE_TOGGLE_DEFINITIONS.reduce(
    (count, def) => count + (settings[def.key] ? 1 : 0),
    0
  );
}
