'use client';

import React, { useEffect, useState } from 'react';
import { loginWithPhonePassword, registerWithPhonePassword } from '../lib/sessionAuth';
import { ClubIcon } from './icons';

export default function LoginModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!phone || !password) {
      setNotice('أدخل رقم الجوال وكلمة المرور.');
      return;
    }

    setNotice('');
    setBusy(true);
    try {
      await loginWithPhonePassword(phone, password);
      window.location.reload();
    } catch (err: any) {
      const message = String(err?.message || '');
      if (message.includes('لم يكمل إنشاء الحساب')) {
        setIsRegistering(true);
      }
      setNotice(message || 'تعذر تسجيل الدخول. حاول مرة أخرى.');
      setBusy(false);
    }
  };

  // --- دالة إنشاء حساب جديد تلقائياً ---
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!phone || !password || !fullName.trim() || !universityId.trim()) {
      setNotice('عبّئ الاسم والجوال والرقم الجامعي وكلمة المرور.');
      return;
    }

    if (password.length < 6) {
      setNotice('كلمة المرور 6 خانات على الأقل.');
      return;
    }

    setNotice('');
    setBusy(true);
    try {
      await registerWithPhonePassword({
        phone,
        password,
        fullName: fullName.trim(),
        universityId: universityId.trim(),
      });
      window.location.reload();
    } catch (err: any) {
      setNotice(err?.message || 'تعذر إنشاء الحساب. حاول مرة أخرى.');
      setBusy(false);
    }
  };

  // --- دالة نسيت كلمة المرور (التوجيه للواتساب الخاص بك) ---
  const handleForgotPassword = () => {
    const whatsappUrl = `https://wa.me/966553731265?text=${encodeURIComponent('السلام عليكم ، نسيت كلمة المرور الخاصة بحسابي')}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
      dir="rtl"
      onClick={() => { if (!busy) onClose(); }}
    >
      <div
        className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl space-y-6 border border-slate-100 max-h-[92vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-3 mb-3" dir="ltr">
            <img src="/logo.png" alt="نادي التمريض" className="h-10 w-auto object-contain" />
            <div className="w-px h-8 bg-slate-200" />
            <img src="/uhb-logo.png" alt="جامعة حفر الباطن" className="h-10 w-auto object-contain" />
          </div>
          <h3 id="login-modal-title" className="text-2xl font-black text-slate-950">
            {isRegistering ? (
              <span className="inline-flex items-center justify-center gap-2">إنشاء حساب جديد <ClubIcon name="pen" size={18} /></span>
            ) : (
              'تسجيل الدخول'
            )}
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            {isRegistering
              ? 'الحساب يحفظ نقاطك وشهاداتك. إذا ظهر رقمك من قبل بدون كلمة مرور، كمّله من هنا.'
              : 'الزائر يكمل التصفح بدون حساب. العضو يدخل برقم الجوال وتبقى نقاطه وشهاداته معه.'}
          </p>
        </div>

        {notice ? (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-bold leading-relaxed text-[#630517]" role="alert">
            {notice}
          </p>
        ) : null}

        {/* نموذج تسجيل الدخول */}
        {!isRegistering ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">رقم الجوال</label>
              <input
                type="text"
                placeholder="05xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                dir="ltr"
                inputMode="tel"
                autoComplete="username"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-slate-700">كلمة المرور</label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[11px] font-bold text-[#630517] hover:underline"
                >
                  <span className="inline-flex items-center gap-1">نسيت كلمة المرور؟ <ClubIcon name="key" size={12} /></span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pl-16 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                  dir="ltr"
                  autoComplete="current-password"
                  disabled={busy}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#630517]"
                >
                  {showPassword ? 'إخفاء' : 'إظهار'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-xl font-black text-white shadow-lg transition-all cursor-pointer hover:brightness-110 disabled:opacity-70 disabled:cursor-wait"
              style={{ background: 'linear-gradient(135deg, #630517 0%, #3a030b 100%)' }}
            >
              <span className="inline-flex items-center justify-center gap-2">{busy ? 'جاري الدخول...' : 'دخول'} {!busy && <ClubIcon name="rocket" size={16} />}</span>
            </button>
          </form>
        ) : (
          /* نموذج إنشاء حساب جديد */
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">الاسم الكامل</label>
              <input
                type="text"
                placeholder="مثال: محمد أحمد"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                autoComplete="name"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">الرقم الجامعي</label>
              <input
                type="text"
                placeholder="مثال: 2230005939"
                value={universityId}
                onChange={(e) => setUniversityId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">رقم الجوال</label>
              <input
                type="text"
                placeholder="05xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                dir="ltr"
                inputMode="tel"
                autoComplete="username"
                disabled={busy}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">كلمة المرور الجديدة</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="6 خانات على الأقل"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pl-16 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#630517] disabled:bg-slate-50"
                  dir="ltr"
                  autoComplete="new-password"
                  disabled={busy}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#630517]"
                >
                  {showPassword ? 'إخفاء' : 'إظهار'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-xl font-black text-white shadow-lg transition-all cursor-pointer hover:brightness-110 disabled:opacity-70 disabled:cursor-wait"
              style={{ background: 'linear-gradient(135deg, #630517 0%, #3a030b 100%)' }}
            >
              {busy ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب والدخول'}
            </button>
          </form>
        )}

        {/* أزرار التبديل والإغلاق */}
        <div className="text-center space-y-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => { if (!busy) { setNotice(''); setIsRegistering(!isRegistering); } }}
            disabled={busy}
            className="text-xs font-bold text-[#630517] hover:underline block w-full"
          >
            {isRegistering ? 'لديك حساب بالفعل؟ تسجيل الدخول' : 'ليس لديك حساب؟ إنشاء حساب جديد'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-slate-600 underline"
          >
            كمّل التصفح بدون حساب
          </button>
        </div>
      </div>
    </div>
  );
}