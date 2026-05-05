import { useState, useEffect } from 'react';
import { Save, Building2, Palette, Shield } from 'lucide-react';
import Header from '../../components/layout/Header';
import { useAuth } from '../../store/AuthContext';
import { settingsService } from '../../firebase/services';
import type { BusinessSettings } from '../../types';
import toast from 'react-hot-toast';

type TabType = 'Business' | 'App' | 'Account';

const DEFAULT_SETTINGS: BusinessSettings = {
  shopName: '', address: '', mobile: '',
  gstNumber: '', invoiceFooter: '',
  currency: '₹', decimalPrecision: '2', language: 'en',
};

export default function SettingsPage() {
  const { user } = useAuth();
  const uid      = user!.uid;

  const [tab,      setTab]      = useState<TabType>('Business');
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);
  const [loading,  setLoading]  = useState(false);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    settingsService.get(uid).then(s => {
      if (s && Object.keys(s).length) {
        setSettings(prev => ({ ...prev, ...s }));
      }
      setFetching(false);
    });
  }, [uid]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await settingsService.save(uid, settings);
      toast.success('Settings saved');
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const set = (key: keyof BusinessSettings) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setSettings(s => ({ ...s, [key]: e.target.value }));

  if (fetching) {
    return (
      <div className="flex flex-col min-h-screen">
        <Header title="Settings" />
        <div className="flex-1 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-brand-500/30 border-t-brand-500 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Settings" subtitle="Configure your store" />

      <div className="p-6 animate-fade-in">
        <div className="max-w-2xl">
          {/* Tab Nav */}
          <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1 w-fit mb-6">
            {(['Business','App','Account'] as TabType[]).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  tab === t
                    ? 'bg-brand-500/20 text-brand-400 border border-brand-500/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}>
                {t}
              </button>
            ))}
          </div>

          {/* Business Tab */}
          {tab === 'Business' && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Building2 size={16} className="text-brand-400" />
                <h3 className="font-display font-semibold text-slate-100">Business Details</h3>
              </div>
              <div>
                <label className="label">Shop Name</label>
                <input className="input" value={settings.shopName || ''}
                  onChange={set('shopName')} placeholder="Your wholesale store name" />
              </div>
              <div>
                <label className="label">Address</label>
                <textarea className="input resize-none" rows={3}
                  value={settings.address || ''} onChange={set('address')}
                  placeholder="Full shop address" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Mobile Number</label>
                  <input className="input" value={settings.mobile || ''}
                    onChange={set('mobile')} placeholder="Contact number" />
                </div>
                <div>
                  <label className="label">GST Number</label>
                  <input className="input" value={settings.gstNumber || ''}
                    onChange={set('gstNumber')} placeholder="Optional" />
                </div>
              </div>
              <div>
                <label className="label">Invoice Footer Message</label>
                <input className="input" value={settings.invoiceFooter || ''}
                  onChange={set('invoiceFooter')}
                  placeholder="e.g. Thank you for your business!" />
              </div>
            </div>
          )}

          {/* App Tab */}
          {tab === 'App' && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Palette size={16} className="text-brand-400" />
                <h3 className="font-display font-semibold text-slate-100">App Preferences</h3>
              </div>
              <div>
                <label className="label">Currency Symbol</label>
                <select className="input" value={settings.currency || '₹'} onChange={set('currency')}>
                  <option value="₹">₹  Indian Rupee</option>
                  <option value="$">$  US Dollar</option>
                  <option value="€">€  Euro</option>
                  <option value="£">£  British Pound</option>
                </select>
              </div>
              <div>
                <label className="label">Decimal Precision</label>
                <select className="input" value={settings.decimalPrecision || '2'}
                  onChange={set('decimalPrecision')}>
                  <option value="0">0 — Whole numbers only</option>
                  <option value="2">2 — Two decimal places</option>
                </select>
              </div>
              <div>
                <label className="label">Language</label>
                <select className="input" value={settings.language || 'en'} onChange={set('language')}>
                  <option value="en">English</option>
                  <option value="ta">Tamil</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
            </div>
          )}

          {/* Account Tab */}
          {tab === 'Account' && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Shield size={16} className="text-brand-400" />
                <h3 className="font-display font-semibold text-slate-100">Account Info</h3>
              </div>
              <div className="p-4 rounded-xl bg-surface-100 border border-slate-700 space-y-3">
                <div>
                  <p className="text-xs text-slate-500">Signed in as</p>
                  <p className="text-sm font-medium text-slate-200">{user?.email}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Firebase User ID</p>
                  <p className="text-xs font-mono text-slate-400 break-all">{uid}</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-brand-500/5 border border-brand-500/20">
                <p className="text-xs font-semibold text-brand-400 mb-2">Firestore Data Path</p>
                <p className="text-xs font-mono text-slate-400">
                  backups / {uid.slice(0, 12)}… / {'{'} products, customers, bills, expenses {'}'}
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  This matches your Android app's backup path exactly.
                  Data syncs automatically whenever your mobile app performs a backup.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <p className="text-xs font-semibold text-amber-400 mb-1">Sync Note</p>
                <p className="text-xs text-slate-400">
                  The mobile app is the source of truth for billing.
                  Payments recorded here update customer balance in Firestore directly.
                  The mobile app will reflect these changes on next restore/sync.
                </p>
              </div>
            </div>
          )}

          {/* Save button — only show for Business and App tabs */}
          {tab !== 'Account' && (
            <div className="mt-4">
              <button onClick={handleSave} disabled={loading} className="btn-primary">
                <Save size={15} />
                {loading ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
