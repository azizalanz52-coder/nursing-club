'use client';

import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { isAdminPhone, normalizePhone, phoneToEmail } from './authIdentity';
import { canonicalPhone, normalizeUniversityId, phoneVariants } from './certificatesLookup';
import { clearStoredUniversityId, isValidUniversityId, linkCertificatesToIdentity, persistUniversityId } from './memberIdentity';
import { isIncompleteUserAccount } from './userAccounts';

function authErrorMessage(err: any) {
  const code = String(err?.code || '');
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'كلمة المرور غير صحيحة أو الحساب غير موجود.';
  }
  if (code.includes('email-already-in-use')) {
    return 'رقم الجوال مسجل مسبقاً. قم بتسجيل الدخول مباشرة.';
  }
  if (code.includes('weak-password')) {
    return 'يجب أن تكون كلمة المرور 6 أحرف أو أرقام على الأقل.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'تفعيل الدخول بالبريد غير مفتوح في Firebase. افتح Authentication ثم Email/Password.';
  }
  return err?.message || 'تعذر إتمام العملية. حاول مرة أخرى.';
}

function phoneAuthCandidates(phone: string) {
  const raw = normalizePhone(phone);
  const canonical = canonicalPhone(raw);
  return Array.from(new Set([raw, canonical, ...phoneVariants(raw)].filter(Boolean)));
}

function isAuthMiss(err: any) {
  const code = String(err?.code || '');
  return (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found')
  );
}

function isEmailTaken(err: any) {
  return String(err?.code || '').includes('email-already-in-use');
}

async function persistSession(phone: string, fullName?: string, universityId?: string) {
  localStorage.setItem('userPhone', phone);
  if (fullName) localStorage.setItem('userName', fullName);
  if (universityId) persistUniversityId(universityId);
  sessionStorage.removeItem('adminToken');
}

async function stripLegacyPassword(phone: string) {
  try {
    await updateDoc(doc(db, 'users', phone), {
      password: deleteField(),
      authMigrated: true,
    });
  } catch (err) {
    console.error(err);
  }
}

async function bootstrapAdmin(phone: string, password: string) {
  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'تعذر تجهيز حساب المشرف.');
  }
}

function withTimeout<T>(promise: Promise<T>, ms = 12000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('الاتصال بطيء. تحقق من الشبكة ثم أعد المحاولة.'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function signInId(id: string, password: string) {
  await withTimeout(signInWithEmailAndPassword(auth, phoneToEmail(id), password));
  return id;
}

async function signInOnce(phone: string, password: string) {
  return signInId(canonicalPhone(phone) || normalizePhone(phone), password);
}

async function lookupProfile(phone: string) {
  const ids = phoneAuthCandidates(phone);
  const snaps = await withTimeout(Promise.all(ids.map((id) => getDoc(doc(db, 'users', id)))), 8000);
  const hit = snaps.find((snap) => snap.exists());
  if (!hit) return null;
  return { id: hit.id, data: hit.data() as Record<string, any> };
}

async function finishLogin(profileId: string, profile?: Record<string, any> | null) {
  const fullName = String(
    profile?.fullName || (isAdminPhone(profileId) ? 'عبدالعزيز العنزي (المشرف العام)' : 'مستخدم مسجل')
  );
  await persistSession(profileId, fullName, normalizeUniversityId(profile?.universityId));
  const signedIn = Boolean(auth.currentUser);
  try {
    await setDoc(
      doc(db, 'users', profileId),
      signedIn
        ? { authMigrated: true, lastActive: Date.now() }
        : { lastActive: Date.now() },
      { merge: true }
    );
  } catch (err) {
    console.error(err);
  }
  if (signedIn && profile?.password) {
    await stripLegacyPassword(profileId);
  }
  return { phone: profileId, fullName };
}

export async function loginWithPhonePassword(phone: string, password: string) {
  const cleanPhone = normalizePhone(phone);
  const canonical = canonicalPhone(cleanPhone) || cleanPhone;

  try {
    await signInOnce(canonical, password);
  } catch (err: any) {
    if (!isAuthMiss(err) && !isAdminPhone(cleanPhone)) {
      throw new Error(authErrorMessage(err));
    }
    if (isAdminPhone(cleanPhone)) {
      await withTimeout(bootstrapAdmin(cleanPhone, password), 12000);
      await signInOnce(canonical, password);
    } else {
      const profile = await lookupProfile(cleanPhone);
      if (!profile) {
        throw new Error('رقم الجوال غير مسجل في النظام. يمكنك إنشاء حساب جديد.');
      }
      if (isIncompleteUserAccount(profile.data)) {
        throw new Error('هذا الرقم لم يكمل إنشاء الحساب بعد. استخدم إنشاء حساب جديد.');
      }
      if (profile.id !== canonical) {
        try {
          await signInId(profile.id, password);
        } catch {
          throw new Error('كلمة المرور غير صحيحة.');
        }
      } else {
        throw new Error('كلمة المرور غير صحيحة.');
      }
    }
  }

  const found = await lookupProfile(cleanPhone);
  const profileId = found?.id || canonical;
  return finishLogin(profileId, found?.data);
}

export async function registerWithPhonePassword(payload: {
  phone: string;
  password: string;
  fullName: string;
  universityId?: string;
}) {
  const cleanPhone = normalizePhone(payload.phone);
  const fullName = payload.fullName.trim();
  const password = payload.password;
  const universityId = normalizeUniversityId(payload.universityId);
  if (payload.universityId && !isValidUniversityId(universityId)) {
    throw new Error('أدخل رقماً جامعياً صحيحاً من 6 إلى 12 خانة.');
  }

  if (isAdminPhone(cleanPhone)) {
    throw new Error('هذا الرقم محجوز لإدارة النادي. استخدم تسجيل الدخول.');
  }
  if (password.length < 6) {
    throw new Error('يجب أن تكون كلمة المرور 6 أحرف أو أرقام على الأقل.');
  }

  const existingFound = await lookupProfile(cleanPhone);
  const existing = existingFound?.data;
  const profileId = canonicalPhone(cleanPhone) || existingFound?.id || cleanPhone;

  if (existing && !isIncompleteUserAccount(existing)) {
    throw new Error('رقم الجوال مسجل مسبقاً. سجّل الدخول، وإذا نسيت كلمة المرور اطلب إعادة تعيينها من الإدارة.');
  }

  try {
    await withTimeout(createUserWithEmailAndPassword(auth, phoneToEmail(profileId), password));
  } catch (err: any) {
    if (isEmailTaken(err)) {
      try {
        await signInOnce(profileId, password);
      } catch {
        throw new Error('رقم الجوال مسجل مسبقاً. سجّل الدخول أو اطلب من الإدارة إعادة تعيين كلمة المرور.');
      }
    } else {
      throw new Error(authErrorMessage(err));
    }
  }

  await setDoc(
    doc(db, 'users', profileId),
    {
      ...(existing || {}),
      fullName,
      phone: profileId,
      ...(universityId ? { universityId } : {}),
      role: existing?.role || 'عضو أساسي',
      createdAt: existing?.createdAt || new Date().toISOString(),
      authMigrated: Boolean(auth.currentUser),
      lastActive: Date.now(),
      password: deleteField(),
    },
    { merge: true }
  );

  await persistSession(profileId, fullName, universityId);
  if (universityId) {
    void linkCertificatesToIdentity(db, profileId, universityId).catch((err) => console.error(err));
  }
  return { phone: profileId, fullName, claimed: Boolean(existingFound) };
}

export async function changeOwnPassword(currentPassword: string, newPassword: string) {
  const user = auth.currentUser;
  if (!user?.email) {
    throw new Error('سجّل الدخول مرة أخرى ثم أعد المحاولة.');
  }
  if (newPassword.length < 6) {
    throw new Error('يجب أن تكون كلمة المرور الجديدة 6 أحرف أو أرقام على الأقل.');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err: any) {
    throw new Error(authErrorMessage(err));
  }
}

export async function logoutSession() {
  try {
    await signOut(auth);
  } catch (err) {
    console.error(err);
  }
  localStorage.removeItem('userPhone');
  localStorage.removeItem('userName');
  clearStoredUniversityId();
  sessionStorage.removeItem('adminToken');
}
