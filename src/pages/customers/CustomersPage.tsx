import { useState, useMemo } from 'react';
import { Plus, Users, Edit2, Trash2, CreditCard, History } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { useAuth } from '../../store/AuthContext';
import { customerService, ledgerService } from '../../firebase/services';
import { fmt } from '../../utils/helpers';
import type { Customer, Bill } from '../../types';
import toast from 'react-hot-toast';

interface CustomerForm { name: string; phone: string; address: string; }
const EMPTY_FORM: CustomerForm = { name: '', phone: '', address: '' };

export default function CustomersPage() {
  const { customers, bills } = useApp();
  const { user }             = useAuth();
  const uid                  = user!.uid;

  const [search,       setSearch]       = useState('');
  const [filter,       setFilter]       = useState<'all' | 'due' | 'clear'>('all');
  const [modalOpen,    setModalOpen]    = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [form,         setForm]         = useState<CustomerForm>(EMPTY_FORM);
  const [loading,      setLoading]      = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting,     setDeleting]     = useState(false);
  const [payModal,     setPayModal]     = useState<Customer | null>(null);
  const [payAmount,    setPayAmount]    = useState('');
  const [payNote,      setPayNote]      = useState('');
  const [historyModal, setHistoryModal] = useState<Customer | null>(null);

  const filtered = useMemo(() => {
    let list = [...customers];
    if (search) list = list.filter(c =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search),
    );
    if (filter === 'due')   list = list.filter(c => c.balance > 0);
    if (filter === 'clear') list = list.filter(c => c.balance <= 0);
    return list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  }, [customers, search, filter]);

  const getCustomerBills = (cid: string): Bill[] =>
    bills.filter(b => b.customerId === cid)
         .sort((a, b) => b.timestamp - a.timestamp)
         .slice(0, 15);

  const openAdd  = () => { setEditCustomer(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (c: Customer) => {
    setEditCustomer(c);
    setForm({ name: c.name, phone: c.phone || '', address: c.address || '' });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return toast.error('Customer name is required');
    setLoading(true);
    try {
      if (editCustomer) {
        // Only update name/phone/address — never touch balance fields
        await customerService.update(uid, editCustomer.id, {
          name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
        });
        toast.success('Customer updated');
      } else {
        await customerService.add(uid, {
          name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
          totalPurchase: 0, totalPaid: 0, balance: 0, latitude: null, longitude: null,
        });
        toast.success('Customer added');
      }
      setModalOpen(false);
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await customerService.delete(uid, deleteTarget.id);
      toast.success('Customer deleted');
      setDeleteTarget(null);
    } catch (e) { toast.error((e as Error).message); }
    finally { setDeleting(false); }
  };

  // ─── Payment: update customer + write ledger entry ────────────────────────
  // Mobile restore reads the ledger collection to rebuild customer balances.
  // Without the ledger entry, the next mobile restore would reset the balance.
  const handlePayment = async () => {
    if (!payModal) return;
    const amount = parseFloat(payAmount);
    if (!amount || amount <= 0) return toast.error('Enter a valid amount');
    if (amount > payModal.balance)
      return toast.error(`Cannot exceed balance of ${fmt.currency(payModal.balance)}`);

    setLoading(true);
    try {
      const newBalance   = parseFloat((payModal.balance - amount).toFixed(2));
      const newTotalPaid = parseFloat(((payModal.totalPaid || 0) + amount).toFixed(2));

      // Step 1: Update customer document
      await customerService.update(uid, payModal.id, {
        balance: newBalance, totalPaid: newTotalPaid,
      });

      // Step 2: Write ledger entry — mobile reads this on restore
      await ledgerService.addPayment(uid, payModal.id, amount, payNote);

      toast.success(`${fmt.currency(amount)} payment recorded`);
      setPayModal(null); setPayAmount(''); setPayNote('');
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const totalDue = customers.reduce((s, c) => s + (c.balance || 0), 0);
  const setField = (k: keyof CustomerForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Customers"
        subtitle={`${customers.length} customers • ${fmt.currency(totalDue)} total due`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
              <Users size={18} className="text-brand-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-slate-50">{customers.length}</p>
              <p className="text-xs text-slate-500">Total Customers</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <CreditCard size={18} className="text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-amber-400">
                {customers.filter(c => c.balance > 0).length}
              </p>
              <p className="text-xs text-slate-500">With Pending Due</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <CreditCard size={18} className="text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-red-400">{fmt.currency(totalDue)}</p>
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
                {f === 'all' ? 'All' : f === 'due' ? 'Has Due' : 'Cleared'}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <button onClick={openAdd} className="btn-primary">
            <Plus size={16} /> Add Customer
          </button>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-surface-100">
              <tr>
                <th className="table-th">Customer</th>
                <th className="table-th">Phone</th>
                <th className="table-th">Address</th>
                <th className="table-th">Total Purchase</th>
                <th className="table-th">Total Paid</th>
                <th className="table-th">Balance (Due)</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-16">
                  <EmptyState icon={Users} title="No customers found"
                    description="Add your first customer to get started"
                    action={<button onClick={openAdd} className="btn-primary mx-auto">+ Add Customer</button>} />
                </td></tr>
              ) : filtered.map(c => (
                <tr key={c.id} className="hover:bg-surface-100/50 transition-colors group">
                  <td className="table-td">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500/30 to-brand-600/30 border border-brand-500/20 flex items-center justify-center text-brand-400 text-xs font-bold">
                        {c.name?.[0]?.toUpperCase()}
                      </div>
                      <p className="font-medium text-slate-200">{c.name}</p>
                    </div>
                  </td>
                  <td className="table-td text-slate-400">{c.phone || '—'}</td>
                  <td className="table-td text-slate-500 text-xs max-w-[120px] truncate">{c.address || '—'}</td>
                  <td className="table-td text-slate-300">{fmt.currency(c.totalPurchase)}</td>
                  <td className="table-td text-green-400">{fmt.currency(c.totalPaid)}</td>
                  <td className="table-td">
                    {c.balance > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="text-red-400 font-display font-semibold">{fmt.currency(c.balance)}</span>
                        <button onClick={() => { setPayModal(c); setPayAmount(''); setPayNote(''); }}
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
                      <button onClick={() => setHistoryModal(c)}
                        className="p-1.5 rounded-lg hover:bg-surface-200 text-slate-500 hover:text-slate-300">
                        <History size={14} />
                      </button>
                      <button onClick={() => openEdit(c)}
                        className="p-1.5 rounded-lg hover:bg-brand-500/10 text-slate-500 hover:text-brand-400">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => setDeleteTarget(c)}
                        className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-800 text-xs text-slate-500">
              {filtered.length} customers shown
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editCustomer ? 'Edit Customer' : 'Add Customer'}>
        <div className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name} onChange={setField('name')}
              placeholder="Customer name" autoFocus />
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
          {editCustomer && (
            <div className="p-3 rounded-xl bg-surface-100 border border-slate-700">
              <p className="text-xs text-slate-500 mb-2">Balances — managed by mobile app</p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-xs text-slate-500">Total Purchase</p>
                  <p className="text-sm font-semibold text-slate-200">{fmt.currency(editCustomer.totalPurchase)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Paid</p>
                  <p className="text-sm font-semibold text-green-400">{fmt.currency(editCustomer.totalPaid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Balance Due</p>
                  <p className={`text-sm font-semibold ${editCustomer.balance > 0 ? 'text-red-400' : 'text-green-400'}`}>
                    {fmt.currency(editCustomer.balance)}
                  </p>
                </div>
              </div>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button onClick={handleSave} disabled={loading} className="btn-primary flex-1 justify-center">
              {loading ? 'Saving...' : editCustomer ? 'Update' : 'Add Customer'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} title="Record Payment" size="sm">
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
                onChange={e => setPayAmount(e.target.value)} placeholder="Amount received" autoFocus />
            </div>
            <div>
              <label className="label">Note (optional)</label>
              <input className="input" value={payNote}
                onChange={e => setPayNote(e.target.value)} placeholder="e.g. Cash received" />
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
                Updates Firestore balance and writes a ledger entry.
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

      {/* History Modal */}
      <Modal open={!!historyModal} onClose={() => setHistoryModal(null)}
        title={`Bills — ${historyModal?.name}`} size="lg">
        {historyModal && (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {getCustomerBills(historyModal.id).length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-10">No bills found</p>
            ) : getCustomerBills(historyModal.id).map(b => (
              <div key={b.id}
                className="flex items-center justify-between p-3 rounded-xl bg-surface-100 border border-slate-700">
                <div>
                  <p className="text-sm font-medium text-slate-200">{b.id.slice(0, 8).toUpperCase()}</p>
                  <p className="text-xs text-slate-500">{fmt.dateTime(b.timestamp)}</p>
                  <p className="text-xs text-slate-600">{(b.items || []).length} items</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-display font-bold text-slate-100">{fmt.currency(b.grandTotal)}</p>
                  {b.gstTotal > 0 && <p className="text-xs text-slate-500">GST: {fmt.currency(b.gstTotal)}</p>}
                  {b.balance > 0
                    ? <p className="text-xs text-red-400">Due: {fmt.currency(b.balance)}</p>
                    : <p className="text-xs text-green-400">Paid</p>}
                  {b.isRefunded && <p className="text-xs text-orange-400">Refunded</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete} loading={deleting}
        title="Delete Customer"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`} />
    </div>
  );
}
