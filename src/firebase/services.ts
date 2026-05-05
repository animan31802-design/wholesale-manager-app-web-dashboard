import {
  collection, doc, getDocs, getDoc, query, orderBy, limit,
  serverTimestamp, writeBatch, onSnapshot, setDoc, deleteDoc,
} from 'firebase/firestore';
import type { QueryConstraint } from 'firebase/firestore';
import { db } from './config';
import type {
  Product, Customer, Bill, Expense, BusinessSettings, Ledger,
  Supplier, Purchase, SupplierLedger, ProductSupplierLink,
} from '../types';

// ─── Root path matches Android BackupWorker exactly ───────────────────────────
const userCol = (userId: string, col: string) =>
  collection(db, 'backups', userId, col);

const userDocRef = (userId: string, col: string, id: string) =>
  doc(db, 'backups', userId, col, id);

// ─── Generic helpers ──────────────────────────────────────────────────────────

export const getDocuments = async <T>(
  userId: string,
  colName: string,
  constraints: QueryConstraint[] = [],
): Promise<T[]> => {
  const q    = query(userCol(userId, colName), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ ...d.data() } as T));
};

export const deleteDocument = async (
  userId: string,
  colName: string,
  id: string,
): Promise<void> => {
  await deleteDoc(userDocRef(userId, colName, id));
};

export const subscribeToCollection = <T>(
  userId: string,
  colName: string,
  callback: (data: T[]) => void,
  constraints: QueryConstraint[] = [],
): (() => void) => {
  const q = query(userCol(userId, colName), ...constraints);
  return onSnapshot(q, snap => {
    callback(snap.docs.map(d => ({ ...d.data() } as T)));
  });
};

// ─── Products ─────────────────────────────────────────────────────────────────
// CRITICAL: Firestore document ID MUST equal the product's id field.
// Android BackupWorker writes:
//   userDoc.collection("products").document(p.id).set(...)
// Web must do the same so mobile restore finds the correct document.

export const productService = {
  getAll: (userId: string) =>
    getDocuments<Product>(userId, 'products', [orderBy('name')]),

  add: async (userId: string, data: Omit<Product, 'id'>): Promise<string> => {
    const newId = crypto.randomUUID();
    await setDoc(userDocRef(userId, 'products', newId), { ...data, id: newId });
    return newId;
  },

  update: async (userId: string, id: string, data: Partial<Product>): Promise<void> => {
    await setDoc(userDocRef(userId, 'products', id), { ...data, id }, { merge: true });
  },

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'products', id),

  subscribe: (userId: string, cb: (data: Product[]) => void) =>
    subscribeToCollection<Product>(userId, 'products', cb, [orderBy('name')]),

  bulkAdd: async (userId: string, products: Omit<Product, 'id'>[]): Promise<void> => {
    const batch = writeBatch(db);
    products.forEach(p => {
      const newId = crypto.randomUUID();
      batch.set(userDocRef(userId, 'products', newId), { ...p, id: newId });
    });
    await batch.commit();
  },
};

// ─── Customers ────────────────────────────────────────────────────────────────

export const customerService = {
  getAll: (userId: string) =>
    getDocuments<Customer>(userId, 'customers', [orderBy('name')]),

  add: async (userId: string, data: Omit<Customer, 'id'>): Promise<string> => {
    const newId = crypto.randomUUID();
    await setDoc(userDocRef(userId, 'customers', newId), { ...data, id: newId });
    return newId;
  },

  update: async (userId: string, id: string, data: Partial<Customer>): Promise<void> => {
    await setDoc(userDocRef(userId, 'customers', id), { ...data, id }, { merge: true });
  },

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'customers', id),

  subscribe: (userId: string, cb: (data: Customer[]) => void) =>
    subscribeToCollection<Customer>(userId, 'customers', cb, [orderBy('name')]),
};

// ─── Bills ────────────────────────────────────────────────────────────────────
// READ-ONLY from web. Only mobile creates bills.

export const billService = {
  getAll: (userId: string) =>
    getDocuments<Bill>(userId, 'bills', [orderBy('timestamp', 'desc')]),

  subscribe: (userId: string, cb: (data: Bill[]) => void) =>
    subscribeToCollection<Bill>(userId, 'bills', cb, [orderBy('timestamp', 'desc')]),

  getRecent: (userId: string, count = 10) =>
    getDocuments<Bill>(userId, 'bills', [orderBy('timestamp', 'desc'), limit(count)]),
};

// ─── Customer Ledger ──────────────────────────────────────────────────────────
// CRITICAL: Web payments MUST write a ledger entry so mobile restore
// can reconstruct customer balances correctly.
// Mobile ledger type values are uppercase: 'CREDIT' | 'PAYMENT'

export const ledgerService = {
  addPayment: async (
    userId: string,
    customerId: string,
    amount: number,
    note: string,
  ): Promise<void> => {
    const newId = crypto.randomUUID();
    const entry: Ledger = {
      id:         newId,
      customerId,
      amount,
      type:      'PAYMENT',
      billId:    '',
      note:      note.trim() || 'Web payment',
      timestamp: Date.now(),
    };
    await setDoc(userDocRef(userId, 'ledger', newId), entry);
  },

  getByCustomer: (userId: string, customerId: string) =>
    getDocuments<Ledger>(userId, 'ledger', [
      orderBy('timestamp', 'desc'),
    ]).then(entries => entries.filter(e => e.customerId === customerId)),
};

// ─── Expenses ─────────────────────────────────────────────────────────────────

export const expenseService = {
  getAll: (userId: string) =>
    getDocuments<Expense>(userId, 'expenses', [orderBy('date', 'desc')]),

  add: async (userId: string, data: Omit<Expense, 'id'>): Promise<string> => {
    const newId = crypto.randomUUID();
    await setDoc(userDocRef(userId, 'expenses', newId), { ...data, id: newId });
    return newId;
  },

  update: async (userId: string, id: string, data: Partial<Expense>): Promise<void> => {
    await setDoc(userDocRef(userId, 'expenses', id), { ...data, id }, { merge: true });
  },

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'expenses', id),

  subscribe: (userId: string, cb: (data: Expense[]) => void) =>
    subscribeToCollection<Expense>(userId, 'expenses', cb, [orderBy('date', 'desc')]),
};

// ─── Suppliers ────────────────────────────────────────────────────────────────
// Document ID must equal supplier id — matches Android BackupWorker.
// balance = amount owed TO supplier (from credit purchases).

export const supplierService = {
  getAll: (userId: string) =>
    getDocuments<Supplier>(userId, 'suppliers', [orderBy('name')]),

  add: async (userId: string, data: Omit<Supplier, 'id'>): Promise<string> => {
    const newId = crypto.randomUUID();
    await setDoc(userDocRef(userId, 'suppliers', newId), { ...data, id: newId });
    return newId;
  },

  update: async (userId: string, id: string, data: Partial<Supplier>): Promise<void> => {
    await setDoc(userDocRef(userId, 'suppliers', id), { ...data, id }, { merge: true });
  },

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'suppliers', id),

  subscribe: (userId: string, cb: (data: Supplier[]) => void) =>
    subscribeToCollection<Supplier>(userId, 'suppliers', cb, [orderBy('name')]),
};

// ─── Purchases ────────────────────────────────────────────────────────────────
// READ-ONLY from web. Only mobile creates purchases.
// Web can record supplier payments (reduces balance + writes supplier_ledger).

export const purchaseService = {
  getAll: (userId: string) =>
    getDocuments<Purchase>(userId, 'purchases', [orderBy('timestamp', 'desc')]),

  subscribe: (userId: string, cb: (data: Purchase[]) => void) =>
    subscribeToCollection<Purchase>(userId, 'purchases', cb, [orderBy('timestamp', 'desc')]),
};

// ─── Supplier Ledger ──────────────────────────────────────────────────────────
// Web payments MUST write a supplier_ledger entry so mobile restore
// can reconstruct supplier balances correctly.

export const supplierLedgerService = {
  addPayment: async (
    userId: string,
    supplierId: string,
    amount: number,
    note: string,
  ): Promise<void> => {
    const newId = crypto.randomUUID();
    const entry: SupplierLedger = {
      id:         newId,
      supplierId,
      amount,
      type:       'payment',   // lowercase — matches Android SupplierLedger type values
      purchaseId: '',
      note:       note.trim() || 'Web payment',
      timestamp:  Date.now(),
    };
    await setDoc(userDocRef(userId, 'supplier_ledger', newId), entry);
  },

  getAll: (userId: string) =>
    getDocuments<SupplierLedger>(userId, 'supplier_ledger', [orderBy('timestamp', 'desc')]),
};

// ─── Product–Supplier Links ───────────────────────────────────────────────────
// READ-ONLY from web — managed only by the mobile app.

export const productSupplierService = {
  getAll: (userId: string) =>
    getDocuments<ProductSupplierLink>(userId, 'product_suppliers', []),

  subscribe: (userId: string, cb: (data: ProductSupplierLink[]) => void) =>
    subscribeToCollection<ProductSupplierLink>(userId, 'product_suppliers', cb, []),
};

// ─── Settings (web-only — not synced to mobile) ───────────────────────────────

export const settingsService = {
  get: async (userId: string): Promise<BusinessSettings> => {
    const ref  = doc(db, 'backups', userId, 'settings', 'business');
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as BusinessSettings) : {};
  },

  save: async (userId: string, data: BusinessSettings): Promise<void> => {
    const ref = doc(db, 'backups', userId, 'settings', 'business');
    await setDoc(ref, { ...data, updatedAt: serverTimestamp() }, { merge: true });
  },
};