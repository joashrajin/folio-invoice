import { jsPDF } from 'jspdf';
import type { Invoice, PaymentGatewayAccount } from '../types/invoice';
import {
  PAYMENT_TERMS_LABELS,
  calculateInvoiceTotals,
  calculateLineAmount,
  formatCurrency,
  formatDisplayDate,
  getCurrencyConfig,
} from './invoiceMath';
import { resolveGatewayPaymentUrl } from './paymentGateways';
import {
  buildWhatsAppInvoiceMessage,
  buildWhatsAppUrl,
  getInvoiceDocumentTitle,
} from './saCompliance';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [29, 78, 216];
}

/**
 * Generates a clean, crisp, lightweight (<30 KB typical) A4 vector PDF completely offline.
 * Strictly obeys South African VAT vs Non-VAT labelling and includes copyable EFT details + reference.
 */
export function buildInvoicePdfDocument(
  invoice: Invoice,
  paymentGateways: PaymentGatewayAccount[] = []
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;
  const accentRgb = hexToRgb(invoice.accentColor || '#1D4ED8');
  const totals = calculateInvoiceTotals(invoice);
  const { decimals } = getCurrencyConfig(invoice.currency);
  const title = getInvoiceDocumentTitle(invoice);
  const isVat = Boolean(invoice.isVatInvoice && invoice.documentType === 'invoice');

  // Top accent rule
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(0, 0, pageW, 2.5, 'F');

  let y = 16;

  // Optional embedded raster logo (PNG/JPG/WebP)
  if (invoice.logoDataUrl && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(invoice.logoDataUrl)) {
    try {
      const fmt = invoice.logoDataUrl.includes('image/jpeg') || invoice.logoDataUrl.includes('image/jpg')
        ? 'JPEG'
        : 'PNG';
      const maxLogoH = 14;
      doc.addImage(invoice.logoDataUrl, fmt, margin, y, 36, maxLogoH, undefined, 'FAST');
      y += maxLogoH + 4;
    } catch {
      // Skip unsupported image formats gracefully so PDF generation never fails offline
    }
  }

  // Left: Supplier block
  const headerTopY = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(9, 9, 11);
  doc.text(invoice.from.name || 'Your Business Name', margin, y + 4);
  let leftY = y + 9.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);

  if (invoice.from.address) {
    const addrLines = doc.splitTextToSize(invoice.from.address, 90);
    doc.text(addrLines, margin, leftY);
    leftY += addrLines.length * 4;
  }
  const contactBits = [invoice.from.email, invoice.from.phone, invoice.from.website].filter(Boolean);
  if (contactBits.length > 0) {
    const cLines = doc.splitTextToSize(contactBits.join('  ·  '), 96);
    doc.text(cLines, margin, leftY + 0.5);
    leftY += cLines.length * 4 + 0.5;
  }
  if (isVat && invoice.from.taxId) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(39, 39, 42);
    doc.text(`VAT No: ${invoice.from.taxId}`, margin, leftY + 1);
    leftY += 5;
  }

  // Right: Title, Serial Number, Copy / Paid / Void status
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.text(title, pageW - margin, headerTopY + 6, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(9, 9, 11);
  doc.text(invoice.invoiceNumber || 'INV-001', pageW - margin, headerTopY + 12.5, { align: 'right' });

  let rightY = headerTopY + 17.5;
  if (invoice.isCopy) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text('COPY', pageW - margin, rightY, { align: 'right' });
    rightY += 4.5;
  }
  if (invoice.status === 'paid') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(4, 120, 87);
    doc.text('PAID IN FULL', pageW - margin, rightY, { align: 'right' });
    rightY += 4.5;
  } else if (invoice.status === 'void') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(185, 28, 28);
    doc.text('VOIDED', pageW - margin, rightY, { align: 'right' });
    rightY += 4.5;
  }

  y = Math.max(leftY, rightY) + 5;
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageW - margin, y);
  y += 7;

  // Bill To + Dates Metadata
  const metaStartY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text('BILL TO', margin, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(9, 9, 11);
  doc.text(invoice.to.name || 'Client', margin, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  if (invoice.to.contactName) {
    doc.text(`Attn: ${invoice.to.contactName}`, margin, y);
    y += 4;
  }
  if (invoice.to.address) {
    const toAddrLines = doc.splitTextToSize(invoice.to.address, 88);
    doc.text(toAddrLines, margin, y);
    y += toAddrLines.length * 4;
  }
  if (invoice.to.email) {
    doc.text(invoice.to.email, margin, y);
    y += 4;
  }
  if (invoice.to.phone) {
    doc.text(invoice.to.phone, margin, y);
    y += 4;
  }
  if (isVat && invoice.to.taxId) {
    doc.text(`Client VAT: ${invoice.to.taxId}`, margin, y);
    y += 4;
  }

  // Right metadata column
  const metaRightRows: [string, string][] = [
    ['Issue date', formatDisplayDate(invoice.issueDate)],
    ['Due date', formatDisplayDate(invoice.dueDate)],
    ['Payment terms', PAYMENT_TERMS_LABELS[invoice.paymentTerms]],
  ];
  if (invoice.poNumber) {
    metaRightRows.push(['PO / Reference', invoice.poNumber]);
  }
  let mY = metaStartY;
  for (const [k, v] of metaRightRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(k, pageW - margin - 48, mY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(24, 24, 27);
    doc.text(v, pageW - margin, mY, { align: 'right' });
    mY += 5.2;
  }

  y = Math.max(y, mY) + 6;

  // Line Items Table Header
  doc.setFillColor(244, 244, 245);
  doc.rect(margin, y, contentW, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text('Description', margin + 2.5, y + 5);
  doc.text('Qty', margin + contentW - 58, y + 5, { align: 'right' });
  doc.text(isVat ? 'Rate (excl. VAT)' : 'Rate', margin + contentW - 28, y + 5, { align: 'right' });
  doc.text('Amount', pageW - margin - 2.5, y + 5, { align: 'right' });
  y += 11;

  for (const item of invoice.items) {
    const lineAmount = calculateLineAmount(item, decimals);
    const descLabel =
      isVat && !item.taxable
        ? `${item.description || 'Untitled item'} (Zero-rated)`
        : item.description || 'Untitled item';
    const descLines = doc.splitTextToSize(descLabel, contentW - 76);
    const detailLines = item.details ? doc.splitTextToSize(item.details, contentW - 76) : [];
    const rowHeight = Math.max(7, descLines.length * 4.2 + detailLines.length * 3.6 + 3);

    if (y + rowHeight > 265) {
      doc.addPage();
      y = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(9, 9, 11);
    doc.text(descLines, margin + 2.5, y);

    if (detailLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(113, 113, 122);
      doc.text(detailLines, margin + 2.5, y + descLines.length * 4.2);
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(63, 63, 70);
    doc.text(
      `${item.quantity}${item.unit ? ` ${item.unit}` : ''}`,
      margin + contentW - 58,
      y,
      { align: 'right' }
    );
    doc.text(formatCurrency(item.rate, invoice.currency), margin + contentW - 28, y, {
      align: 'right',
    });
    doc.setFont('courier', 'bold');
    doc.setTextColor(9, 9, 11);
    doc.text(formatCurrency(lineAmount, invoice.currency), pageW - margin - 2.5, y, {
      align: 'right',
    });

    y += rowHeight;
    doc.setDrawColor(244, 244, 245);
    doc.setLineWidth(0.25);
    doc.line(margin, y - 1.5, pageW - margin, y - 1.5);
  }

  // Totals Block (Right-aligned)
  y += 4;
  if (y > 238) {
    doc.addPage();
    y = 20;
  }

  const totalsX = pageW - margin - 72;
  const drawTotalRow = (label: string, value: string, bold = false, accent = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 8.5);
    if (accent) {
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    } else {
      doc.setTextColor(bold ? 9 : 82, bold ? 9 : 82, bold ? 11 : 91);
    }
    doc.text(label, totalsX, y);
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.text(value, pageW - margin - 2.5, y, { align: 'right' });
    y += bold ? 6 : 5;
  };

  if (isVat || totals.discountAmount > 0 || totals.shippingAmount > 0 || totals.amountPaid > 0) {
    drawTotalRow(
      isVat ? 'Subtotal (excl. VAT)' : 'Subtotal',
      formatCurrency(totals.subtotal, invoice.currency)
    );
  }
  if (totals.discountAmount > 0) {
    drawTotalRow('Discount', `-${formatCurrency(totals.discountAmount, invoice.currency)}`);
  }
  if (isVat && invoice.taxRate > 0) {
    drawTotalRow(
      `${invoice.taxLabel || 'VAT'} (${invoice.taxRate}%)`,
      formatCurrency(totals.primaryTaxAmount, invoice.currency)
    );
  }
  if (isVat && invoice.secondaryTaxRate > 0) {
    drawTotalRow(
      `${invoice.secondaryTaxLabel || 'Tax'} (${invoice.secondaryTaxRate}%)`,
      formatCurrency(totals.secondaryTaxAmount, invoice.currency)
    );
  }
  if (totals.shippingAmount > 0) {
    drawTotalRow('Shipping', formatCurrency(totals.shippingAmount, invoice.currency));
  }

  doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.setLineWidth(0.6);
  doc.line(totalsX, y - 2, pageW - margin, y - 2);
  y += 2.5;

  drawTotalRow(
    isVat ? 'Total (incl. VAT)' : 'Total',
    formatCurrency(totals.total, invoice.currency),
    true,
    totals.amountPaid === 0
  );

  if (totals.amountPaid > 0) {
    drawTotalRow('Amount paid', `-${formatCurrency(totals.amountPaid, invoice.currency)}`);
    drawTotalRow(
      'Balance due',
      formatCurrency(totals.balanceDue, invoice.currency),
      true,
      true
    );
  }

  // EFT Banking Details & Payment Reference (M4)
  const hasBank = Boolean(
    invoice.paymentDetails.bankName ||
      invoice.paymentDetails.accountNumber ||
      invoice.paymentDetails.paymentLink
  );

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

  if (hasBank || resolvedGateways.length > 0) {
    y += 5;
    if (y > 246) {
      doc.addPage();
      y = 20;
    }
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageW - margin, y);
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(9, 9, 11);
    doc.text('Payment & EFT Details', margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(63, 63, 70);

    if (invoice.paymentDetails.bankName) {
      doc.text(`Bank: ${invoice.paymentDetails.bankName}`, margin, y);
      y += 4.2;
    }
    if (invoice.paymentDetails.accountHolder) {
      doc.text(`Account holder: ${invoice.paymentDetails.accountHolder}`, margin, y);
      y += 4.2;
    }
    if (invoice.paymentDetails.accountNumber) {
      doc.text(`Account number: ${invoice.paymentDetails.accountNumber}`, margin, y);
      y += 4.2;
    }
    if (invoice.paymentDetails.routingOrSwift) {
      doc.text(`Branch / SWIFT: ${invoice.paymentDetails.routingOrSwift}`, margin, y);
      y += 4.2;
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(9, 9, 11);
    doc.text(`Payment reference: ${invoice.invoiceNumber || 'Invoice'}`, margin, y + 0.5);
    y += 5;

    if (invoice.paymentDetails.paymentLink) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.text(`Pay online: ${invoice.paymentDetails.paymentLink}`, margin, y);
      y += 4.5;
    }

    for (const entry of resolvedGateways) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(63, 63, 70);
      if (entry.url) {
        doc.text(`${entry.providerName}: ${entry.displayValue}`, margin, y);
        y += 4.2;
      } else if (entry.bankDetails?.accountNumber) {
        doc.text(
          `${entry.providerName}: ${entry.bankDetails.bankName} · Acc ${entry.bankDetails.accountNumber} · Branch ${entry.bankDetails.branchCode}`,
          margin,
          y
        );
        y += 4.2;
      }
    }
  }

  // Notes & Terms
  if (invoice.notes || invoice.terms) {
    y += 4;
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(113, 113, 122);
    if (invoice.notes) {
      const noteLines = doc.splitTextToSize(invoice.notes, contentW);
      doc.text(noteLines, margin, y);
      y += noteLines.length * 4 + 2;
    }
    if (invoice.terms) {
      const termLines = doc.splitTextToSize(invoice.terms, contentW);
      doc.text(termLines, margin, y);
    }
  }

  return doc;
}

export function getInvoicePdfFilename(invoice: Invoice): string {
  const safeNum = (invoice.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '-');
  const suffix = invoice.isCopy ? '-COPY' : '';
  return `${safeNum}${suffix}.pdf`;
}

export function downloadOfflineInvoicePdf(
  invoice: Invoice,
  paymentGateways: PaymentGatewayAccount[] = []
): { filename: string; sizeKb: number } {
  const doc = buildInvoicePdfDocument(invoice, paymentGateways);
  const blob = doc.output('blob');
  const filename = getInvoicePdfFilename(invoice);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { filename, sizeKb: Math.max(1, Math.round(blob.size / 1024)) };
}

/**
 * M5: One-tap Android/iOS share sheet (PDF + WhatsApp message, works offline) with clean desktop fallback.
 */
export async function shareInvoiceOnWhatsApp(
  invoice: Invoice,
  paymentGateways: PaymentGatewayAccount[] = []
): Promise<{ mode: 'native_share' | 'whatsapp_fallback' | 'cancelled'; sizeKb?: number }> {
  const doc = buildInvoicePdfDocument(invoice, paymentGateways);
  const blob = doc.output('blob');
  const sizeKb = Math.max(1, Math.round(blob.size / 1024));
  const filename = getInvoicePdfFilename(invoice);
  const message = buildWhatsAppInvoiceMessage(invoice);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'application/pdf' });
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

    if (canShareFiles) {
      try {
        await navigator.share({
          title: `${getInvoiceDocumentTitle(invoice)} ${invoice.invoiceNumber}`,
          text: message,
          files: [file],
        });
        return { mode: 'native_share', sizeKb };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { mode: 'cancelled', sizeKb };
        }
      }
    }
  }

  // Fallback for desktop browsers: download the lightweight PDF + copy message + provide wa.me link
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  try {
    await navigator.clipboard?.writeText(message);
  } catch {
    // Clipboard unavailable; still return fallback cleanly
  }

  const waUrl = buildWhatsAppUrl(invoice.to.phone, message);
  const link = document.createElement('a');
  link.href = waUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { mode: 'whatsapp_fallback', sizeKb };
}
