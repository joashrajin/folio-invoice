import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ActiveTab,
  BusinessProfile,
  ClientRecord,
  FeatureSettings,
  Invoice,
  InvoiceStatus,
  SavedCatalogItem,
  SavedInvoiceTemplate,
  WorkspaceData,
} from './types/invoice';
import {
  createBlankInvoiceFromProfile,
  createRepeatInvoiceFromLast,
} from './data/seedData';
import {
  buildPlainTextSummary,
  calculateDueDate,
  calculateInvoiceTotals,
  createId,
  formatInvoiceNumber,
  getNextSequenceFromInvoices,
  getTodayIsoDate,
  validateWorkspaceBackup,
} from './utils/invoiceMath';
import {
  createInvoiceFromSavedTemplate,
  createSavedTemplateFromInvoice,
} from './utils/paymentGateways';
import { normalizeFeatureSettings } from './utils/featureSettings';
import {
  advanceRecurringDate,
  buildEftCopyBlock,
  buildWhatsAppReminderMessage,
  buildWhatsAppUrl,
  findLastInvoiceForClient,
  getDueRecurringClients,
  isBackupReminderDue,
  isIssuedInvoice,
} from './utils/saCompliance';
import { downloadOfflineInvoicePdf, shareInvoiceOnWhatsApp } from './utils/pdfExport';
import {
  downloadInvoicesCsv,
  downloadWorkspaceJson,
  loadWorkspace,
  normalizeWorkspace,
  saveWorkspace,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { OfflineIndicator } from './components/PWAInstallButton';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicePreview } from './components/InvoicePreview';
import { InvoicesList } from './components/InvoicesList';
import { TemplatesStudio } from './components/TemplatesStudio';
import { ClientsDirectory } from './components/ClientsDirectory';
import { ProfileView, type ProfileSection } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';

function parseSequenceNumber(invoiceNumber: string, prefix: string): number {
  const trimmed = invoiceNumber.trim();
  const suffix =
    prefix && trimmed.startsWith(prefix) ? trimmed.slice(prefix.length) : trimmed;
  const match = suffix.match(/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function getNextGaplessSequence(workspace: WorkspaceData): number {
  const fromInvoices = getNextSequenceFromInvoices(
    workspace.invoices,
    workspace.profile.invoicePrefix,
    workspace.profile.nextSequenceNumber
  );
  const fromWatermark = (workspace.profile.highestIssuedSequence ?? 0) + 1;
  return Math.max(fromInvoices, fromWatermark);
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(() => loadWorkspace());
  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [profileSection, setProfileSection] = useState<ProfileSection>('identity');
  const [currentInvoice, setCurrentInvoice] = useState<Invoice>(() => {
    const initial = loadWorkspace();
    return (
      initial.invoices[0] ??
      createBlankInvoiceFromProfile(initial.profile, initial.profile.nextSequenceNumber)
    );
  });
  const [printTarget, setPrintTarget] = useState<Invoice | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const todayIso = getTodayIsoDate();
  const settings = normalizeFeatureSettings(workspace.settings);

  const dueRecurringClients = useMemo(
    () => getDueRecurringClients(workspace.clients, todayIso),
    [workspace.clients, todayIso]
  );

  const showBackupReminder = useMemo(
    () =>
      isBackupReminderDue(
        workspace.lastBackupAt,
        workspace.backupReminderDismissedAt,
        workspace.invoices.length,
        todayIso
      ),
    [workspace.lastBackupAt, workspace.backupReminderDismissedAt, workspace.invoices.length, todayIso]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const persistWorkspace = useCallback(
    (next: WorkspaceData) => {
      setWorkspace(next);
      const res = saveWorkspace(next);
      if (!res.ok && res.error) {
        showToast(res.error);
      }
    },
    [showToast]
  );

  const handleChangeInvoice = useCallback((updated: Invoice) => {
    setCurrentInvoice(updated);
    setIsDirty(true);
    setWorkspace((prev) => {
      const exists = prev.invoices.some((i) => i.id === updated.id);
      if (!exists) return prev;
      const nextInvoices = prev.invoices.map((i) => (i.id === updated.id ? updated : i));
      const seqNum = isIssuedInvoice(updated.status)
        ? parseSequenceNumber(updated.invoiceNumber, prev.profile.invoicePrefix)
        : 0;
      const nextHighest = Math.max(prev.profile.highestIssuedSequence ?? 0, seqNum);
      const next: WorkspaceData = {
        ...prev,
        profile:
          nextHighest !== (prev.profile.highestIssuedSequence ?? 0)
            ? { ...prev.profile, highestIssuedSequence: nextHighest }
            : prev.profile,
        invoices: nextInvoices,
      };
      saveWorkspace(next);
      return next;
    });
  }, []);

  const handleSaveInvoice = useCallback(() => {
    const exists = workspace.invoices.some((i) => i.id === currentInvoice.id);
    const nextInvoices = exists
      ? workspace.invoices.map((i) => (i.id === currentInvoice.id ? currentInvoice : i))
      : [currentInvoice, ...workspace.invoices];

    const seqNum = isIssuedInvoice(currentInvoice.status)
      ? parseSequenceNumber(currentInvoice.invoiceNumber, workspace.profile.invoicePrefix)
      : 0;
    const highestIssuedSequence = Math.max(workspace.profile.highestIssuedSequence ?? 0, seqNum);

    const nextSeq = Math.max(
      getNextSequenceFromInvoices(
        nextInvoices,
        workspace.profile.invoicePrefix,
        workspace.profile.nextSequenceNumber
      ),
      highestIssuedSequence + 1
    );

    const nextWorkspace: WorkspaceData = {
      ...workspace,
      profile: {
        ...workspace.profile,
        nextSequenceNumber: nextSeq,
        highestIssuedSequence,
      },
      invoices: nextInvoices,
    };

    persistWorkspace(nextWorkspace);
    setIsDirty(false);
    showToast(`Saved ${currentInvoice.invoiceNumber || 'invoice'}.`);
  }, [currentInvoice, persistWorkspace, showToast, workspace]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (activeTab === 'editor') {
          e.preventDefault();
          handleSaveInvoice();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleSaveInvoice]);

  const handleChooseVatMode = useCallback(
    (isVat: boolean) => {
      const nextProfile: BusinessProfile = {
        ...workspace.profile,
        isVatRegistered: isVat,
        vatModeChosen: true,
        defaultTaxLabel: isVat ? 'VAT' : 'Tax',
        defaultTaxRate: isVat ? 15 : 0,
      };

      let nextInvoices = workspace.invoices;
      // Only update the currently open invoice if it is still a draft — never mutate issued invoices (M3)
      if (currentInvoice.status === 'draft') {
        const updatedDraft: Invoice = {
          ...currentInvoice,
          isVatInvoice: isVat,
          taxLabel: isVat ? 'VAT' : 'Tax',
          taxRate: isVat ? 15 : 0,
          from: {
            ...currentInvoice.from,
            taxId: isVat ? nextProfile.taxId : '',
          },
          updatedAt: new Date().toISOString(),
        };
        setCurrentInvoice(updatedDraft);
        nextInvoices = workspace.invoices.map((i) =>
          i.id === updatedDraft.id ? updatedDraft : i
        );
      }

      persistWorkspace({
        ...workspace,
        profile: nextProfile,
        invoices: nextInvoices,
      });

      showToast(
        isVat
          ? 'VAT mode enabled (15% Tax Invoice). Add your SARS VAT number in Profile.'
          : 'Non-VAT mode enabled — documents will print as Invoice with no VAT.'
      );
    },
    [currentInvoice, persistWorkspace, showToast, workspace]
  );

  const handleCreateNewInvoice = useCallback(
    (forClient?: ClientRecord) => {
      const nextSeq = getNextGaplessSequence(workspace);
      const fresh = createBlankInvoiceFromProfile(workspace.profile, nextSeq, forClient);
      const nextWorkspace: WorkspaceData = {
        ...workspace,
        profile: {
          ...workspace.profile,
          nextSequenceNumber: nextSeq + 1,
        },
        invoices: [fresh, ...workspace.invoices],
      };
      persistWorkspace(nextWorkspace);
      setCurrentInvoice(fresh);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(
        forClient
          ? `Created ${fresh.invoiceNumber} for ${forClient.name}.`
          : `Created ${fresh.invoiceNumber}.`
      );
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleBillClientAgain = useCallback(
    (client: ClientRecord) => {
      const nextSeq = getNextGaplessSequence(workspace);
      const lastInv = findLastInvoiceForClient(workspace.invoices, client);
      const fresh = lastInv
        ? createRepeatInvoiceFromLast(lastInv, workspace.profile, nextSeq)
        : createBlankInvoiceFromProfile(workspace.profile, nextSeq, client);

      const nextWorkspace: WorkspaceData = {
        ...workspace,
        profile: {
          ...workspace.profile,
          nextSequenceNumber: nextSeq + 1,
        },
        invoices: [fresh, ...workspace.invoices],
      };
      persistWorkspace(nextWorkspace);
      setCurrentInvoice(fresh);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(`Created repeat draft ${fresh.invoiceNumber} for ${client.name}.`);
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleCreateRecurringDraft = useCallback(
    (client: ClientRecord) => {
      const nextSeq = getNextGaplessSequence(workspace);
      const lastInv = findLastInvoiceForClient(workspace.invoices, client);
      const fresh = lastInv
        ? createRepeatInvoiceFromLast(lastInv, workspace.profile, nextSeq)
        : createBlankInvoiceFromProfile(workspace.profile, nextSeq, client);

      const nextDate = advanceRecurringDate(
        client.nextBillingDate || todayIso,
        client.recurringSchedule || 'monthly'
      );
      const nextClients = workspace.clients.map((c) =>
        c.id === client.id ? { ...c, nextBillingDate: nextDate } : c
      );

      const nextWorkspace: WorkspaceData = {
        ...workspace,
        profile: {
          ...workspace.profile,
          nextSequenceNumber: nextSeq + 1,
        },
        clients: nextClients,
        invoices: [fresh, ...workspace.invoices],
      };
      persistWorkspace(nextWorkspace);
      setCurrentInvoice(fresh);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(
        `Draft ${fresh.invoiceNumber} ready for ${client.name}. Next reminder: ${nextDate}.`
      );
    },
    [persistWorkspace, showToast, todayIso, workspace]
  );

  const handleUseTemplate = useCallback(
    (template: SavedInvoiceTemplate) => {
      const nextSeq = getNextGaplessSequence(workspace);
      const fresh = createInvoiceFromSavedTemplate(template, workspace.profile, nextSeq);
      const isVat = Boolean(workspace.profile.isVatRegistered);
      const normalizedFresh: Invoice = {
        ...fresh,
        isVatInvoice: isVat,
        taxRate: isVat ? fresh.taxRate || workspace.profile.defaultTaxRate || 15 : 0,
      };
      const nextWorkspace: WorkspaceData = {
        ...workspace,
        profile: {
          ...workspace.profile,
          nextSequenceNumber: nextSeq + 1,
        },
        invoices: [normalizedFresh, ...workspace.invoices],
      };
      persistWorkspace(nextWorkspace);
      setCurrentInvoice(normalizedFresh);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(`Created ${normalizedFresh.invoiceNumber} from "${template.name}".`);
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleApplySavedTemplateToCurrent = useCallback(
    (template: SavedInvoiceTemplate) => {
      const dueDate = calculateDueDate(
        currentInvoice.issueDate,
        template.paymentTerms,
        currentInvoice.dueDate
      );
      const enabledProfileGatewayIds = (workspace.profile.paymentGateways ?? [])
        .filter((g) => g.enabled)
        .map((g) => g.id);
      const matchedGateways = template.enabledGatewayIds.filter((id) =>
        enabledProfileGatewayIds.includes(id)
      );
      const isVat = Boolean(currentInvoice.isVatInvoice);

      const updated: Invoice = {
        ...currentInvoice,
        documentType: template.documentType,
        template: template.layout,
        accentColor: template.accentColor,
        currency: template.currency,
        paymentTerms: template.paymentTerms,
        dueDate,
        taxLabel: isVat ? template.taxLabel || 'VAT' : 'Tax',
        taxRate: isVat ? template.taxRate : 0,
        secondaryTaxLabel: isVat ? template.secondaryTaxLabel : '',
        secondaryTaxRate: isVat ? template.secondaryTaxRate : 0,
        discountType: template.discountType,
        discountValue: template.discountValue,
        notes: template.notes,
        terms: template.terms,
        enabledGatewayIds:
          matchedGateways.length > 0 ? matchedGateways : currentInvoice.enabledGatewayIds,
        items:
          template.items.length > 0
            ? template.items.map((item) => ({ ...item, id: createId('li') }))
            : currentInvoice.items,
        updatedAt: new Date().toISOString(),
      };
      handleChangeInvoice(updated);
      showToast(`Applied template "${template.name}".`);
    },
    [currentInvoice, handleChangeInvoice, showToast, workspace.profile.paymentGateways]
  );

  const handleSaveAsTemplate = useCallback(
    (meta: { name: string; description: string; category: string }) => {
      const saved = createSavedTemplateFromInvoice(currentInvoice, meta);
      persistWorkspace({
        ...workspace,
        templates: [saved, ...workspace.templates],
      });
      showToast(`Saved template "${saved.name}".`);
    },
    [currentInvoice, persistWorkspace, showToast, workspace]
  );

  const handleSaveTemplateRecord = useCallback(
    (template: SavedInvoiceTemplate) => {
      const exists = workspace.templates.some((t) => t.id === template.id);
      const nextTemplates = exists
        ? workspace.templates.map((t) => (t.id === template.id ? template : t))
        : [template, ...workspace.templates];
      persistWorkspace({ ...workspace, templates: nextTemplates });
      showToast(
        exists ? `Updated template "${template.name}".` : `Saved template "${template.name}".`
      );
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleDuplicateTemplate = useCallback(
    (templateId: string) => {
      const source = workspace.templates.find((t) => t.id === templateId);
      if (!source) return;
      const now = new Date().toISOString();
      const copy: SavedInvoiceTemplate = {
        ...source,
        id: createId('tpl'),
        name: `${source.name} (Copy)`,
        items: source.items.map((item) => ({ ...item, id: createId('tli') })),
        createdAt: now,
        updatedAt: now,
      };
      persistWorkspace({ ...workspace, templates: [copy, ...workspace.templates] });
      showToast(`Duplicated "${source.name}".`);
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleDeleteTemplate = useCallback(
    (templateId: string) => {
      persistWorkspace({
        ...workspace,
        templates: workspace.templates.filter((t) => t.id !== templateId),
      });
      showToast('Template deleted.');
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleSaveCatalogItem = useCallback(
    (item: SavedCatalogItem) => {
      const exists = workspace.catalogItems.some((c) => c.id === item.id);
      const nextItems = exists
        ? workspace.catalogItems.map((c) => (c.id === item.id ? item : c))
        : [item, ...workspace.catalogItems];
      persistWorkspace({ ...workspace, catalogItems: nextItems });
      showToast(
        exists ? `Updated "${item.description}".` : `Saved "${item.description}" to catalog.`
      );
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleDeleteCatalogItem = useCallback(
    (itemId: string) => {
      persistWorkspace({
        ...workspace,
        catalogItems: workspace.catalogItems.filter((c) => c.id !== itemId),
      });
      showToast('Removed item from catalog.');
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleOpenInvoice = useCallback(
    (invoiceId: string) => {
      const target = workspace.invoices.find((i) => i.id === invoiceId);
      if (!target) return;
      setCurrentInvoice(target);
      setIsDirty(false);
      setActiveTab('editor');
    },
    [workspace.invoices]
  );

  const handleDuplicateInvoice = useCallback(
    (invoiceId: string) => {
      const source = workspace.invoices.find((i) => i.id === invoiceId);
      if (!source) return;
      const nextSeq = getNextGaplessSequence(workspace);
      const duplicated = createRepeatInvoiceFromLast(source, workspace.profile, nextSeq);
      const nextWorkspace: WorkspaceData = {
        ...workspace,
        profile: {
          ...workspace.profile,
          nextSequenceNumber: nextSeq + 1,
        },
        invoices: [duplicated, ...workspace.invoices],
      };
      persistWorkspace(nextWorkspace);
      setCurrentInvoice(duplicated);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(`Duplicated as ${duplicated.invoiceNumber}.`);
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleUpdateInvoiceStatus = useCallback(
    (invoiceId: string, status: InvoiceStatus) => {
      const target = workspace.invoices.find((i) => i.id === invoiceId);
      const seqNum =
        target && isIssuedInvoice(status)
          ? parseSequenceNumber(target.invoiceNumber, workspace.profile.invoicePrefix)
          : 0;
      const highestIssuedSequence = Math.max(workspace.profile.highestIssuedSequence ?? 0, seqNum);

      const nextInvoices = workspace.invoices.map((i) => {
        if (i.id !== invoiceId) return i;
        const totals = calculateInvoiceTotals(i);
        return {
          ...i,
          status,
          amountPaid: status === 'paid' ? totals.total : i.amountPaid,
          updatedAt: new Date().toISOString(),
        };
      });

      persistWorkspace({
        ...workspace,
        profile: {
          ...workspace.profile,
          highestIssuedSequence,
        },
        invoices: nextInvoices,
      });
      if (currentInvoice.id === invoiceId) {
        const updated = nextInvoices.find((i) => i.id === invoiceId);
        if (updated) setCurrentInvoice(updated);
      }
      showToast(`Marked invoice as ${status}.`);
    },
    [currentInvoice.id, persistWorkspace, showToast, workspace]
  );

  const handleRecordPayment = useCallback(
    (invoiceId: string, amountPaid: number) => {
      const nextInvoices = workspace.invoices.map((i) => {
        if (i.id !== invoiceId) return i;
        const totals = calculateInvoiceTotals(i);
        const clamped = Math.max(0, amountPaid);
        const nextStatus: InvoiceStatus =
          clamped >= totals.total && totals.total > 0
            ? 'paid'
            : i.status === 'draft'
              ? 'sent'
              : i.status;
        return {
          ...i,
          amountPaid: clamped,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
      });
      persistWorkspace({ ...workspace, invoices: nextInvoices });
      if (currentInvoice.id === invoiceId) {
        const updated = nextInvoices.find((i) => i.id === invoiceId);
        if (updated) setCurrentInvoice(updated);
      }
      showToast('Payment recorded.');
    },
    [currentInvoice.id, persistWorkspace, showToast, workspace]
  );

  const handleVoidInvoice = useCallback(
    (invoiceId: string) => {
      const target = workspace.invoices.find((i) => i.id === invoiceId);
      if (!target) return;
      const seqNum = parseSequenceNumber(target.invoiceNumber, workspace.profile.invoicePrefix);
      const highestIssuedSequence = Math.max(workspace.profile.highestIssuedSequence ?? 0, seqNum);
      const nextInvoices = workspace.invoices.map((i) =>
        i.id === invoiceId ? { ...i, status: 'void' as InvoiceStatus, updatedAt: new Date().toISOString() } : i
      );
      persistWorkspace({
        ...workspace,
        profile: {
          ...workspace.profile,
          highestIssuedSequence,
        },
        invoices: nextInvoices,
      });
      if (currentInvoice.id === invoiceId) {
        setCurrentInvoice((prev) => ({ ...prev, status: 'void' }));
      }
      showToast(`Voided ${target.invoiceNumber} — serial number preserved.`);
    },
    [currentInvoice.id, persistWorkspace, showToast, workspace]
  );

  const handleDeleteInvoice = useCallback(
    (invoiceId: string) => {
      const target = workspace.invoices.find((i) => i.id === invoiceId);
      if (target && isIssuedInvoice(target.status)) {
        handleVoidInvoice(invoiceId);
        return;
      }
      const remaining = workspace.invoices.filter((i) => i.id !== invoiceId);
      persistWorkspace({ ...workspace, invoices: remaining });
      if (currentInvoice.id === invoiceId) {
        if (remaining.length > 0) {
          setCurrentInvoice(remaining[0]);
        } else {
          setCurrentInvoice(
            createBlankInvoiceFromProfile(workspace.profile, getNextGaplessSequence(workspace))
          );
        }
        setIsDirty(false);
      }
      showToast('Draft deleted.');
    },
    [currentInvoice.id, handleVoidInvoice, persistWorkspace, showToast, workspace]
  );

  const triggerPrint = useCallback((invoiceToPrint: Invoice) => {
    setPrintTarget(invoiceToPrint);
    const originalTitle = document.title;
    document.title = `${invoiceToPrint.invoiceNumber || 'Invoice'} — ${
      invoiceToPrint.to.name || invoiceToPrint.from.name || 'Folio'
    }`;
    window.setTimeout(() => {
      window.print();
      document.title = originalTitle;
    }, 60);
  }, []);

  const handleDownloadPdf = useCallback(
    (invoiceToDownload: Invoice) => {
      const { filename, sizeKb } = downloadOfflineInvoicePdf(
        invoiceToDownload,
        workspace.profile.paymentGateways ?? []
      );
      showToast(`Downloaded ${filename} (${sizeKb} KB) — works offline.`);
    },
    [showToast, workspace.profile.paymentGateways]
  );

  const handleDownloadPdfById = useCallback(
    (invoiceId: string) => {
      const found = workspace.invoices.find((i) => i.id === invoiceId);
      if (found) handleDownloadPdf(found);
    },
    [handleDownloadPdf, workspace.invoices]
  );

  const handleShareWhatsApp = useCallback(
    async (invoiceToShare: Invoice) => {
      const result = await shareInvoiceOnWhatsApp(
        invoiceToShare,
        workspace.profile.paymentGateways ?? []
      );
      if (result.mode === 'cancelled') return;

      // Mark draft as sent once shared so it tracks as unpaid & preserves serial number (M6 & M7)
      if (invoiceToShare.status === 'draft') {
        handleUpdateInvoiceStatus(invoiceToShare.id, 'sent');
      }

      if (result.mode === 'native_share') {
        showToast(`Shared ${result.sizeKb ?? ''} KB PDF via share sheet.`);
      } else {
        showToast(`Downloaded ${result.sizeKb ?? ''} KB PDF & opened WhatsApp message.`);
      }
    },
    [handleUpdateInvoiceStatus, showToast, workspace.profile.paymentGateways]
  );

  const handleCopyEft = useCallback(
    async (invoiceToCopy: Invoice) => {
      const text = invoiceToCopy.paymentDetails.accountNumber
        ? buildEftCopyBlock(invoiceToCopy)
        : buildPlainTextSummary(invoiceToCopy);
      try {
        await navigator.clipboard.writeText(text);
        showToast(
          invoiceToCopy.paymentDetails.accountNumber
            ? `Copied EFT details with Reference: ${invoiceToCopy.invoiceNumber}.`
            : 'Copied invoice summary to clipboard.'
        );
      } catch {
        showToast('Could not access clipboard in this browser.');
      }
    },
    [showToast]
  );

  const handleSendWhatsAppReminder = useCallback(
    async (invoiceToRemind: Invoice) => {
      const message = buildWhatsAppReminderMessage(invoiceToRemind, todayIso);
      try {
        await navigator.clipboard?.writeText(message);
      } catch {
        // Clipboard optional
      }
      const waUrl = buildWhatsAppUrl(invoiceToRemind.to.phone, message);
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Opened polite WhatsApp reminder (message also copied).');
    },
    [showToast, todayIso]
  );

  const handleSaveClientFromInvoice = useCallback(() => {
    const name = currentInvoice.to.name.trim();
    if (!name) return;
    const existingByName = workspace.clients.find(
      (c) => c.id === currentInvoice.clientId || c.name.toLowerCase() === name.toLowerCase()
    );
    const cleanedItems = currentInvoice.items
      .filter((item) => item.description.trim())
      .map((item) => ({ ...item, id: createId('cdi') }));

    const record: ClientRecord = {
      id: existingByName?.id ?? createId('cli'),
      name,
      contactName: currentInvoice.to.contactName,
      email: currentInvoice.to.email,
      phone: currentInvoice.to.phone,
      address: currentInvoice.to.address,
      taxId: currentInvoice.to.taxId,
      defaultCurrency: currentInvoice.currency,
      defaultPaymentTerms: currentInvoice.paymentTerms,
      defaultItems:
        cleanedItems.length > 0 ? cleanedItems : existingByName?.defaultItems ?? [],
      recurringSchedule: existingByName?.recurringSchedule ?? 'none',
      nextBillingDate: existingByName?.nextBillingDate ?? '',
      notes: existingByName?.notes ?? '',
      createdAt: existingByName?.createdAt ?? new Date().toISOString(),
    };

    const nextClients = existingByName
      ? workspace.clients.map((c) => (c.id === existingByName.id ? record : c))
      : [record, ...workspace.clients];

    const updatedInvoice: Invoice = { ...currentInvoice, clientId: record.id };
    const nextInvoices = workspace.invoices.map((i) =>
      i.id === updatedInvoice.id ? updatedInvoice : i
    );

    persistWorkspace({
      ...workspace,
      clients: nextClients,
      invoices: nextInvoices,
    });
    setCurrentInvoice(updatedInvoice);
    showToast(existingByName ? `Updated repeat client ${name}.` : `Saved ${name} to Clients.`);
  }, [currentInvoice, persistWorkspace, showToast, workspace]);

  const handleSaveBusinessDefaultsFromInvoice = useCallback(() => {
    const nextProfile: BusinessProfile = {
      ...workspace.profile,
      ...currentInvoice.from,
      logoDataUrl: currentInvoice.logoDataUrl,
      logoHeightPx: currentInvoice.logoHeightPx,
      accentColor: currentInvoice.accentColor,
      defaultTemplate: currentInvoice.template,
      defaultCurrency: currentInvoice.currency,
      defaultPaymentTerms: currentInvoice.paymentTerms,
      defaultTaxLabel: currentInvoice.taxLabel,
      defaultTaxRate: currentInvoice.taxRate,
      paymentDetails: { ...currentInvoice.paymentDetails },
      defaultNotes: currentInvoice.notes,
      defaultTerms: currentInvoice.terms,
      signatoryName: currentInvoice.signatoryName,
      signatoryTitle: currentInvoice.signatoryTitle,
    };
    persistWorkspace({ ...workspace, profile: nextProfile });
    showToast('Saved business details and logo as default profile.');
  }, [currentInvoice, persistWorkspace, showToast, workspace]);

  const handleSaveClientRecord = useCallback(
    (client: ClientRecord) => {
      const exists = workspace.clients.some((c) => c.id === client.id);
      const nextClients = exists
        ? workspace.clients.map((c) => (c.id === client.id ? client : c))
        : [client, ...workspace.clients];
      persistWorkspace({ ...workspace, clients: nextClients });
      showToast(exists ? `Updated ${client.name}.` : `Added ${client.name} to Clients.`);
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleDeleteClient = useCallback(
    (clientId: string) => {
      const nextClients = workspace.clients.filter((c) => c.id !== clientId);
      persistWorkspace({ ...workspace, clients: nextClients });
      showToast('Client removed.');
    },
    [persistWorkspace, showToast, workspace]
  );

  const handleSaveProfile = useCallback(
    (nextProfile: BusinessProfile, applyToCurrentDraft: boolean) => {
      let nextInvoices = workspace.invoices;
      // Never mutate already-issued invoices when changing VAT mode or profile defaults (M3)
      if (applyToCurrentDraft && currentInvoice.status === 'draft') {
        const isVat = Boolean(nextProfile.isVatRegistered);
        const activeGatewayIds = (nextProfile.paymentGateways ?? [])
          .filter((g) => g.enabled)
          .map((g) => g.id);
        const updatedCurrent: Invoice = {
          ...currentInvoice,
          logoDataUrl: nextProfile.logoDataUrl,
          logoHeightPx: nextProfile.logoHeightPx,
          accentColor: nextProfile.accentColor,
          template: nextProfile.defaultTemplate,
          currency: nextProfile.defaultCurrency,
          isVatInvoice: isVat,
          taxLabel: isVat ? nextProfile.defaultTaxLabel || 'VAT' : 'Tax',
          taxRate: isVat ? nextProfile.defaultTaxRate || 15 : 0,
          paymentTerms: nextProfile.defaultPaymentTerms,
          dueDate: calculateDueDate(
            currentInvoice.issueDate,
            nextProfile.defaultPaymentTerms,
            currentInvoice.dueDate
          ),
          from: {
            name: nextProfile.name,
            contactName: nextProfile.contactName,
            email: nextProfile.email,
            phone: nextProfile.phone,
            website: nextProfile.website,
            address: nextProfile.address,
            taxId: isVat ? nextProfile.taxId : '',
          },
          paymentDetails: { ...nextProfile.paymentDetails },
          enabledGatewayIds: activeGatewayIds,
          signatoryName: nextProfile.signatoryName,
          signatoryTitle: nextProfile.signatoryTitle,
          updatedAt: new Date().toISOString(),
        };
        setCurrentInvoice(updatedCurrent);
        nextInvoices = workspace.invoices.map((i) =>
          i.id === updatedCurrent.id ? updatedCurrent : i
        );
      }

      persistWorkspace({
        ...workspace,
        profile: nextProfile,
        invoices: nextInvoices,
      });
      showToast('Profile saved.');
    },
    [currentInvoice, persistWorkspace, showToast, workspace]
  );

  const handleOpenProfile = useCallback((section: ProfileSection = 'identity') => {
    setProfileSection(section);
    setActiveTab('profile');
  }, []);

  const handleChangeSettings = useCallback(
    (nextSettings: FeatureSettings) => {
      persistWorkspace({
        ...workspace,
        settings: nextSettings,
      });
      if (!nextSettings.showTemplates && activeTab === 'templates') {
        setActiveTab('settings');
      } else if (!nextSettings.showClientsDirectory && activeTab === 'clients') {
        setActiveTab('settings');
      }
    },
    [activeTab, persistWorkspace, workspace]
  );

  const handleExportBackup = useCallback(() => {
    const next: WorkspaceData = {
      ...workspace,
      lastBackupAt: new Date().toISOString(),
    };
    downloadWorkspaceJson(next);
    persistWorkspace(next);
    showToast('Downloaded JSON backup of all invoices, clients, and profile.');
  }, [persistWorkspace, showToast, workspace]);

  const handleExportCsv = useCallback(() => {
    const next: WorkspaceData = {
      ...workspace,
      lastBackupAt: new Date().toISOString(),
    };
    downloadInvoicesCsv(next);
    persistWorkspace(next);
    showToast('Downloaded accountant-ready CSV of your invoices.');
  }, [persistWorkspace, showToast, workspace]);

  const handleDismissBackupReminder = useCallback(() => {
    persistWorkspace({
      ...workspace,
      backupReminderDismissedAt: new Date().toISOString(),
    });
  }, [persistWorkspace, workspace]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        if (!validateWorkspaceBackup(parsed)) {
          showToast('That file is not a valid Folio backup.');
          return;
        }
        const normalized = normalizeWorkspace(parsed);
        persistWorkspace(normalized);
        if (normalized.invoices.length > 0) {
          setCurrentInvoice(normalized.invoices[0]);
        }
        showToast(
          `Imported ${normalized.invoices.length} invoices and ${normalized.clients.length} clients.`
        );
      } catch {
        showToast('Could not read backup file. Make sure it is valid JSON.');
      }
    },
    [persistWorkspace, showToast]
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[#F6F6F4] text-zinc-900">
      <OfflineIndicator />
      <TopBar
        activeTab={activeTab}
        settings={settings}
        onSelectTab={(tab) => {
          if (tab === 'profile') {
            setProfileSection('identity');
          }
          setActiveTab(tab);
        }}
        onCreateNewInvoice={() => handleCreateNewInvoice()}
        invoiceCount={workspace.invoices.length}
        templateCount={workspace.templates.length}
        clientCount={workspace.clients.length}
      />

      <main id="main-content" className="no-print flex-1">
        {activeTab === 'editor' && (
          <InvoiceEditor
            invoice={currentInvoice}
            profile={workspace.profile}
            settings={settings}
            clients={workspace.clients}
            templates={workspace.templates}
            catalogItems={workspace.catalogItems}
            paymentGateways={workspace.profile.paymentGateways ?? []}
            todayIso={todayIso}
            isDirty={isDirty}
            onChangeInvoice={handleChangeInvoice}
            onSaveInvoice={handleSaveInvoice}
            onChooseVatMode={handleChooseVatMode}
            onSaveAsTemplate={handleSaveAsTemplate}
            onApplySavedTemplate={handleApplySavedTemplateToCurrent}
            onSaveClientFromInvoice={handleSaveClientFromInvoice}
            onSaveBusinessDefaultsFromInvoice={handleSaveBusinessDefaultsFromInvoice}
            onOpenProfile={handleOpenProfile}
            onOpenSettings={() => setActiveTab('settings')}
            onDownloadPdf={() => handleDownloadPdf(currentInvoice)}
            onShareWhatsApp={() => void handleShareWhatsApp(currentInvoice)}
            onCopyEft={() => void handleCopyEft(currentInvoice)}
            onPrintInvoice={() => triggerPrint(currentInvoice)}
            onNotify={showToast}
          />
        )}

        {activeTab === 'invoices' && (
          <InvoicesList
            invoices={workspace.invoices}
            activeInvoiceId={currentInvoice.id}
            defaultCurrency={workspace.profile.defaultCurrency}
            todayIso={todayIso}
            showBackupReminder={showBackupReminder}
            onOpenInvoice={handleOpenInvoice}
            onDuplicateInvoice={handleDuplicateInvoice}
            onUpdateStatus={handleUpdateInvoiceStatus}
            onRecordPayment={handleRecordPayment}
            onVoidInvoice={handleVoidInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onSendReminder={(inv) => void handleSendWhatsAppReminder(inv)}
            onDownloadPdfById={handleDownloadPdfById}
            onCreateNewInvoice={() => handleCreateNewInvoice()}
            onExportCsv={handleExportCsv}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onDismissBackupReminder={handleDismissBackupReminder}
          />
        )}

        {activeTab === 'templates' && (
          <TemplatesStudio
            templates={workspace.templates}
            catalogItems={workspace.catalogItems}
            profile={workspace.profile}
            onUseTemplate={handleUseTemplate}
            onSaveTemplate={handleSaveTemplateRecord}
            onDuplicateTemplate={handleDuplicateTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onSaveCatalogItem={handleSaveCatalogItem}
            onDeleteCatalogItem={handleDeleteCatalogItem}
          />
        )}

        {activeTab === 'clients' && (
          <ClientsDirectory
            clients={workspace.clients}
            invoices={workspace.invoices}
            dueRecurringClients={dueRecurringClients}
            defaultCurrency={workspace.profile.defaultCurrency}
            defaultPaymentTerms={workspace.profile.defaultPaymentTerms}
            onSaveClient={handleSaveClientRecord}
            onDeleteClient={handleDeleteClient}
            onCreateInvoiceForClient={(client) => handleCreateNewInvoice(client)}
            onBillClientAgain={handleBillClientAgain}
            onCreateRecurringDraft={handleCreateRecurringDraft}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            key={
              workspace.profile.name +
              workspace.profile.invoicePrefix +
              workspace.profile.defaultCurrency +
              String(workspace.profile.isVatRegistered) +
              (workspace.profile.paymentGateways?.length ?? 0)
            }
            profile={workspace.profile}
            initialSection={profileSection}
            onSaveProfile={handleSaveProfile}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onChangeSettings={handleChangeSettings}
            onExportCsv={handleExportCsv}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      <footer
        className={`no-print border-t border-zinc-200/80 bg-white mt-10 sm:mt-12 ${
          activeTab === 'editor' ? 'pb-20 lg:pb-0' : ''
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500">
          <p>
            Folio · Free offline-first invoicing — stored privately on your device, zero sign-up required.
          </p>
          <p className="font-mono text-[11px] text-zinc-400">invoice.space.fast</p>
        </div>
      </footer>

      {/* Isolated Print-Only Invoice Sheet */}
      <InvoicePreview
        invoice={printTarget ?? currentInvoice}
        paymentGateways={workspace.profile.paymentGateways ?? []}
        isPrintClone
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed z-50 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm bg-zinc-950 text-white text-xs font-medium px-4 py-3 sm:py-2.5 rounded-md shadow-lg ${
            activeTab === 'editor' ? 'bottom-20 lg:bottom-5' : 'bottom-5'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
