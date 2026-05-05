import { useState, useMemo } from 'react';
import { Plus, Receipt, Edit2, Trash2 } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { useAuth } from '../../store/AuthContext';
import { expenseService } from '../../firebase/services';
import { fmt } from '../../utils/helpers';
import type { Expense } from '../../types';
import toast from 'react-hot-toast';

interface ExpenseForm {
  title: string;
  amount: string;
  date: string; // input[type=date] string, we convert to Unix ms on save
}

const EMPTY_FORM: ExpenseForm = {
  title: '',
  amount: '',
  date: new Date().toISOString().split('T')[0],
};

export default function ExpensesPage() {
  const { expenses } = useApp();
  const { user }     = useAuth();
  const uid          = user!.uid;

  const [search,       setSearch]       = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');
  const [modalOpen,    setModalOpen]    = useState(false);
  const [editExpense,  setEditExpense]  = useState<Expense | null>(null);
  const [form,         setForm]         = useState<ExpenseForm>(EMPTY_FORM);
  const [loading,      setLoading]      = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting,     setDeleting]     = useState(false);

  const filtered = useMemo(() => {
    let list = [...expenses];
    if (search) list = list.filter(e =>
      e.title?.toLowerCase().includes(search.toLowerCase()),
    );
    if (dateFrom) {
      const from = new Date(dateFrom).getTime();
      list = list.filter(e => e.date >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo + 'T23:59:59').getTime();
      list = list.filter(e => e.date <= to);
    }
    return list.sort((a, b) => b.date - a.date);
  }, [expenses, search, dateFrom, dateTo]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthExpenses = expenses.filter(e => e.date >= monthStart);
  const monthTotal    = monthExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const totalAll      = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const filteredTotal = filtered.reduce((s, e) => s + (e.amount || 0), 0);

  const openAdd = () => {
    setEditExpense(null);
    setForm({ ...EMPTY_FORM, date: new Date().toISOString().split('T')[0] });
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditExpense(e);
    setForm({
      title:  e.title,
      amount: String(e.amount),
      date:   new Date(e.date).toISOString().split('T')[0],
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) return toast.error('Title is required');
    if (!form.amount)       return toast.error('Amount is required');
    setLoading(true);
    try {
      const data: Omit<Expense, 'id'> = {
        title:  form.title.trim(),
        amount: parseFloat(form.amount) || 0,
        date:   form.date ? new Date(form.date).getTime() : Date.now(),
      };
      if (editExpense) {
        await expenseService.update(uid, editExpense.id, data);
        toast.success('Expense updated');
      } else {
        await expenseService.add(uid, data);
        toast.success('Expense added');
      }
      setModalOpen(false);
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await expenseService.delete(uid, deleteTarget.id);
      toast.success('Expense deleted');
      setDeleteTarget(null);
    } catch (e) { toast.error((e as Error).message); }
    finally { setDeleting(false); }
  };

  const setField = (key: keyof ExpenseForm) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value }));

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Expenses" subtitle="Track your business expenses" />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-4">
          <div className="card p-4 col-span-1">
            <p className="text-xs text-slate-500 mb-1">This Month</p>
            <p className="text-3xl font-display font-bold text-red-400">{fmt.currency(monthTotal)}</p>
            <p className="text-xs text-slate-500 mt-1">{monthExpenses.length} entries</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">All Time Total</p>
            <p className="text-2xl font-display font-bold text-slate-100">{fmt.currency(totalAll)}</p>
            <p className="text-xs text-slate-500 mt-1">{expenses.length} entries</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">Filtered Total</p>
            <p className="text-2xl font-display font-bold text-amber-400">{fmt.currency(filteredTotal)}</p>
            <p className="text-xs text-slate-500 mt-1">{filtered.length} entries</p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Search by title..." className="w-64" />
          <div className="flex items-center gap-2">
            <input type="date" className="input w-36" value={dateFrom}
              onChange={e => setDateFrom(e.target.value)} />
            <span className="text-slate-500 text-sm">to</span>
            <input type="date" className="input w-36" value={dateTo}
              onChange={e => setDateTo(e.target.value)} />
          </div>
          {(dateFrom || dateTo) && (
            <button onClick={() => { setDateFrom(''); setDateTo(''); }}
              className="text-xs text-brand-400 hover:text-brand-300">
              Clear
            </button>
          )}
          <div className="flex-1" />
          <button onClick={openAdd} className="btn-primary">
            <Plus size={16} /> Add Expense
          </button>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-surface-100">
              <tr>
                <th className="table-th">Title</th>
                <th className="table-th">Amount</th>
                <th className="table-th">Date</th>
                <th className="table-th">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={4} className="py-16">
                  <EmptyState icon={Receipt} title="No expenses found"
                    description="Track your business expenses here"
                    action={<button onClick={openAdd} className="btn-primary mx-auto">+ Add Expense</button>} />
                </td></tr>
              ) : filtered.map(e => (
                <tr key={e.id} className="hover:bg-surface-100/50 transition-colors group">
                  <td className="table-td">
                    <p className="font-medium text-slate-200">{e.title}</p>
                  </td>
                  <td className="table-td">
                    <span className="font-display font-semibold text-red-400 text-base">
                      {fmt.currency(e.amount)}
                    </span>
                  </td>
                  <td className="table-td text-slate-400 text-sm">{fmt.date(e.date)}</td>
                  <td className="table-td">
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => openEdit(e)}
                        className="p-1.5 rounded-lg hover:bg-brand-500/10 text-slate-500 hover:text-brand-400">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => setDeleteTarget(e)}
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
              {filtered.length} entries • Total: {fmt.currency(filteredTotal)}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editExpense ? 'Edit Expense' : 'Add Expense'} size="sm">
        <div className="space-y-4">
          <div>
            <label className="label">Title *</label>
            <input className="input" value={form.title} onChange={setField('title')}
              placeholder="e.g. Shop Rent, Salary, Electricity" autoFocus />
          </div>
          <div>
            <label className="label">Amount (₹) *</label>
            <input className="input" type="number" value={form.amount}
              onChange={setField('amount')} placeholder="0.00" />
          </div>
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" value={form.date} onChange={setField('date')} />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button onClick={handleSave} disabled={loading} className="btn-primary flex-1 justify-center">
              {loading ? 'Saving...' : editExpense ? 'Update' : 'Add Expense'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete} loading={deleting}
        title="Delete Expense"
        message={`Delete "${deleteTarget?.title}" (${fmt.currency(deleteTarget?.amount ?? 0)})? This cannot be undone.`} />
    </div>
  );
}
