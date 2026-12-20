import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateName,
  validateEmail,
  validatePhone
} from '../../utils/formValidation';
import {
  Truck,
  ArrowRight,
  Lock,
  Mail,
  Sparkles,
  Phone,
  Briefcase,
  Percent,
  CheckCircle,
  ArrowLeft,
  Clock,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';

export const DropshipperLogin = () => {
  const { dropshipperLogin, dropshipperRegister } = useStore();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'register'
  const [registeredData, setRegisteredData] = useState(null);
  const [loginAlert, setLoginAlert] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form state
  const [regName, setRegName] = useState('');
  const [regStoreName, setRegStoreName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regBankName, setRegBankName] = useState('Sampath Bank');
  const [regAccountNo, setRegAccountNo] = useState('');
  const [regAccountHolder, setRegAccountHolder] = useState('');

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginAlert(null);
    const emailErr = validateEmail(loginEmail, { required: true });
    if (emailErr) {
      setLoginAlert({ type: 'error', message: emailErr });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await dropshipperLogin(loginEmail.trim(), loginPassword);
      if (res.success) {
        navigate('/dropshipper');
      } else {
        setLoginAlert({
          type: res.pending ? 'pending' : 'error',
          message: res.error || 'Invalid dropshipper email or password'
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setLoginAlert(null);
    const nameErr = validateName(regName, 'Full Name');
    const emailErr = validateEmail(regEmail, { required: true });
    const phoneErr = validatePhone(regPhone, { required: true, label: 'WhatsApp Contact Phone' });
    if (nameErr || emailErr || phoneErr) {
      setLoginAlert({
        type: 'error',
        message: nameErr || emailErr || phoneErr
      });
      return;
    }
    if (String(regPassword).length < 6) {
      setLoginAlert({
        type: 'error',
        message: 'Password must be at least 6 characters long.'
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await dropshipperRegister({
        name: regName.trim(),
        storeName: regStoreName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        phone: regPhone.trim(),
        bankName: regBankName,
        accountNumber: regAccountNo,
        accountHolder: regAccountHolder
      });
      if (res.success) {
        setRegisteredData({
          name: regName,
          storeName: regStoreName || `${regName}'s Store`,
          email: regEmail
        });
        setLoginEmail(regEmail);
        setLoginPassword('');
      } else {
        setLoginAlert({
          type: 'error',
          message: res.error || 'Unable to submit dropshipper application. Please check your details and try again.'
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 text-white flex flex-col justify-center items-center p-4 py-12">
      {/* Top Bar Switcher */}
      <div className="w-full max-w-md flex items-center justify-between mb-4 text-xs text-slate-400">
        <Link to="/" className="inline-flex items-center gap-1.5 hover:text-cyan-400 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Storefront</span>
        </Link>
        <Link to="/vendor/login" className="inline-flex items-center gap-1 hover:text-indigo-400 transition-colors">
          <span>Are you a vendor / manufacturer?</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-100 p-8 sm:p-10 w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 p-2 flex items-center justify-center mx-auto shadow-md">
            <img src="/haveitall-logo.webp" alt="HAVEITALL" className="w-full h-full object-contain" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="font-heading text-2xl font-bold text-slate-900">
              Dropshipper Portal
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
              HAVEITALL
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Resell premium fashion products with wholesale discount & automated Fardar Express fulfillment.
          </p>
        </div>

        {registeredData ? (
          <div className="text-center py-2 space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
              <Clock className="w-8 h-8 animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Pending Admin Approval
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                Application Received!
              </h2>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Thank you for applying to become a dropship partner on <strong>HAVEITALL</strong>. Your reseller application for <strong>"{registeredData.storeName}"</strong> is under review.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5 text-slate-700">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Admin Approval Required:</strong> To maintain authorized reseller pricing and courier fulfillment integrity, a store administrator must activate your reseller account before first login.
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-600 pt-1 border-t border-slate-200/60">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Registered Email: <span className="font-mono font-medium text-slate-800">{registeredData.email}</span></span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>Once approved by the admin, you will gain instant access to wholesale pricing (15–20% off) and automated Fardar Express order booking.</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRegisteredData(null);
                  setActiveTab('login');
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Proceed to Dropshipper Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/"
                className="block text-center text-xs text-slate-500 hover:text-slate-800 py-1 transition-colors"
              >
                Back to Storefront
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Tab Switcher */}
            <div className="flex p-1 bg-slate-100 rounded-2xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setLoginAlert(null);
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  activeTab === 'login'
                    ? 'bg-white text-emerald-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Dropshipper Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('register');
                  setLoginAlert(null);
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  activeTab === 'register'
                    ? 'bg-white text-emerald-950 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Apply as Dropshipper
              </button>
            </div>

            {activeTab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {loginAlert && (
                  <div className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
                    loginAlert.type === 'pending'
                      ? 'bg-amber-50 border border-amber-200 text-amber-900'
                      : 'bg-rose-50 border border-rose-200 text-rose-900'
                  }`}>
                    {loginAlert.type === 'pending' ? (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold">
                        {loginAlert.type === 'pending' ? 'Application Awaiting Approval' : 'Unable to Sign In'}
                      </p>
                      <p className="text-[11px] mt-0.5 leading-relaxed text-slate-600">
                        {loginAlert.message}
                      </p>
                    </div>
                  </div>
                )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dropshipper Account Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={e => setLoginEmail(e.target.value)}
                  placeholder="dropshipper@haveitall.lk"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Access Dropshipper Dashboard'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            {loginAlert && (
              <div className="p-3.5 rounded-xl text-xs flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-900">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Registration Failed</p>
                  <p className="text-[11px] mt-0.5 leading-relaxed text-slate-600">
                    {loginAlert.message}
                  </p>
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Your Full Name *
              </label>
              <input
                type="text"
                required
                value={regName}
                onChange={e => setRegName(sanitizeNameInput(e.target.value))}
                placeholder="Kasun Senanayake"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Your Online Store / Brand Name (Printed on parcel waybill) *
              </label>
              <input
                type="text"
                required
                value={regStoreName}
                onChange={e => setRegStoreName(e.target.value)}
                placeholder="e.g. Trendy Fashion LK"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  placeholder="kasun@dropship.lk"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={regPassword}
                  onChange={e => setRegPassword(e.target.value)}
                  placeholder="Create password"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp Contact Phone *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  required
                  value={regPhone}
                  onChange={e => setRegPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="0770001234"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank for Profit Payouts
                </label>
                <input
                  type="text"
                  value={regBankName}
                  onChange={e => setRegBankName(e.target.value)}
                  placeholder="Sampath Bank"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  value={regAccountNo}
                  onChange={e => setRegAccountNo(e.target.value)}
                  placeholder="100456789"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  value={regAccountHolder}
                  onChange={e => setRegAccountHolder(e.target.value)}
                  placeholder="K. D. Senanayake"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-500 bg-slate-50/50"
                />
              </div>
            </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 mt-2"
              >
                <span>{isSubmitting ? 'Submitting Application...' : 'Submit Dropshipper Application'}</span>
                <CheckCircle className="w-4 h-4" />
              </button>
            </form>
          )}
        </>
      )}
      </div>
    </div>
  );
};

