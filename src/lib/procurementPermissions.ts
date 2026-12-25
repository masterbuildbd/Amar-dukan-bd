import { AuthSession, Purchase, PurchaseDocumentType } from '../types';

export function isDeveloperPortal(
  session: Pick<AuthSession, 'portal'> | null | undefined,
  developerMode = false
): boolean {
  return Boolean(developerMode || session?.portal === 'developer');
}

export function canCreateGoodsReceipt(
  session: Pick<AuthSession, 'portal' | 'role'> | null | undefined,
  developerMode = false
): boolean {
  if (isDeveloperPortal(session, developerMode)) return true;
  return session?.role === 'Shop Owner';
}

export function canManageProcurementDocType(
  docType: PurchaseDocumentType,
  isDeveloper: boolean
): boolean {
  if (isDeveloper) return true;
  // Shop Owners can submit PRNs, direct purchases, and warehouse transfers/returns,
  // while PO creation, GRN actions inside PO table, and Putaway staging stay Developer-only.
  return docType !== 'PO' && docType !== 'GRN' && docType !== 'PENDING_PUTAWAY';
}

export interface DocumentActionPermissions {
  canApprovePrn: boolean;
  canConvertPrnToPo: boolean;
  canReceiveGr: boolean;
  canStagePutaway: boolean;
  canCompletePutaway: boolean;
  canCancelDoc: boolean;
  readOnlyStatusNote: string | null;
}

export function getDocumentActionPermissions(
  doc: Pick<Purchase, 'type' | 'status' | 'items'>,
  isDeveloper: boolean,
  lang: 'en' | 'bn' = 'en'
): DocumentActionPermissions {
  const isPrn = doc.type === 'PR' || doc.type === 'PR_CASH';
  const isPo = doc.type === 'PO';
  const isPendingPutaway = doc.status === 'pending_putaway';

  const eligibleForGr =
    (isPo && (doc.status === 'ordered' || doc.status === 'partially_received')) ||
    (isPrn && (doc.status === 'approved' || doc.status === 'partially_received'));

  if (isDeveloper) {
    return {
      canApprovePrn: isPrn && doc.status === 'requisition',
      canConvertPrnToPo: isPrn && doc.status === 'approved',
      canReceiveGr: eligibleForGr,
      canStagePutaway: isPo && (doc.status === 'ordered' || doc.status === 'partially_received'),
      canCompletePutaway: isPendingPutaway,
      canCancelDoc:
        (isPrn && (doc.status === 'requisition' || doc.status === 'approved')) ||
        (isPo && doc.status === 'ordered'),
      readOnlyStatusNote: null,
    };
  }

  // Shop Owner / Shop Staff: read-only status tracking for PO, GR, and Putaway actions
  let readOnlyStatusNote: string | null = null;
  if (isPendingPutaway) {
    readOnlyStatusNote =
      lang === 'bn' ? 'ডেভেলপার অ্যাকশন বাকি · Putaway' : 'Developer Only · Pending Putaway';
  } else if (isPo) {
    if (doc.status === 'ordered') {
      readOnlyStatusNote =
        lang === 'bn'
          ? 'ডেভেলপার অ্যাকশন বাকি · Putaway / GR / Cancel'
          : 'Developer Only · Awaiting Putaway / GR';
    } else if (doc.status === 'partially_received') {
      const totalOrdered = doc.items.reduce((acc, i) => acc + (i.orderedQty ?? i.qty), 0);
      const totalRcvd = doc.items.reduce((acc, i) => acc + (i.receivedQty ?? 0), 0);
      readOnlyStatusNote =
        lang === 'bn'
          ? `ডেভেলপার অ্যাকশন · আংশিক GR (${totalRcvd}/${totalOrdered})`
          : `Developer Only · Partial GR (${totalRcvd}/${totalOrdered})`;
    } else if (doc.status === 'received') {
      readOnlyStatusNote =
        lang === 'bn' ? 'ডেভেলপার কর্তৃক সম্পন্ন' : 'Completed by Developer';
    } else if (doc.status === 'cancelled') {
      readOnlyStatusNote =
        lang === 'bn' ? 'ডেভেলপার কর্তৃক বাতিল' : 'Cancelled by Developer';
    }
  } else if (isPrn && doc.status === 'approved') {
    readOnlyStatusNote =
      lang === 'bn' ? 'অনুমোদিত · ডেভেলপার PO/GR করবেন' : 'Approved · Developer PO/GR Pending';
  } else if (isPrn && doc.status === 'partially_received') {
    readOnlyStatusNote =
      lang === 'bn' ? 'ডেভেলপার আংশিক GR সম্পন্ন' : 'Developer Partial GR';
  } else if (isPrn && doc.status === 'cancelled') {
    readOnlyStatusNote =
      lang === 'bn' ? 'ডেভেলপার কর্তৃক বাতিল' : 'Cancelled by Developer';
  }

  return {
    canApprovePrn: false,
    canConvertPrnToPo: false,
    canReceiveGr: false,
    canStagePutaway: false,
    canCompletePutaway: false,
    // Cancelling PRNs and POs is strictly Developer-only
    canCancelDoc: false,
    readOnlyStatusNote,
  };
}
