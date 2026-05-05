import { useState, useMemo } from 'react';
import { Plus, Truck, Edit2, Trash2, CreditCard, History } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { useAuth } from '../../store/AuthContext';
import { supplierService, supplierLedgerService } from '../../firebase/services';
import { fmt } from '../../utils/helpers';
import type { Supplier, Purchase } from '../../types';
import toast from 'react-hot-toast';

interface SupplierForm { name: string; phone: string; address: string; }
const EMPTY_FORM: SupplierForm = { name: '', phone: '', address: '' };

export default function SuppliersPage() {
  const { suppliers, purchases } = useApp();
  const { user }                 = useAuth();
  const uid                      = user!.uid;

  const [search,       setSearch]       = useState('');
  const [filter,       setFilter]       = useState<'all' | 'due' | 'clear'>('all');
  const [modalOpen,    setModalOpen]    = useState(false);
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null);
  const [form,         setForm]         = useState<SupplierForm>(EMPTY_FORM);
  const [loading,      setLoading]      = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [deleting,     setDeleting]     = useState(false);
  const [payModal,     setPayModal]     = useState<Supplier | null>(null);
  const [payAmount,    setPayAmount]    = useState('');
  const [payNote,      setPayNote]      = useState('');
  const [historyModal, setHistoryModal] = useState<Supplier | null>(null);

  const filtered = useMemo(() => {
    let list = [...suppliers];
    if (search) list = list.filter(s =>
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.phone?.includes(search),
    );
    if (filter === 'due')   list = list.filter(s => s.balance > 0);
    if (filter === 'clear') list = list.filter(s => s.balance <= 0);
    return list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  }, [suppliers, search, filter]);

  const getSupplierPurchases = (sid: string): Purchase[] =>
    purchases
      .filter(p => p.supplierId === sid)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 15);

  const openAdd  = () => { setEditSupplier(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (s: Supplier) => {
    setEditSupplier(s);
    setForm({ name: s.name, phone: s.phone || '', address: s.address || '' });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return toast.error('Supplier name is required');
    setLoading(true);
    try {
      if (editSupplier) {
        // Only update editable fields — never touch balance
        await supplierService.update(uid, editSupplier.id, {
          name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
        });
        toast.success('Supplier updated');
      } else {
        await supplierService.add(uid, {
          name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
          balance: 0, latitude: null, longitude: null,
        });
        toast.success('Supplier added');
      }
      setModalOpen(false);
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await supplierService.delete(uid, deleteTarget.id);
      toast.success('Supplier deleted');
      setDeleteTarget(null);
    } catch (e) { toast.error((e as Error).message); }
    finally { setDeleting(false); }
  };

  // Record payment to supplier — updates balance + writes supplier_ledger entry
  // so mobile restore can reconstruct supplier balance correctly.
  const handlePayment = async () => {
    if (!payModal) return;
    const amount = parseFloat(payAmount);
    if (!amount || amount <= 0) return toast.error('Enter a valid amount');
    if (amount > payModal.balance)
      return toast.error(`Cannot exceed balance of ${fmt.currency(payModal.balance)}`);

    setLoading(true);
    try {
      const newBalance = parseFloat((payModal.balance - amount).toFixed(2));

      // Step 1: Update supplier document balance
      await supplierService.update(uid, payModal.id, { balance: newBalance });

      // Step 2: Write supplier_ledger entry — mobile reads this on restore
      await supplierLedgerService.addPayment(uid, payModal.id, amount, payNote);

      toast.success(`${fmt.currency(amount)} payment recorded`);
      setPayModal(null); setPayAmount(''); setPayNote('');
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const totalOwed = suppliers.reduce((s, sup) => s + (sup.balance || 0), 0);
  const setField  = (k: keyof SupplierForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Suppliers"
        subtitle={`${suppliers.length} suppliers • ${fmt.currency(totalOwed)} total owed`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
              <Truck size={18} className="text-brand-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-slate-50">{suppliers.length}</p>
              <p className="text-xs text-slate-500">Total Suppliers</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <CreditCard size={18} className="text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-amber-400">
                {suppliers.filter(s => s.balance > 0).length}
              </p>
              <p className="text-xs text-slate-500">With Pending Balance</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <CreditCard size={18} className="text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-red-400">{fmt.currency(totalOwed)}</p>
              <p className="text-xs text-slate-500">Total Outstanding</p>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Search by name or phone..." className="w-72" />
          <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1">
            {(['all', 'due', 'clear'] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  filter === f ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'
                }`}>
                {f === 'all' ? 'All' : f === 'due' ? 'Has Balance' : 'Cleared'}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <button onClick={openAdd} className="btn-primary">
            <Plus size={16} /> Add Supplier
          </button>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-surface-100">
              <tr>
                <th className="table-th">Supplier</th>
                <th className="table-th">Phone</th>
                <th className="table-th">Address</th>
                <th className="table-th">Purchases</th>
                <th className="table-th">Balance (Owed)</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-16">
                  <EmptyState icon={Truck} title="No suppliers found"
                    description="Add your first supplier to get started"
                    action={<button onClick={openAdd} className="btn-primary mx-auto">+ Add Supplier</button>} />
                </td></tr>
              ) : filtered.map(s => {
                const supplierPurchases = purchases.filter(p => p.supplierId === s.id);
                const totalPurchased    = supplierPurchases.reduce((t, p) => t + (p.grandTotal || 0), 0);
                return (
                  <tr key={s.id} className="hover:bg-surface-100/50 transition-colors group">
                    <td className="table-td">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500/30 to-emerald-600/30 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xs font-bold">
                          {s.name?.[0]?.toUpperCase()}
                        </div>
                        <p className="font-medium text-slate-200">{s.name}</p>
                      </div>
                    </td>
                    <td className="table-td text-slate-400">{s.phone || '—'}</td>
                    <td className="table-td text-slate-500 text-xs max-w-[120px] truncate">{s.address || '—'}</td>
                    <td className="table-td text-slate-300">
                      <div>
                        <p>{fmt.currency(totalPurchased)}</p>
                        <p className="text-xs text-slate-500">{supplierPurchases.length} orders</p>
                      </div>
                    </td>
                    <td className="table-td">
                      {s.balance > 0 ? (
                        <div className="flex items-center gap-2">
                          <span className="text-red-400 font-display font-semibold">{fmt.currency(s.balance)}</span>
                          <button
                            onClick={() => { setPayModal(s); setPayAmount(''); setPayNote(''); }}
                            className="text-[10px] text-green-400 hover:text-green-300 border border-green-500/30 px-2 py-0.5 rounded-lg">
                            Pay
                          </button>
                        </div>
                      ) : (
                        <span className="badge bg-green-500/10 text-green-400 border border-green-500/20">Cleared</span>
                      )}
                    </td>
                    <td className="table-td">
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => setHistoryModal(s)}
                          className="p-1.5 rounded-lg hover:bg-surface-200 text-slate-500 hover:text-slate-300">
                          <History size={14} />
                        </button>
                        <button onClick={() => openEdit(s)}
                          className="p-1.5 rounded-lg hover:bg-brand-500/10 text-slate-500 hover:text-brand-400">
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => setDeleteTarget(s)}
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-800 text-xs text-slate-500">
              {filtered.length} suppliers shown
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editSupplier ? 'Edit Supplier' : 'Add Supplier'}>
        <div className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name} onChange={setField('name')}
              placeholder="Supplier / Company name" autoFocus />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={form.phone} onChange={setField('phone')}
              placeholder="Mobile number" type="tel" />
          </div>
          <div>
            <label className="label">Address</label>
            <textarea className="input resize-none" rows={2} value={form.address}
              onChange={setField('address')} placeholder="Full address" />
          </div>
          {editSupplier && (
            <div className="p-3 rounded-xl bg-surface-100 border border-slate-700">
              <p className="text-xs text-slate-500 mb-2">Balance — managed by mobile app</p>
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Outstanding Balance</p>
                <p className={`text-sm font-semibold ${editSupplier.balance > 0 ? 'text-red-400' : 'text-green-400'}`}>
                  {fmt.currency(editSupplier.balance)}
                </p>
              </div>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button onClick={handleSave} disabled={loading} className="btn-primary flex-1 justify-center">
              {loading ? 'Saving...' : editSupplier ? 'Update' : 'Add Supplier'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} title="Record Payment to Supplier" size="sm">
        {payModal && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20">
              <p className="text-sm font-medium text-slate-200">{payModal.name}</p>
              <p className="text-lg font-display font-bold text-red-400 mt-1">
                Outstanding: {fmt.currency(payModal.balance)}
              </p>
            </div>
            <div>
              <label className="label">Payment Amount (₹)</label>
              <input className="input" type="number" value={payAmount}
                onChange={e => setPayAmount(e.target.value)} placeholder="Amount paid" autoFocus />
            </div>
            <div>
              <label className="label">Note (optional)</label>
              <input className="input" value={payNote}
                onChange={e => setPayNote(e.target.value)} placeholder="e.g. NEFT transfer" />
            </div>
            {payAmount && parseFloat(payAmount) > 0 && (
              <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20">
                <p className="text-xs text-green-400">
                  Remaining: {fmt.currency(Math.max(0, payModal.balance - parseFloat(payAmount)))}
                </p>
              </div>
            )}
            <div className="p-3 rounded-xl bg-surface-100 border border-slate-700">
              <p className="text-[10px] text-slate-500">
                Updates Firestore balance and writes a supplier ledger entry.
                Mobile app reflects this after next restore.
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setPayModal(null)} className="btn-secondary flex-1 justify-center">Cancel</button>
              <button onClick={handlePayment} disabled={loading} className="btn-primary flex-1 justify-center">
                {loading ? 'Saving...' : 'Record Payment'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Purchase History Modal */}
      <Modal open={!!historyModal} onClose={() => setHistoryModal(null)}
        title={`Purchases — ${historyModal?.name}`} size="lg">
        {historyModal && (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {getSupplierPurchases(historyModal.id).length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-10">No purchases found</p>
            ) : getSupplierPurchases(historyModal.id).map(p => (
              <div key={p.id}
                className="flex items-center justify-between p-3 rounded-xl bg-surface-100 border border-slate-700">
                <div>
                  <p className="text-sm font-medium text-slate-200">
                    {p.poNumber || p.id.slice(0, 8).toUpperCase()}
                  </p>
                  <p className="text-xs text-slate-500">{fmt.dateTime(p.timestamp)}</p>
                  <p className="text-xs text-slate-600">{(p.items || []).length} items</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-display font-bold text-slate-100">{fmt.currency(p.grandTotal)}</p>
                  {p.gstTotal > 0 && <p className="text-xs text-slate-500">GST: {fmt.currency(p.gstTotal)}</p>}
                  {p.balance > 0
                    ? <p className="text-xs text-red-400">Due: {fmt.currency(p.balance)}</p>
                    : <p className="text-xs text-green-400">Paid</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete} loading={deleting}
        title="Delete Supplier"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`} />
    </div>
  );
}