import { useState, useMemo } from 'react';
import { FileText, Eye, Calendar } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { fmt } from '../../utils/helpers';
import type { Bill } from '../../types';

export default function BillingPage() {
  const { bills } = useApp();

  const [search,     setSearch]     = useState('');
  const [dateFrom,   setDateFrom]   = useState('');
  const [dateTo,     setDateTo]     = useState('');
  const [payFilter,  setPayFilter]  = useState<'all'|'paid'|'due'|'refunded'>('all');
  const [viewBill,   setViewBill]   = useState<Bill | null>(null);

  const filtered = useMemo(() => {
    let list = [...bills];

    if (search) list = list.filter(b =>
      b.customerName?.toLowerCase().includes(search.toLowerCase()) ||
      b.id?.toLowerCase().includes(search.toLowerCase()),
    );

    if (dateFrom) {
      const from = new Date(dateFrom).getTime();
      list = list.filter(b => b.timestamp >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo + 'T23:59:59').getTime();
      list = list.filter(b => b.timestamp <= to);
    }

    if (payFilter === 'paid')     list = list.filter(b => b.balance <= 0 && !b.isRefunded);
    if (payFilter === 'due')      list = list.filter(b => b.balance > 0);
    if (payFilter === 'refunded') list = list.filter(b => b.isRefunded);

    return list;
  }, [bills, search, dateFrom, dateTo, payFilter]);

  const totalRevenue = filtered.reduce((s, b) => s + (b.grandTotal  || 0), 0);
  const totalPaid    = filtered.reduce((s, b) => s + (b.paidAmount  || 0), 0);
  const totalDue     = filtered.reduce((s, b) => s + (b.balance     || 0), 0);
  const totalGst     = filtered.reduce((s, b) => s + (b.gstTotal    || 0), 0);

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Billing History" subtitle={`${bills.length} total bills`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary */}
        <div className="grid grid-cols-4 gap-4">
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">Grand Total</p>
            <p className="text-2xl font-display font-bold text-slate-50">{fmt.currency(totalRevenue)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">Collected</p>
            <p className="text-2xl font-display font-bold text-green-400">{fmt.currency(totalPaid)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">Pending Due</p>
            <p className="text-2xl font-display font-bold text-red-400">{fmt.currency(totalDue)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 mb-1">Total GST</p>
            <p className="text-2xl font-display font-bold text-purple-400">{fmt.currency(totalGst)}</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Customer name or Bill ID..." className="w-64" />

          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-slate-500" />
            <input type="date" className="input w-36" value={dateFrom}
              onChange={e => setDateFrom(e.target.value)} />
            <span className="text-slate-500 text-sm">to</span>
            <input type="date" className="input w-36" value={dateTo}
              onChange={e => setDateTo(e.target.value)} />
          </div>

          <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1">
            {(['all','paid','due','refunded'] as const).map(f => (
              <button key={f} onClick={() => setPayFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                  payFilter === f ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'
                }`}>
                {f === 'due' ? 'With Due' : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {(dateFrom || dateTo) && (
            <button onClick={() => { setDateFrom(''); setDateTo(''); }}
              className="text-xs text-brand-400 hover:text-brand-300">
              Clear dates
            </button>
          )}
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <table className="w-full">
            <thead className="bg-surface-100">
              <tr>
                <th className="table-th">Bill ID</th>
                <th className="table-th">Customer</th>
                <th className="table-th">Date & Time</th>
                <th className="table-th">Items</th>
                <th className="table-th">Items Total</th>
                <th className="table-th">GST</th>
                <th className="table-th">Grand Total</th>
                <th className="table-th">Paid</th>
                <th className="table-th">Balance</th>
                <th className="table-th">View</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={10} className="py-16">
                  <EmptyState icon={FileText} title="No bills found"
                    description="Bills created on the mobile app appear here automatically" />
                </td></tr>
              ) : filtered.map(b => (
                <tr key={b.id} className="hover:bg-surface-100/50 transition-colors group">
                  <td className="table-td font-mono text-xs text-brand-400">
                    {b.id.slice(0, 8).toUpperCase()}
                    {b.isRefunded && (
                      <span className="ml-1.5 badge bg-orange-500/10 text-orange-400 text-[10px]">Refunded</span>
                    )}
                  </td>
                  <td className="table-td font-medium text-slate-200">{b.customerName}</td>
                  <td className="table-td text-slate-400 text-xs">{fmt.dateTime(b.timestamp)}</td>
                  <td className="table-td text-slate-500">{(b.items || []).length}</td>
                  <td className="table-td text-slate-300">{fmt.currency(b.itemsTotal)}</td>
                  <td className="table-td">
                    {b.gstTotal > 0
                      ? <span className="text-purple-400">{fmt.currency(b.gstTotal)}</span>
                      : <span className="text-slate-600 text-xs">—</span>
                    }
                  </td>
                  <td className="table-td font-display font-semibold text-slate-100">
                    {fmt.currency(b.grandTotal)}
                  </td>
                  <td className="table-td text-green-400">{fmt.currency(b.paidAmount)}</td>
                  <td className="table-td">
                    {b.balance > 0
                      ? <span className="text-red-400 font-medium">{fmt.currency(b.balance)}</span>
                      : <span className="badge bg-green-500/10 text-green-400 text-[10px]">Paid</span>
                    }
                  </td>
                  <td className="table-td">
                    <button onClick={() => setViewBill(b)}
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-brand-500/10 text-slate-500 hover:text-brand-400 transition-all">
                      <Eye size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-800 text-xs text-slate-500">
              {filtered.length} bills shown
            </div>
          )}
        </div>
      </div>

      {/* Bill Detail Modal */}
      <Modal open={!!viewBill} onClose={() => setViewBill(null)}
        title={`Bill — ${viewBill?.id.slice(0, 8).toUpperCase()}`} size="lg">
        {viewBill && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-surface-100">
                <p className="text-xs text-slate-500">Customer</p>
                <p className="text-sm font-medium text-slate-200">{viewBill.customerName}</p>
              </div>
              <div className="p-3 rounded-xl bg-surface-100">
                <p className="text-xs text-slate-500">Date & Time</p>
                <p className="text-sm font-medium text-slate-200">{fmt.dateTime(viewBill.timestamp)}</p>
              </div>
              <div className="p-3 rounded-xl bg-surface-100">
                <p className="text-xs text-slate-500">Status</p>
                <p className={`text-sm font-medium ${viewBill.isRefunded ? 'text-orange-400' : viewBill.balance > 0 ? 'text-red-400' : 'text-green-400'}`}>
                  {viewBill.isRefunded ? 'Refunded' : viewBill.balance > 0 ? 'Partially Paid' : 'Fully Paid'}
                </p>
              </div>
            </div>

            {/* Items */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Items</p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {(viewBill.items || []).map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-surface-100">
                    <div>
                      <p className="text-sm text-slate-200">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.quantity} {item.unit} × {fmt.currency(item.price)}
                        {item.gstPercent > 0 && ` + GST ${item.gstPercent}%`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-slate-100">
                        {fmt.currency(item.quantity * item.price)}
                      </p>
                      {item.gstPercent > 0 && (
                        <p className="text-xs text-purple-400">
                          +{fmt.currency((item.quantity * item.price) * item.gstPercent / 100)} GST
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="border-t border-slate-800 pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Items Total</span>
                <span className="text-slate-200">{fmt.currency(viewBill.itemsTotal)}</span>
              </div>
              {viewBill.gstTotal > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">GST Total</span>
                  <span className="text-purple-400">{fmt.currency(viewBill.gstTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold">
                <span className="text-slate-300">Grand Total</span>
                <span className="text-slate-100">{fmt.currency(viewBill.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-400">Paid</span>
                <span className="text-green-400">{fmt.currency(viewBill.paidAmount)}</span>
              </div>
              {viewBill.balance > 0 && (
                <div className="flex justify-between text-sm font-semibold border-t border-slate-800 pt-2">
                  <span className="text-red-400">Balance Due</span>
                  <span className="text-red-400">{fmt.currency(viewBill.balance)}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
