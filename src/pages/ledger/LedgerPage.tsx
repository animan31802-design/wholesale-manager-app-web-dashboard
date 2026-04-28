import { useState, useMemo } from 'react';
import { Wallet, CreditCard, TrendingDown } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import { useApp } from '../../store/AppContext';
import { useAuth } from '../../store/AuthContext';
import { customerService, ledgerService } from '../../firebase/services';
import { fmt } from '../../utils/helpers';
import type { Customer } from '../../types';
import toast from 'react-hot-toast';

export default function LedgerPage() {
  const { customers, bills } = useApp();
  const { user }             = useAuth();
  const uid                  = user!.uid;

  const [search,    setSearch]    = useState('');
  const [payModal,  setPayModal]  = useState<Customer | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payNote,   setPayNote]   = useState('');
  const [loading,   setLoading]   = useState(false);

  const dueCustomers = useMemo(() => {
    let list = customers.filter(c => c.balance > 0);
    if (search) list = list.filter(c =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search),
    );
    return list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  }, [customers, search]);

  const totalDue = dueCustomers.reduce((s, c) => s + (c.balance || 0), 0);
  const maxDue   = dueCustomers[0]?.balance || 1;

  const getBillCount = (cid: string) =>
    bills.filter(b => b.customerId === cid).length;

  // ─── Payment: update customer + write ledger entry ────────────────────────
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

      // Step 1: Update customer Firestore document
      await customerService.update(uid, payModal.id, {
        balance: newBalance, totalPaid: newTotalPaid,
      });

      // Step 2: Write ledger entry — mobile reads this on restore
      await ledgerService.addPayment(uid, payModal.id, amount, payNote);

      toast.success(`${fmt.currency(amount)} payment recorded for ${payModal.name}`);
      setPayModal(null); setPayAmount(''); setPayNote('');
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Ledger" subtitle="Customer dues & payments" />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <CreditCard size={18} className="text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-red-400">{fmt.currency(totalDue)}</p>
              <p className="text-xs text-slate-500">Total Outstanding</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <Wallet size={18} className="text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-amber-400">{dueCustomers.length}</p>
              <p className="text-xs text-slate-500">Customers with Due</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
              <TrendingDown size={18} className="text-brand-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-brand-400">
                {dueCustomers.length > 0 ? fmt.currency(totalDue / dueCustomers.length) : '₹0'}
              </p>
              <p className="text-xs text-slate-500">Avg Due Per Customer</p>
            </div>
          </div>
        </div>

        <SearchBar value={search} onChange={setSearch}
          placeholder="Search due customers..." className="w-72" />

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-surface-100">
              <tr>
                <th className="table-th">Customer</th>
                <th className="table-th">Phone</th>
                <th className="table-th">Bills</th>
                <th className="table-th">Total Purchased</th>
                <th className="table-th">Total Paid</th>
                <th className="table-th">Balance Due</th>
                <th className="table-th">Action</th>
              </tr>
            </thead>
            <tbody>
              {dueCustomers.length === 0 ? (
                <tr><td colSpan={7} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-3xl">🎉</p>
                    <p className="text-slate-300 font-semibold">
                      {search ? 'No matching customers' : 'All customers are cleared!'}
                    </p>
                    <p className="text-slate-500 text-sm">No pending dues</p>
                  </div>
                </td></tr>
              ) : dueCustomers.map(c => (
                <tr key={c.id} className="hover:bg-surface-100/50 transition-colors group">
                  <td className="table-td">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-red-500/20 border border-red-500/20 flex items-center justify-center text-red-400 text-xs font-bold">
                        {c.name?.[0]?.toUpperCase()}
                      </div>
                      <span className="font-medium text-slate-200">{c.name}</span>
                    </div>
                  </td>
                  <td className="table-td text-slate-400">{c.phone || '—'}</td>
                  <td className="table-td text-slate-400">{getBillCount(c.id)}</td>
                  <td className="table-td text-slate-300">{fmt.currency(c.totalPurchase)}</td>
                  <td className="table-td text-green-400">{fmt.currency(c.totalPaid)}</td>
                  <td className="table-td">
                    <div className="flex items-center gap-3">
                      <span className="text-red-400 font-display font-bold text-lg">
                        {fmt.currency(c.balance)}
                      </span>
                      <div className="w-16 h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full bg-red-500 rounded-full"
                          style={{ width: `${Math.min(100, (c.balance / maxDue) * 100)}%` }} />
                      </div>
                    </div>
                  </td>
                  <td className="table-td">
                    <button
                      onClick={() => { setPayModal(c); setPayAmount(''); setPayNote(''); }}
                      className="btn-primary py-1.5 text-xs opacity-0 group-hover:opacity-100 transition-opacity">
                      Record Payment
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Modal */}
      <Modal open={!!payModal} onClose={() => setPayModal(null)} title="Record Payment" size="sm">
        {payModal && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20">
              <p className="text-sm font-medium text-slate-200">{payModal.name}</p>
              <div className="grid grid-cols-3 gap-2 mt-2 text-center">
                <div>
                  <p className="text-xs text-slate-500">Purchased</p>
                  <p className="text-xs font-semibold text-slate-300">{fmt.currency(payModal.totalPurchase)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Paid</p>
                  <p className="text-xs font-semibold text-green-400">{fmt.currency(payModal.totalPaid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Balance</p>
                  <p className="text-sm font-display font-bold text-red-400">{fmt.currency(payModal.balance)}</p>
                </div>
              </div>
            </div>

            <div>
              <label className="label">Payment Amount (₹)</label>
              <input className="input" type="number" value={payAmount}
                onChange={e => setPayAmount(e.target.value)}
                placeholder="Amount received" autoFocus />
            </div>
            <div>
              <label className="label">Note (optional)</label>
              <input className="input" value={payNote}
                onChange={e => setPayNote(e.target.value)}
                placeholder="e.g. Cash payment" />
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
    </div>
  );
}
