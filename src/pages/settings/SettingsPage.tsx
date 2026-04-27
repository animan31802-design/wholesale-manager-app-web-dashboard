// src/pages/settings/SettingsPage.jsx
import { useState, useEffect } from 'react';
import { Settings, Save, Building2, Palette, Globe } from 'lucide-react';
import Header from '../../components/layout/Header';
import { useAuth } from '../../store/AuthContext';
import { settingsService } from '../../firebase/services';
import toast from 'react-hot-toast';

const TABS = ['Business', 'App', 'Account'];

export default function SettingsPage() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [tab, setTab] = useState('Business');
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState({
    shopName: '', address: '', mobile: '', gstNumber: '',
    invoiceFooter: '', currency: '₹', decimalPrecision: '2',
    language: 'en',
  });

  useEffect(() => {
    if (!uid) return;
    settingsService.get(uid).then(s => {
      if (s && Object.keys(s).length) setSettings(prev => ({ ...prev, ...s }));
    });
  }, [uid]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await settingsService.save(uid, settings);
      toast.success('Settings saved');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  const set = (key) => (e) => setSettings(s => ({ ...s, [key]: e.target.value }));

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Settings" subtitle="Business configuration" />

      <div className="p-6 animate-fade-in">
        <div className="max-w-2xl">
          {/* Tab Nav */}
          <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1 w-fit mb-6">
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t ? 'bg-brand-500/20 text-brand-400 border border-brand-500/20' : 'text-slate-400 hover:text-slate-200'}`}>
                {t}
              </button>
            ))}
          </div>

          {tab === 'Business' && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Building2 size={16} className="text-brand-400" />
                <h3 className="font-display font-semibold text-slate-100">Business Details</h3>
              </div>
              <div>
                <label className="label">Shop Name</label>
                <input className="input" value={settings.shopName} onChange={set('shopName')} placeholder="Your wholesale store name" />
              </div>
              <div>
                <label className="label">Address</label>
                <textarea className="input resize-none" rows={3} value={settings.address} onChange={set('address')} placeholder="Full shop address" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Mobile Number</label>
                  <input className="input" value={settings.mobile} onChange={set('mobile')} placeholder="Contact number" />
                </div>
                <div>
                  <label className="label">GST Number</label>
                  <input className="input" value={settings.gstNumber} onChange={set('gstNumber')} placeholder="Optional" />
                </div>
              </div>
              <div>
                <label className="label">Invoice Footer Message</label>
                <input className="input" value={settings.invoiceFooter} onChange={set('invoiceFooter')} placeholder="e.g. Thank you for your business!" />
              </div>
            </div>
          )}

          {tab === 'App' && (
            <div className="card p-6 space-y-4">
              <div className="flex items-center gap-2 mb-2">
                <Palette size={16} className="text-brand-400" />
                <h3 className="font-display font-semibold text-slate-100">App Preferences</h3>
              </div>
              <div>
                <label className="label">Currency Symbol</label>
                <select className="input" value={settings.currency} onChange={set('currency')}>
                  <option value="₹">₹ Indian Rupee</option>
                  <option value="$">$ US Dollar</option>
                  <option value="€">€ Euro</option>
                  <option value="£">£ British Pound</option>
                </select>
              </div>
              <div>
                <label className="label">Decimal Precision</label>
                <select className="input" value={settings.decimalPrecision} onChange={set('decimalPrecision')}>
                  <option value="0">0 — Whole numbers only</option>
                  <option value="2">2 — Two decimal places</option>
                </select>
              </div>
              <div>
                <label className="label">Language</label>
                <select className="input" value={settings.language} onChange={set('language')}>
                  <option value="en">English</option>
                  <option value="ta">Tamil</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'Account' && (
            <div className="card p-6 space-y-4">
              <h3 className="font-display font-semibold text-slate-100 mb-2">Account Info</h3>
              <div className="p-4 rounded-xl bg-surface-100 border border-slate-700">
                <p className="text-xs text-slate-500 mb-1">Signed in as</p>
                <p className="text-sm font-medium text-slate-200">{user?.email}</p>
              </div>
              <div className="p-4 rounded-xl bg-surface-100 border border-slate-700">
                <p className="text-xs text-slate-500 mb-1">Firebase User ID</p>
                <p className="text-xs font-mono text-slate-400">{user?.uid}</p>
              </div>
              <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <p className="text-xs text-amber-400 font-medium mb-1">Mobile App Sync</p>
                <p className="text-xs text-slate-400">Data from your Android app syncs automatically via Firebase. Both apps share the same userId collection.</p>
              </div>
            </div>
          )}

          <div className="mt-4">
            <button onClick={handleSave} disabled={loading} className="btn-primary">
              <Save size={15} />
              {loading ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
