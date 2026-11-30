'use client';

import { useEffect, useRef, useState } from 'react';
import { db } from '../../lib/firebase';
import { loadCloudCollection } from '../../lib/cloudCache';
import type { ClubEvent } from '../../lib/clubEvents';
import {
  HERO_CARD_LIMIT,
  HERO_TITLE_MAX,
  fallbackHeroCards,
  loadHeroCardsDoc,
  normalizeHeroCards,
  saveHeroCards,
  type HeroCard,
} from '../../lib/heroCards';
import { isOverUploadLimit, uploadClubFile, uploadLimitMessage } from '../../lib/uploadFile';

export default function HeroCardsEditor() {
  const [cards, setCards] = useState<HeroCard[]>([]);
  const [configured, setConfigured] = useState(false);
  const [ready, setReady] = useState(false);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [saved, events] = await Promise.all([
          loadHeroCardsDoc(db),
          loadCloudCollection<ClubEvent>(db, 'site_events').catch(() => [] as ClubEvent[]),
        ]);
        if (cancelled) return;
        const next = saved ?? fallbackHeroCards(events);
        setCards(next);
        setDrafts(Object.fromEntries(next.map((card) => [card.id, card.title])));
        setConfigured(saved !== null);
      } catch (err) {
        console.error(err);
        if (!cancelled) setMessage('تعذر تحميل صور الهيرو.');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = async (next: HeroCard[], ok: string) => {
    setBusy(true);
    setMessage('جاري حفظ صور الهيرو...');
    try {
      const clean = normalizeHeroCards(next);
      await saveHeroCards(db, clean);
      setCards(clean);
      setDrafts(Object.fromEntries(clean.map((card) => [card.id, card.title])));
      setConfigured(true);
      setMessage(ok);
    } catch (err) {
      console.error(err);
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code.includes('permission-denied')) {
        setMessage('تعذر الحفظ. تأكد إنك داخل بحساب الإدارة.');
      } else if (err instanceof Error && err.message && !/firebase/i.test(err.message)) {
        setMessage(err.message);
      } else {
        setMessage('تعذر الحفظ. أعد المحاولة.');
      }
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const addCard = async () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setMessage('اكتب عنوان الصورة.');
      return;
    }
    if (!file) {
      setMessage('اختر صورة.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setMessage('الملف لازم يكون صورة.');
      return;
    }
    if (isOverUploadLimit(file)) {
      setMessage(uploadLimitMessage());
      return;
    }
    if (cards.length >= HERO_CARD_LIMIT) {
      setMessage(`الهيرو يستوعب ${HERO_CARD_LIMIT} صور.`);
      return;
    }
    setBusy(true);
    setMessage('');
    setProgress(0);
    try {
      const src = await uploadClubFile(file, 'hero', setProgress);
      const next = normalizeHeroCards([
        ...cards,
        { id: `hero-${Date.now()}`, src, title: nextTitle },
      ]);
      await saveHeroCards(db, next);
      setCards(next);
      setDrafts(Object.fromEntries(next.map((card) => [card.id, card.title])));
      setConfigured(true);
      setTitle('');
      setFile(null);
      setFileKey((value) => value + 1);
      setMessage('انضافت الصورة للهيرو.');
    } catch (err) {
      console.error(err);
      setMessage(err instanceof Error && err.message ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const removeCard = (card: HeroCard) => {
    if (!window.confirm(`نحذف «${card.title}» من الهيرو؟`)) return;
    void persist(cards.filter((item) => item.id !== card.id), 'انحذفت الصورة من الهيرو.');
  };

  const saveTitle = (card: HeroCard) => {
    const nextTitle = (drafts[card.id] || '').trim();
    if (!nextTitle) {
      setMessage('العنوان ما يكون فاضي.');
      return;
    }
    void persist(
      cards.map((item) => (item.id === card.id ? { ...item, title: nextTitle } : item)),
      'تحدث العنوان.'
    );
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="border-b border-slate-100 pb-4 space-y-1">
          <h3 className="text-xl font-black text-slate-900">صور الهيرو</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            أضف صورة واكتب عنوانها، أو احذف صورة. الهيرو يعرض {HERO_CARD_LIMIT} صور كحد أقصى، وتظهر في الرئيسية بعد الحفظ.
          </p>
          <p className="text-xs font-bold text-[#630517]">
            {configured
              ? 'القائمة المحفوظة هي اللي تظهر في الهيرو.'
              : 'هذي الصور الظاهرة حالياً. أول إضافة أو حذف أو تعديل عنوان يحفظ قائمتك، وبعدها ما تنضاف صور الفعاليات تلقائياً.'}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="space-y-1.5 text-xs font-black text-slate-700">
            عنوان الصورة
            <input
              value={title}
              maxLength={HERO_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="مثال: المركز الأول"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-[#630517]"
            />
          </label>
          <div className="space-y-1.5 text-xs font-black text-slate-700">
            الصورة
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="shrink-0 rounded-lg bg-[#630517] px-3 py-1.5 text-xs font-black text-[#F5D061] cursor-pointer"
              >
                اختيار صورة
              </button>
              <span className="truncate text-[11px] font-bold text-slate-500">{file ? file.name : 'ما فيه صورة بعد'}</span>
            </div>
            <input
              ref={fileRef}
              key={fileKey}
              type="file"
              accept="image/*"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              className="hidden"
            />
          </div>
          <button
            type="button"
            onClick={() => void addCard()}
            disabled={busy || cards.length >= HERO_CARD_LIMIT}
            className="rounded-xl bg-[#630517] px-4 py-2.5 text-xs font-black text-[#F5D061] disabled:opacity-50 cursor-pointer"
          >
            {busy && progress > 0 ? `جاري الرفع ${progress}%` : 'إضافة للهيرو'}
          </button>
        </div>
        {cards.length >= HERO_CARD_LIMIT ? (
          <p className="text-xs font-bold text-slate-500">وصلت لحد ٨ صور. احذف صورة إذا تبي تضيف غيرها.</p>
        ) : null}

        {message ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-[#630517]">{message}</p>
        ) : null}

        {!ready ? (
          <p className="text-sm text-slate-500">جاري تحميل الصور...</p>
        ) : cards.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            ما فيه صور في الهيرو. أضف صورة وعنوان.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map((card, index) => (
              <article key={card.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                <img src={card.src} alt="" className="h-44 w-full object-cover" />
                <div className="space-y-3 p-4">
                  <p className="text-[11px] font-black text-[#630517]">صورة {index + 1}</p>
                  <input
                    value={drafts[card.id] ?? card.title}
                    maxLength={HERO_TITLE_MAX}
                    onChange={(event) => setDrafts((current) => ({ ...current, [card.id]: event.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#630517]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => saveTitle(card)}
                      disabled={busy || (drafts[card.id] ?? card.title).trim() === card.title}
                      className="rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-black text-white disabled:opacity-40 cursor-pointer"
                    >
                      حفظ العنوان
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCard(card)}
                      disabled={busy}
                      className="rounded-xl bg-red-50 px-3 py-2 text-[11px] font-black text-red-700 disabled:opacity-40 cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
