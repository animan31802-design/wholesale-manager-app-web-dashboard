import { Bell, Wifi } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { fmt } from '../../utils/helpers';

interface HeaderProps {
  title: string;
  subtitle?: string;
}

export default function Header({ title, subtitle }: HeaderProps) {
  const { metrics } = useApp();

  return (
    <header className="h-16 border-b border-slate-800 bg-surface-50/50 backdrop-blur-sm flex items-center justify-between px-6 sticky top-0 z-30">
      <div>
        <h1 className="font-display font-bold text-slate-50 text-xl leading-tight">{title}</h1>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500/10 border border-green-500/20">
          <Wifi size={12} className="text-green-400" />
          <span className="text-xs text-green-400 font-medium">Live Sync</span>
        </div>

        {metrics.lowStockCount > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <Bell size={12} className="text-amber-400" />
            <span className="text-xs text-amber-400 font-medium">{metrics.lowStockCount} Low Stock</span>
          </div>
        )}

        {metrics.totalDue > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20">
            <span className="text-xs text-red-400 font-medium">Due: {fmt.currency(metrics.totalDue)}</span>
          </div>
        )}
      </div>
    </header>
  );
}
