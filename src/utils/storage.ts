import type { WorkspaceData } from '../types/invoice';
import {
  SEED_CATALOG_ITEMS,
  SEED_PAYMENT_GATEWAYS,
  SEED_TEMPLATES,
  createSeedWorkspace,
} from '../data/seedData';
import { validateWorkspaceBackup } from './invoiceMath';
import { normalizeFeatureSettings } from './featureSettings';
import { buildInvoicesCsv } from './saCompliance';

const STORAGE_KEY = 'folio_invoice_workspace_v1';

/**
 * Ensures older saved workspaces or imported JSON backups smoothly inherit
 * templates, catalogItems, paymentGateways, SA VAT flags, and feature settings without losing user data.
 */
export function normalizeWorkspace(raw: WorkspaceData): WorkspaceData {
  const paymentGateways = Array.isArray(raw.profile.paymentGateways)
    ? raw.profile.paymentGateways
    : SEED_PAYMENT_GATEWAYS.map((g) => ({ ...g }));

  const templates = Array.isArray(raw.templates)
    ? raw.templates
    : SEED_TEMPLATES.map((t) => ({ ...t, items: t.items.map((item) => ({ ...item })) }));

  const catalogItems = Array.isArray(raw.catalogItems)
    ? raw.catalogItems
    : SEED_CATALOG_ITEMS.map((c) => ({ ...c }));

  const settings = normalizeFeatureSettings(raw.settings);
  const isVatRegistered =
    raw.profile.isVatRegistered === undefined
      ? (raw.profile.defaultTaxRate ?? 0) > 0
      : Boolean(raw.profile.isVatRegistered);

  const highestIssuedSequence = Math.max(
    raw.profile.highestIssuedSequence ?? 0,
    (raw.profile.nextSequenceNumber ?? 1) - 1
  );

  const normalizedInvoices = raw.invoices.map((inv) => ({
    ...inv,
    isVatInvoice:
      inv.isVatInvoice === undefined ? inv.taxRate > 0 : Boolean(inv.isVatInvoice),
  }));

  return {
    ...raw,
    version: 4,
    profile: {
      ...raw.profile,
      isVatRegistered,
      vatModeChosen: raw.profile.vatModeChosen ?? false,
      highestIssuedSequence,
      paymentGateways,
    },
    invoices: normalizedInvoices,
    templates,
    catalogItems,
    settings,
  };
}

export function loadWorkspace(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createSeedWorkspace();
    }
    const parsed: unknown = JSON.parse(raw);
    if (validateWorkspaceBackup(parsed)) {
      return normalizeWorkspace(parsed);
    }
    return createSeedWorkspace();
  } catch {
    return createSeedWorkspace();
  }
}

export function saveWorkspace(data: WorkspaceData): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Browser storage is full. Try uploading a smaller logo image or exporting a backup.',
    };
  }
}

export function downloadWorkspaceJson(data: WorkspaceData): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `folio-invoices-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadInvoicesCsv(data: WorkspaceData): void {
  const csv = buildInvoicesCsv(data.invoices);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `folio-invoices-${datePart}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Reads an uploaded logo file (PNG, JPG, WebP, SVG) and optimizes raster images
 * to keep localStorage fast while preserving sharp print resolution (up to 640px wide).
 */
export async function processLogoFile(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or SVG logo file.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Logo file is larger than 4 MB. Please pick a smaller image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/svg+xml') {
    return rawDataUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 640;
      const maxHeight = 320;
      let { width, height } = img;
      if (width <= maxWidth && height <= maxHeight) {
        resolve(rawDataUrl);
        return;
      }
      const scale = Math.min(maxWidth / width, maxHeight / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
