import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { Zap, Eye, EyeOff, Mail, Lock, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const { login, user, resetPassword } = useAuth();
  const navigate = useNavigate();

  const [email,      setEmail]      = useState('');
  const [password,   setPassword]   = useState('');
  const [showPwd,    setShowPwd]    = useState(false);
  const [loading,    setLoading]    = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return toast.error('Fill all fields');
    setLoading(true);
    try {
      await login(email, password);
      toast.success('Welcome back!');
      navigate('/');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      toast.error(code === 'auth/invalid-credential' ? 'Invalid email or password' : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return toast.error('Enter your email');
    setLoading(true);
    try {
      await resetPassword(email);
      toast.success('Reset email sent!');
      setForgotMode(false);
    } catch (err: unknown) {
      toast.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-500/5 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-brand-600/8 rounded-full blur-3xl" />
        <div className="absolute inset-0" style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.05) 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }} />
      </div>

      <div className="w-full max-w-sm animate-slide-up relative z-10">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-brand-400 to-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-2xl shadow-brand-500/40">
            <Zap size={28} className="text-white" />
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-50">WholesalePro</h1>
          <p className="text-slate-500 text-sm mt-1">
            {forgotMode ? 'Reset your password' : 'Sign in to your dashboard'}
          </p>
        </div>

        <div className="card p-6 shadow-2xl shadow-black/40">
          <form onSubmit={forgotMode ? handleForgot : handleLogin} className="space-y-4">
            <div>
              <label className="label">Email Address</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="owner@store.com" className="input pl-9" autoFocus />
              </div>
            </div>

            {!forgotMode && (
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                  <input type={showPwd ? 'text' : 'password'} value={password}
                    onChange={e => setPassword(e.target.value)} placeholder="••••••••" className="input pl-9 pr-10" />
                  <button type="button" onClick={() => setShowPwd(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 text-base mt-2">
              {loading
                ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <>{forgotMode ? 'Send Reset Email' : 'Sign In'}<ArrowRight size={16} /></>
              }
            </button>
          </form>

          <div className="mt-4 text-center">
            <button onClick={() => setForgotMode(v => !v)} className="text-sm text-brand-400 hover:text-brand-300 transition-colors">
              {forgotMode ? '← Back to login' : 'Forgot password?'}
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">Secure login • Synced with mobile app</p>
      </div>
    </div>
  );
}
