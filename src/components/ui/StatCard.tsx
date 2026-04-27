import { ElementType } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

type ColorKey = 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'cyan';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: ElementType;
  color?: ColorKey;
  trend?: number;
  trendLabel?: string;
  delay?: number;
}

const colors: Record<ColorKey, string> = {
  blue:   'from-brand-500/20 to-brand-600/5 border-brand-500/20 text-brand-400',
  green:  'from-green-500/20 to-green-600/5 border-green-500/20 text-green-400',
  amber:  'from-amber-500/20 to-amber-600/5 border-amber-500/20 text-amber-400',
  red:    'from-red-500/20 to-red-600/5 border-red-500/20 text-red-400',
  purple: 'from-purple-500/20 to-purple-600/5 border-purple-500/20 text-purple-400',
  cyan:   'from-cyan-500/20 to-cyan-600/5 border-cyan-500/20 text-cyan-400',
};

export default function StatCard({ title, value, icon: Icon, color = 'blue', trend, trendLabel, delay = 0 }: StatCardProps) {
  return (
    <div className="stat-card" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start justify-between">
        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br border flex items-center justify-center ${colors[color]}`}>
          <Icon size={18} />
        </div>
        {trend !== undefined && (
          <div className={`flex items-center gap-1 text-xs font-medium ${trend >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <div>
        <p className="text-2xl font-display font-bold text-slate-50">{value}</p>
        <p className="text-xs text-slate-500 mt-0.5">{title}</p>
        {trendLabel && <p className="text-xs text-slate-600 mt-0.5">{trendLabel}</p>}
      </div>
    </div>
  );
}
