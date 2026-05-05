import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, Users, FileText, Wallet,
  Receipt, BarChart3, Settings, LogOut, Zap, Truck, ShoppingCart,
} from 'lucide-react';
import { useAuth } from '../../store/AuthContext';
import { useApp } from '../../store/AppContext';
import toast from 'react-hot-toast';

interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: '/',           icon: LayoutDashboard, label: 'Dashboard',       end: true },
  { to: '/products',   icon: Package,         label: 'Products'                   },
  { to: '/customers',  icon: Users,           label: 'Customers'                  },
  { to: '/suppliers',  icon: Truck,           label: 'Suppliers'                  },
  { to: '/purchases',  icon: ShoppingCart,    label: 'Purchases'                  },
  { to: '/billing',    icon: FileText,        label: 'Billing History'            },
  { to: '/ledger',     icon: Wallet,          label: 'Ledger'                     },
  { to: '/expenses',   icon: Receipt,         label: 'Expenses'                   },
  { to: '/reports',    icon: BarChart3,       label: 'Reports'                    },
];

export default function Sidebar() {
  const { logout, user } = useAuth();
  const { metrics }      = useApp();
  const navigate         = useNavigate();

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out');
    navigate('/login');
  };

  return (
    <aside className="w-64 min-h-screen bg-surface-50 border-r border-slate-800 flex flex-col fixed left-0 top-0 z-40">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 bg-gradient-to-br from-brand-400 to-brand-600 rounded-xl flex items-center justify-center shadow-lg shadow-brand-500/30">
            <Zap size={18} className="text-white" />
          </div>
          <div>
            <p className="font-display font-bold text-slate-50 text-base leading-tight">WholesalePro</p>
            <p className="text-xs text-slate-500 leading-tight">Store Dashboard</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2">Main Menu</p>
        {NAV.map(({ to, icon: Icon, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `sidebar-link group ${isActive ? 'active' : ''}`}
          >
            <Icon size={17} className="shrink-0" />
            <span className="flex-1">{label}</span>
            {label === 'Products' && metrics.lowStockCount > 0 && (
              <span className="badge bg-amber-500/20 text-amber-400 text-[10px]">
                {metrics.lowStockCount}
              </span>
            )}
          </NavLink>
        ))}

        <div className="pt-3">
          <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2">System</p>
          <NavLink
            to="/settings"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <Settings size={17} />
            <span>Settings</span>
          </NavLink>
        </div>
      </nav>

      {/* User Footer */}
      <div className="px-3 py-4 border-t border-slate-800">
        <div className="card-hover p-3 rounded-xl flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {user?.email?.[0]?.toUpperCase() ?? 'A'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-slate-200 truncate">{user?.email}</p>
            <p className="text-[10px] text-slate-500">Owner</p>
          </div>
          <button onClick={handleLogout} className="text-slate-500 hover:text-red-400 transition-colors">
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}