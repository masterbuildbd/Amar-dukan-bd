import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Eye,
  EyeOff,
  FlaskConical,
  Headphones,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  ShoppingCart,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../lib/i18n';

const SpeedingCartMark: React.FC = () => (
  <svg
    viewBox="0 0 96 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-20 h-14 mx-auto text-[#155bf4]"
    aria-hidden="true"
  >
    {/* Speed lines */}
    <path d="M6 18H26" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M12 27H29" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M4 36H25" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    {/* Cart handle & basket */}
    <path
      d="M27 11H35.5L43 41H75.5L83 18H38"
      stroke="currentColor"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Grid lines inside basket */}
    <path d="M46 25H80" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M49 33H77" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M51 18L53 41" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M63 18V41" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M74 18L71 41" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    {/* Wheels */}
    <circle cx="48" cy="51" r="4.5" fill="currentColor" />
    <circle cx="71" cy="51" r="4.5" fill="currentColor" />
  </svg>
);

const HeroShoppingCartIllustration: React.FC = () => (
  <svg
    viewBox="0 0 340 280"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-56 sm:w-64 lg:w-[270px] h-auto drop-shadow-[0_22px_28px_rgba(3,18,68,0.45)] select-none shrink-0"
    aria-hidden="true"
  >
    {/* Ground shadow */}
    <ellipse cx="170" cy="258" rx="115" ry="12" fill="rgba(4, 21, 74, 0.45)" />

    {/* Back red bag */}
    <path d="M214 68L266 74L254 168L204 164L214 68Z" fill="#dc2626" />
    <path d="M254 168L266 74L276 80L264 168H254Z" fill="#991b1b" />
    <path d="M225 70C225 54 249 54 249 71" stroke="#fca5a5" strokeWidth="2.5" fill="none" />

    {/* Blue shopping bag */}
    <path d="M168 42L242 46L230 166L156 164L168 42Z" fill="url(#bagBlue)" />
    <path d="M230 166L242 46L255 52L242 166H230Z" fill="#1d4ed8" />
    <path d="M188 45C188 22 220 22 220 46" stroke="#93c5fd" strokeWidth="3" fill="none" />
    <path d="M194 46C194 28 216 28 216 46" stroke="#bfdbfe" strokeWidth="2" fill="none" />

    {/* Yellow shopping bag */}
    <path d="M114 38L188 40L182 168L108 166L114 38Z" fill="url(#bagYellow)" />
    <path d="M182 168L188 40L202 45L194 168H182Z" fill="#d97706" />
    <path d="M134 40C134 16 166 16 166 40" stroke="#fef08a" strokeWidth="3" fill="none" />
    <path d="M140 40C140 22 162 22 162 40" stroke="#fef9c3" strokeWidth="2" fill="none" />

    {/* Red shopping bag (front-left) */}
    <path d="M56 54L124 52L130 172L68 170L56 54Z" fill="url(#bagRed)" />
    <path d="M124 52L136 57L140 172H130L124 52Z" fill="#b91c1c" />
    <path d="M74 53C74 30 104 29 104 52" stroke="#fca5a5" strokeWidth="3" fill="none" />
    <path d="M80 53C80 36 100 35 100 52" stroke="#fecaca" strokeWidth="2" fill="none" />

    {/* Metal Cart Handle */}
    <path d="M22 76L44 76L60 98" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="12" y="70" width="24" height="12" rx="6" fill="#ef4444" />
    <rect x="14" y="72" width="18" height="4" rx="2" fill="#f87171" />

    {/* Wire Basket Frame */}
    <path
      d="M52 96L282 104L254 184L86 180L52 96Z"
      fill="rgba(255,255,255,0.12)"
      stroke="#e2e8f0"
      strokeWidth="5"
      strokeLinejoin="round"
    />
    {/* Horizontal wires */}
    <path d="M60 118H276" stroke="#cbd5e1" strokeWidth="2.5" />
    <path d="M69 139H269" stroke="#cbd5e1" strokeWidth="2.5" />
    <path d="M78 160H261" stroke="#cbd5e1" strokeWidth="2.5" />
    {/* Vertical wires */}
    <path d="M82 97L108 180" stroke="#e2e8f0" strokeWidth="2.5" />
    <path d="M118 98L138 181" stroke="#e2e8f0" strokeWidth="2.5" />
    <path d="M154 99L168 182" stroke="#e2e8f0" strokeWidth="2.5" />
    <path d="M190 101L198 182" stroke="#e2e8f0" strokeWidth="2.5" />
    <path d="M226 102L226 183" stroke="#e2e8f0" strokeWidth="2.5" />
    <path d="M258 103L248 183" stroke="#e2e8f0" strokeWidth="2.5" />

    {/* Cart Lower Chassis */}
    <path
      d="M84 182L70 218H258"
      stroke="#e2e8f0"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M74 204H242" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />

    {/* Front & Rear Caster Wheels */}
    <path d="M98 218L94 234" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
    <circle cx="94" cy="244" r="13" fill="#1e293b" stroke="#94a3b8" strokeWidth="3" />
    <circle cx="94" cy="244" r="5" fill="#e2e8f0" />

    <path d="M242 218L244 234" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" />
    <circle cx="244" cy="244" r="13" fill="#1e293b" stroke="#94a3b8" strokeWidth="3" />
    <circle cx="244" cy="244" r="5" fill="#e2e8f0" />

    <defs>
      <linearGradient id="bagRed" x1="56" y1="52" x2="130" y2="172" gradientUnits="userSpaceOnUse">
        <stop stopColor="#f43f5e" />
        <stop offset="1" stopColor="#dc2626" />
      </linearGradient>
      <linearGradient id="bagYellow" x1="114" y1="38" x2="188" y2="168" gradientUnits="userSpaceOnUse">
        <stop stopColor="#fde047" />
        <stop offset="1" stopColor="#f59e0b" />
      </linearGradient>
      <linearGradient id="bagBlue" x1="168" y1="42" x2="242" y2="166" gradientUnits="userSpaceOnUse">
        <stop stopColor="#60a5fa" />
        <stop offset="1" stopColor="#2563eb" />
      </linearGradient>
    </defs>
  </svg>
);

export const LoginView: React.FC = () => {
  const {
    language,
    setLanguage,
    loginWithCredentials,
    launchDemoWorkspace,
    resetLocalAccountPassword,
  } = useApp();

  const [username, setUsername] = useState(() => localStorage.getItem('dokanos_remember_user') || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem('dokanos_remember_user')));
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Forgot-password reset modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetTargetUser, setResetTargetUser] = useState('');
  const [resetVerifyValue, setResetVerifyValue] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [modalError, setModalError] = useState('');

  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  const checkLockout = (): boolean => {
    if (lockedUntil && Date.now() < lockedUntil) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
      setError(`Too many failed attempts. Wait ${secs}s before trying again.`);
      return true;
    }
    return false;
  };

  const registerFailedAttempt = () => {
    const next = failedAttempts + 1;
    setFailedAttempts(next);
    if (next >= 5) {
      setLockedUntil(Date.now() + 30000);
      setFailedAttempts(0);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (checkLockout()) return;

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Enter both username and password.');
      return;
    }

    setBusy(true);
    try {
      await loginWithCredentials(cleanUser, password);
      if (rememberMe) {
        localStorage.setItem('dokanos_remember_user', cleanUser);
      } else {
        localStorage.removeItem('dokanos_remember_user');
      }
      setFailedAttempts(0);
    } catch (err: unknown) {
      registerFailedAttempt();
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchDemo = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await launchDemoWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to launch demo environment.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setInfo('');
    setBusy(true);
    try {
      const message = await resetLocalAccountPassword(resetTargetUser, resetNewPass, resetVerifyValue);
      setShowForgotModal(false);
      setResetTargetUser('');
      setResetVerifyValue('');
      setResetNewPass('');
      setModalError('');
      setInfo(message);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const features =
    language === 'bn'
      ? [
          {
            label: 'পণ্য ও ইনভেন্টরি পরিচালনা',
            icon: <ShoppingCart className="w-4 h-4 text-white" />,
            bg: 'bg-[#1a73e8]',
          },
          {
            label: 'বিক্রয় ও রিপোর্ট ট্র্যাকিং',
            icon: <BarChart3 className="w-4 h-4 text-slate-900" />,
            bg: 'bg-[#f4c414]',
          },
          {
            label: 'কাস্টমার ও বাকি হিসাব',
            icon: <Users className="w-4 h-4 text-white" />,
            bg: 'bg-[#3588f7]',
          },
          {
            label: 'সুরক্ষিত ও নির্ভরযোগ্য',
            icon: <ShieldCheck className="w-4 h-4 text-white" />,
            bg: 'bg-[#38c152]',
          },
        ]
      : [
          {
            label: 'Manage Products',
            icon: <ShoppingCart className="w-4 h-4 text-white" />,
            bg: 'bg-[#1a73e8]',
          },
          {
            label: 'Track Sales & Reports',
            icon: <BarChart3 className="w-4 h-4 text-slate-900" />,
            bg: 'bg-[#f4c414]',
          },
          {
            label: 'Manage Customers',
            icon: <Users className="w-4 h-4 text-white" />,
            bg: 'bg-[#3588f7]',
          },
          {
            label: 'Secure & Reliable',
            icon: <ShieldCheck className="w-4 h-4 text-white" />,
            bg: 'bg-[#38c152]',
          },
        ];

  return (
    <div className="min-h-screen relative overflow-hidden flex flex-col justify-between bg-gradient-to-br from-[#2377f5] via-[#0d48d9] to-[#05237a] text-white">
      {/* Ambient Blurred Supermarket Aisle & Bokeh Backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Soft supermarket shelf light columns on left */}
        <div className="absolute -left-16 top-0 bottom-0 w-[44%] opacity-35 blur-2xl bg-[radial-gradient(circle_at_25%_30%,#93c5fd_0%,transparent_55%),radial-gradient(circle_at_15%_65%,#60a5fa_0%,transparent_50%),linear-gradient(90deg,rgba(255,255,255,0.22)_0%,transparent_70%)]" />
        {/* Soft blue ceiling light orbs */}
        <div className="absolute left-[14%] top-[8%] w-48 h-48 rounded-full bg-sky-300/20 blur-3xl" />
        <div className="absolute left-[4%] top-[24%] w-64 h-64 rounded-full bg-blue-200/15 blur-3xl" />
        <div className="absolute right-[8%] -top-16 w-80 h-80 rounded-full bg-cyan-300/25 blur-3xl" />
        {/* Diagonal geometric overlay beams top-right */}
        <div className="hidden lg:block absolute -top-24 right-0 w-[480px] h-[360px] bg-gradient-to-bl from-sky-300/25 via-blue-500/10 to-transparent -skew-x-12" />
      </div>

      {/* Main Content Split */}
      <div className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 pt-8 pb-6 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Hero Presentation */}
          <section className="lg:col-span-7 flex flex-col justify-between space-y-6 lg:space-y-8">
            <div className="lg:pl-16 xl:pl-24 space-y-3 text-center lg:text-left">
              <p className="font-display italic text-2xl sm:text-3xl text-white/95 font-normal tracking-wide">
                {language === 'bn' ? 'স্বাগতম' : 'Welcome to'}
              </p>

              <h1 className="font-display font-extrabold tracking-tight leading-[1.03] text-4xl sm:text-5xl xl:text-[54px]">
                <span className="block text-white">
                  {language === 'bn' ? 'দোকান' : 'Shop'}
                </span>
                <span className="block text-white">
                  {language === 'bn' ? 'ম্যানেজমেন্ট' : 'Management'}
                </span>
                <span className="inline-block relative italic text-[#ffd21e] pt-0.5">
                  {language === 'bn' ? 'সিস্টেম' : 'System'}
                  <svg
                    viewBox="0 0 220 18"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-full h-3.5 mt-0.5"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 12C58 4 152 3 216 9"
                      stroke="#ffd21e"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="italic text-base sm:text-lg text-white/95 font-medium pt-1">
                {language === 'bn'
                  ? 'আপনার দোকান পরিচালনা করুন আরও সহজে ও স্মার্টভাবে'
                  : 'Manage Your Shop Smarter & Easier'}
              </p>
            </div>

            {/* Shopping Cart Illustration + 4 Feature Badges */}
            <div className="flex flex-col sm:flex-row items-center lg:items-end justify-center lg:justify-start gap-6 sm:gap-8">
              <HeroShoppingCartIllustration />

              <ul className="space-y-3.5 pb-2">
                {features.map((item) => (
                  <li key={item.label} className="flex items-center gap-3">
                    <span
                      className={`w-8 h-8 rounded-full ${item.bg} flex items-center justify-center shadow-md shadow-blue-950/30 shrink-0 ring-2 ring-white/25`}
                    >
                      {item.icon}
                    </span>
                    <span className="text-sm sm:text-[15px] font-medium text-white tracking-tight">
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Right White Floating Login Card */}
          <section className="lg:col-span-5 flex justify-center lg:justify-end">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-[440px] bg-white text-slate-900 rounded-[28px] shadow-[0_28px_70px_-14px_rgba(3,18,66,0.55)] overflow-hidden"
            >
              {/* Top-Right Decorative Blue Curve Accent */}
              <svg
                viewBox="0 0 180 140"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="pointer-events-none absolute top-0 right-0 w-36 h-28"
                aria-hidden="true"
              >
                <path d="M50 0H180V125C156 58 112 22 50 0Z" fill="#0d57eb" />
                <path d="M20 0H180V105C148 45 96 14 20 0Z" fill="#3898ff" opacity="0.55" />
              </svg>

              {/* Bottom-Left Decorative Blue Curve Accent */}
              <svg
                viewBox="0 0 180 120"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="pointer-events-none absolute bottom-0 left-0 w-40 h-24"
                aria-hidden="true"
              >
                <path d="M0 10C30 72 86 105 168 120H0V10Z" fill="#0d57eb" />
                <path d="M0 36C38 82 94 106 176 120H0V36Z" fill="#4aa3ff" opacity="0.6" />
              </svg>

              <div className="relative z-10 px-7 sm:px-9 pt-8 pb-8 space-y-5">
                {/* Language Switcher Top-Left inside card */}
                <div className="flex items-center justify-start">
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setLanguage('en')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        language === 'en'
                          ? 'bg-white text-[#1255f2] shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('bn')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        language === 'bn'
                          ? 'bg-white text-[#1255f2] shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      বাংলা
                    </button>
                  </div>
                </div>

                {/* Speeding Cart Mark & Heading */}
                <div className="text-center space-y-1.5">
                  <SpeedingCartMark />
                  <h2 className="font-display font-bold text-xl sm:text-[23px] tracking-tight leading-snug">
                    <span className="text-slate-900">
                      {language === 'bn' ? 'দোকান ' : 'Shop '}
                    </span>
                    <span className="text-[#1255f2]">
                      {language === 'bn' ? 'ম্যানেজমেন্ট সিস্টেম' : 'Management System'}
                    </span>
                  </h2>
                  <p className="text-sm text-slate-600">
                    {language === 'bn' ? 'আপনার অ্যাকাউন্টে লগইন করুন' : 'Login to your account'}
                  </p>
                </div>

                {/* Divider with centered blue padlock */}
                <div className="relative flex items-center justify-center py-0.5">
                  <div className="w-full border-t border-slate-200" />
                  <span className="absolute bg-white px-2.5 text-[#1255f2]">
                    <Lock className="w-3.5 h-3.5 fill-[#1255f2] text-[#1255f2]" />
                  </span>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {error}
                  </div>
                )}
                {info && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    {info}
                  </div>
                )}

                {/* Credential Login Form */}
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setError('');
                        setUsername(e.target.value);
                      }}
                      placeholder={
                        language === 'bn' ? 'ইউজারনেম / ইমেইল' : 'Username / Email'
                      }
                      className="w-full pl-11 pr-4 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-full text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#1255f2] focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-colors"
                      required
                    />
                  </div>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setError('');
                        setPassword(e.target.value);
                      }}
                      placeholder={language === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                      className="w-full pl-11 pr-11 py-3 text-sm bg-slate-50/70 border border-slate-200 rounded-full text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#1255f2] focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-colors"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs px-1 pt-0.5">
                    <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none font-medium">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#1255f2]"
                      />
                      <span>{t(language, 'rememberMe')}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setModalError('');
                        setResetTargetUser(username.trim());
                        setShowForgotModal(true);
                      }}
                      className="text-[#1255f2] hover:text-[#0b44c9] font-medium"
                    >
                      {t(language, 'forgotPassword')}
                    </button>
                  </div>

                  <div className="pt-1 space-y-2.5">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-6 rounded-full bg-gradient-to-r from-[#2479ff] via-[#1356f2] to-[#0a42d6] hover:from-[#1b6ef2] hover:to-[#0839be] text-white font-semibold text-base shadow-[0_12px_24px_-6px_rgba(19,86,242,0.55)] flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>
                        {busy
                          ? language === 'bn'
                            ? 'লগইন হচ্ছে...'
                            : 'Signing in...'
                          : language === 'bn'
                            ? 'লগইন'
                            : 'Login'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLaunchDemo}
                      className="w-full py-2.5 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-[#1255f2]" />
                      <span>{language === 'bn' ? 'ডেমো শপ চালু করুন' : 'Launch Demo Store'}</span>
                    </button>
                  </div>
                </form>

                {/* Subtle Local Direct Access Helper */}
                <div className="pt-1 text-center text-[11px] text-slate-500 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                  <span>
                    {language === 'bn' ? 'অ্যাডমিন:' : 'Admin:'}{' '}
                    <code className="font-mono text-slate-800">developer</code> /{' '}
                    <code className="font-mono text-slate-800">123456</code>
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setUsername('developer');
                      setPassword('123456');
                    }}
                    className="text-[#1255f2] hover:underline font-semibold"
                  >
                    {language === 'bn' ? 'অ্যাডমিন পূরণ করুন' : 'Fill Admin'}
                  </button>
                </div>
              </div>
            </motion.div>
          </section>
        </div>
      </div>

      {/* Bottom Curved Deep-Blue Footer Bar */}
      <footer className="relative z-10 w-full mt-auto">
        <div className="bg-[#062b88]/90 backdrop-blur-xs border-t border-white/10">
          <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-white font-medium text-sm">
              <Headphones className="w-5 h-5 text-white" />
              <span>{language === 'bn' ? '২৪/৭ সাপোর্ট' : '24/7 Support'}</span>
            </div>

            <div className="flex flex-col items-center">
              <span className="font-display italic text-sm sm:text-base text-white tracking-wide">
                {language === 'bn'
                  ? 'আপনার ব্যবসা আরও এগিয়ে নিন'
                  : 'Grow Your Business Together'}
              </span>
              <svg
                viewBox="0 0 180 10"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-40 h-2 mt-0.5"
                aria-hidden="true"
              >
                <path
                  d="M4 7C54 2 126 2 176 5"
                  stroke="#ffd21e"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="text-xs text-blue-200/90 hidden sm:block">
              {language === 'bn' ? 'সরাসরি লোকাল অ্যাক্সেস' : 'Direct Offline-Ready Access'}
            </div>
          </div>
        </div>
      </footer>

      {/* Password Reset Modal */}
      {showForgotModal && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-md space-y-4 text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1255f2]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {language === 'bn' ? 'অ্যাকাউন্ট পাসওয়ার্ড রিসেট করুন' : 'Reset Account Password'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setShowForgotModal(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {language === 'bn'
                ? 'নিরাপত্তার জন্য আপনার ইউজারনেম এবং নিবন্ধিত মোবাইল নম্বর বা শপ কোড দিয়ে পাসওয়ার্ড পরিবর্তন করুন।'
                : 'Verify your account ownership using your registered mobile number or shop code before resetting your password.'}
            </p>
            {modalError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {modalError}
              </div>
            )}
            <form onSubmit={handlePasswordReset} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  value={resetTargetUser}
                  onChange={(e) => setResetTargetUser(e.target.value)}
                  placeholder="e.g. shop001 or developer"
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Mobile Number or Shop Code
                </label>
                <input
                  type="text"
                  value={resetVerifyValue}
                  onChange={(e) => setResetVerifyValue(e.target.value)}
                  placeholder="e.g. 01711223344 or SHOP001"
                  className="erp-input"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
                <input
                  type="password"
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="erp-input"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setResetVerifyValue('');
                    setShowForgotModal(false);
                  }}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1255f2] hover:bg-[#0b44c9] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {busy ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
