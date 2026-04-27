import {
  collection, doc, addDoc, updateDoc, deleteDoc,
  getDocs, getDoc, query, orderBy, limit,
  serverTimestamp, writeBatch, onSnapshot, setDoc,
  where,
} from 'firebase/firestore';
import type { QueryConstraint, DocumentData } from 'firebase/firestore';
import { db } from './config';
import type {
  Product, Customer, Bill, Payment, Expense, BusinessSettings,
} from '../types';

// ─── Root path matches BackupWorker: /backups/{userId}/{collection} ───────────
const userCol = (userId: string, col: string) =>
  collection(db, 'backups', userId, col);

// ─── Generic helpers ──────────────────────────────────────────────────────────

export const addDocument = async (
  userId: string,
  colName: string,
  data: DocumentData,
): Promise<string> => {
  const ref = await addDoc(userCol(userId, colName), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

export const updateDocument = async (
  userId: string,
  colName: string,
  id: string,
  data: DocumentData,
): Promise<void> => {
  const ref = doc(db, 'backups', userId, colName, id);
  await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
};

export const deleteDocument = async (
  userId: string,
  colName: string,
  id: string,
): Promise<void> => {
  const ref = doc(db, 'backups', userId, colName, id);
  await deleteDoc(ref);
};

export const getDocuments = async <T>(
  userId: string,
  colName: string,
  constraints: QueryConstraint[] = [],
): Promise<T[]> => {
  const q = query(userCol(userId, colName), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as T));
};

export const subscribeToCollection = <T>(
  userId: string,
  colName: string,
  callback: (data: T[]) => void,
  constraints: QueryConstraint[] = [],
): (() => void) => {
  const q = query(userCol(userId, colName), ...constraints);
  return onSnapshot(q, snap => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as T)));
  });
};

// ─── Products ─────────────────────────────────────────────────────────────────
// Firestore fields: id, name, sellingPrice, costPrice, quantity, unit,
//                   category, minStockLevel, barcode, gstPercent, allowPartial

export const productService = {
  getAll: (userId: string) =>
    getDocuments<Product>(userId, 'products', [orderBy('name')]),

  add: async (userId: string, data: Omit<Product, 'id'>): Promise<string> => {
    const ref = doc(userCol(userId, 'products'));
    await setDoc(ref, { ...data, id: ref.id });
    return ref.id;
  },

  update: (userId: string, id: string, data: Partial<Product>) =>
    updateDocument(userId, 'products', id, data),

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'products', id),

  subscribe: (userId: string, cb: (data: Product[]) => void) =>
    subscribeToCollection<Product>(userId, 'products', cb, [orderBy('name')]),

  bulkAdd: async (userId: string, products: Omit<Product, 'id'>[]) => {
    const batch = writeBatch(db);
    products.forEach(p => {
      const ref = doc(userCol(userId, 'products'));
      batch.set(ref, { ...p, id: ref.id });
    });
    await batch.commit();
  },
};

// ─── Customers ────────────────────────────────────────────────────────────────
// Firestore fields: id, name, phone, address, latitude, longitude,
//                   totalPurchase, totalPaid, balance

export const customerService = {
  getAll: (userId: string) =>
    getDocuments<Customer>(userId, 'customers', [orderBy('name')]),

  add: async (userId: string, data: Omit<Customer, 'id'>): Promise<string> => {
    const ref = doc(userCol(userId, 'customers'));
    await setDoc(ref, { ...data, id: ref.id });
    return ref.id;
  },

  update: (userId: string, id: string, data: Partial<Customer>) =>
    updateDocument(userId, 'customers', id, data),

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'customers', id),

  subscribe: (userId: string, cb: (data: Customer[]) => void) =>
    subscribeToCollection<Customer>(userId, 'customers', cb, [orderBy('name')]),
};

// ─── Bills ────────────────────────────────────────────────────────────────────
// Firestore fields: id, customerId, customerName, items[], itemsTotal,
//                   gstTotal, grandTotal, paidAmount, balance, timestamp, isRefunded

export const billService = {
  getAll: (userId: string) =>
    getDocuments<Bill>(userId, 'bills', [orderBy('timestamp', 'desc')]),

  subscribe: (userId: string, cb: (data: Bill[]) => void) =>
    subscribeToCollection<Bill>(userId, 'bills', cb, [orderBy('timestamp', 'desc')]),

  getRecent: (userId: string, count = 10) =>
    getDocuments<Bill>(userId, 'bills', [orderBy('timestamp', 'desc'), limit(count)]),
};

// ─── Expenses ─────────────────────────────────────────────────────────────────
// Firestore fields: id, title, amount, date

export const expenseService = {
  getAll: (userId: string) =>
    getDocuments<Expense>(userId, 'expenses', [orderBy('date', 'desc')]),

  add: async (userId: string, data: Omit<Expense, 'id'>): Promise<string> => {
    const ref = doc(userCol(userId, 'expenses'));
    await setDoc(ref, { ...data, id: ref.id });
    return ref.id;
  },

  update: (userId: string, id: string, data: Partial<Expense>) =>
    updateDocument(userId, 'expenses', id, data),

  delete: (userId: string, id: string) =>
    deleteDocument(userId, 'expenses', id),

  subscribe: (userId: string, cb: (data: Expense[]) => void) =>
    subscribeToCollection<Expense>(userId, 'expenses', cb, [orderBy('date', 'desc')]),
};

// ─── Payments (web-only — not synced to mobile) ───────────────────────────────
export const paymentService = {
  add: (userId: string, data: Omit<Payment, 'id'>) =>
    addDocument(userId, 'payments', data),

  getByCustomer: (userId: string, customerId: string) =>
    getDocuments<Payment>(userId, 'payments', [
      where('customerId', '==', customerId),
      orderBy('createdAt', 'desc'),
    ]),
};

// ─── Settings (web-only) ──────────────────────────────────────────────────────
export const settingsService = {
  get: async (userId: string): Promise<BusinessSettings> => {
    const ref = doc(db, 'backups', userId, 'settings', 'business');
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as BusinessSettings) : {};
  },

  save: async (userId: string, data: BusinessSettings): Promise<void> => {
    const ref = doc(db, 'backups', userId, 'settings', 'business');
    try {
      await updateDoc(ref, { ...data, updatedAt: serverTimestamp() });
    } catch {
      await setDoc(ref, { ...data, updatedAt: serverTimestamp() });
    }
  },
};