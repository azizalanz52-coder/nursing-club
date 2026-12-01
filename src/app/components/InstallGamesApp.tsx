'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MoreVertical, Share } from 'lucide-react';
import { ClubIcon } from './icons';
import { db } from '../lib/firebase';
import { enableClubPush } from '../lib/clubPush';

const SNOOZE_KEY = 'nurs_games_install_later';
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isGamesRoute(path: string) {
  return path === '/games' || path.startsWith('/games/') || path === '/case-study' || path.startsWith('/case-study/');
}

function isInstalled() {
  if (typeof window === 'undefined') return true;
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = 'standalone' in window.navigator && Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return standalone || iosStandalone;
}

function isIos() {
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}

function isAndroid() {
  return /android/i.test(window.navigator.userAgent);
}

function isSnoozed() {
  const raw = Number(localStorage.getItem(SNOOZE_KEY) || 0);
  return raw > 0 && Date.now() - raw < SNOOZE_MS;
}

export default function InstallGamesApp() {
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [pushLabel, setPushLabel] = useState('تفعيل التنبيهات');

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
      setVisible(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!isGamesRoute(pathname) || isInstalled() || isSnoozed()) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (isInstalled() || isSnoozed()) return;
      setIos(isIos());
      setAndroid(isAndroid());
      setVisible(true);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [pathname, promptEvent]);

  const snooze = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    setVisible(false);
  };

  const enablePush = async () => {
    const phone = localStorage.getItem('userPhone') || localStorage.getItem('phone') || '';
    if (!phone) {
      setPushLabel('سجّل دخولك أولاً');
      return;
    }
    setPushLabel('جاري التفعيل...');
    const result = await enableClubPush(db, phone).catch(() => ({ ok: false, reason: 'ما تم التفعيل' }));
    setPushLabel(result.reason);
  };

  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const phone = localStorage.getItem('userPhone') || localStorage.getItem('phone') || '';
    if (!phone) return;
    void enableClubPush(db, phone).then((result) => {
      if (result.ok) setPushLabel(result.reason);
    }).catch(() => undefined);
  }, []);

  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    if (choice.outcome === 'accepted') snooze();
  };

  if (!visible) return null;

  const showIphone = ios || !android;
  const showAndroid = android || !ios;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] px-3 pb-3 pointer-events-none" dir="rtl">
      <div className="pointer-events-auto mx-auto max-w-sm">
        <div className="relative z-10 mb-[-22px] flex justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#F5D061]/40 bg-[#1a0208] text-[#F5D061] shadow-lg">
            <ClubIcon name="trophy" size={20} />
          </span>
        </div>
        <section className="relative max-h-[70vh] overflow-y-auto rounded-3xl border border-[#F5D061]/35 bg-[#140308] px-4 pb-3 pt-7 text-[#FFF6D6] shadow-2xl">
          <button
            type="button"
            onClick={snooze}
            aria-label="إغلاق"
            className="absolute left-3 top-3 flex h-7 w-7 items-center justify-center text-lg font-light text-[#FFF6D6]/80"
          >
            ×
          </button>
          <div className="flex items-center justify-end gap-2.5 pl-7" dir="ltr">
            <div className="min-w-0 text-right" dir="rtl">
              <p className="text-[11px] font-bold text-[#F5D061]">تجربة أسرع وأسهل على جوالك</p>
              <h2 className="text-lg font-black leading-tight text-white">ثبّت تطبيق النادي</h2>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5D061] text-[#630517]">
              <ClubIcon name="phone" size={18} />
            </span>
          </div>
          <p className="mt-2 text-right text-xs font-medium leading-6 text-[#FFF6D6]">
            ثبّت موقع النادي على الشاشة الرئيسية وافتحه كتطبيق، بدون شريط المتصفح.
          </p>
          <button
            type="button"
            onClick={() => void enablePush()}
            className="mt-2 w-full rounded-xl bg-[#F5D061] py-2 text-xs font-black text-[#630517]"
          >
            {pushLabel}
          </button>
          <p className="mt-1 text-center text-[10px] font-medium text-[#FFF6D6]/75">
            للشهادات، وتذكير التحديات، والإنذار، والفعاليات
          </p>

          {showIphone ? (
            <div className="mt-3 rounded-2xl border border-[#F5D061]/20 bg-[#3a020c] px-3 py-2 text-right">
              <p className="flex items-center gap-1.5 text-xs font-black text-white">
                <span>على iPhone</span>
                <Share size={14} className="text-[#F5D061]" />
              </p>
              <ol className="mt-1.5 space-y-1 text-xs font-medium leading-6">
                <li>
                  1. اضغط زر المشاركة <Share size={13} className="inline-block align-[-2px] text-[#F5D061]" /> من المتصفح.
                </li>
                <li>
                  2. اختر <span className="font-black text-[#F5D061]">إضافة إلى الشاشة الرئيسية</span>.
                </li>
                <li>3. اضغط إضافة.</li>
              </ol>
            </div>
          ) : null}

          {showAndroid ? (
            <div className="mt-2 rounded-2xl border border-[#F5D061]/20 bg-[#3a020c] px-3 py-2 text-right">
              <p className="flex items-center gap-1.5 text-xs font-black text-white">
                <span>على Android</span>
                <MoreVertical size={14} className="text-[#F5D061]" />
              </p>
              <ol className="mt-1.5 space-y-1 text-xs font-medium leading-6">
                <li>
                  1. اضغط النقاط الثلاث <MoreVertical size={13} className="inline-block align-[-2px] text-[#F5D061]" /> في المتصفح.
                </li>
                <li>
                  2. اختر <span className="font-black text-[#F5D061]">تثبيت التطبيق</span> أو <span className="font-black text-[#F5D061]">إنشاء اختصار</span>.
                </li>
              </ol>
            </div>
          ) : null}

          {promptEvent ? (
            <button
              type="button"
              onClick={() => void install()}
              className="mt-2 w-full rounded-xl bg-[#F5D061] py-2.5 text-xs font-black text-[#630517]"
            >
              تثبيت التطبيق
            </button>
          ) : null}

          <button
            type="button"
            onClick={snooze}
            className="mt-3 w-full py-2 text-center text-sm font-medium text-white/75"
          >
            ليس الآن
          </button>
        </section>
      </div>
    </div>
  );
}
