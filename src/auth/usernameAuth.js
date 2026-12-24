// src/auth/usernameAuth.js
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  setPersistence,
  browserLocalPersistence
} from 'firebase/auth';
import {
  doc,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db } from '../firebase.js';

const REMEMBERED_LOGIN_KEY = 'rkai_remembered_login';
const PENDING_AUTH_EVENT_KEY = 'rkai_pending_auth_event';
const LOGIN_EMAIL_DOMAIN = 'login.eng80.local';

export function normalizeLogin(rawLogin) {
  return String(rawLogin || '').trim().toLowerCase();
}

export function validateCredentials(rawLogin, password) {
  const login = normalizeLogin(rawLogin);
  const pwd = String(password || '');

  // Разрешаем латиницу, цифры, точку, дефис и подчёркивание (3..24 символа)
  if (!/^[a-z0-9._-]{3,24}$/.test(login)) {
    return {
      ok: false,
      error: 'Логин: 3–24 символа (латиница, цифры, точка, _ или -).'
    };
  }

  if (pwd.length < 6) {
    return {
      ok: false,
      error: 'Пароль должен быть не короче 6 символов.'
    };
  }

  return { ok: true, login, password: pwd };
}

export function loginToInternalEmail(login) {
  return `${normalizeLogin(login)}@${LOGIN_EMAIL_DOMAIN}`;
}

export function readRememberedLogin() {
  try {
    return localStorage.getItem(REMEMBERED_LOGIN_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function saveRememberedLogin(login) {
  try {
    const normalized = normalizeLogin(login);
    if (normalized) {
      localStorage.setItem(REMEMBERED_LOGIN_KEY, normalized);
    } else {
      localStorage.removeItem(REMEMBERED_LOGIN_KEY);
    }
  } catch (_) {}
}

export function markPendingAuthEvent(eventType) {
  try {
    if (eventType === 'registration' || eventType === 'login') {
      sessionStorage.setItem(PENDING_AUTH_EVENT_KEY, eventType);
    } else {
      sessionStorage.removeItem(PENDING_AUTH_EVENT_KEY);
    }
  } catch (_) {}
}

export function consumePendingAuthEvent() {
  try {
    const val = sessionStorage.getItem(PENDING_AUTH_EVENT_KEY);
    if (val) {
      sessionStorage.removeItem(PENDING_AUTH_EVENT_KEY);
    }
    return val === 'registration' || val === 'login' ? val : null;
  } catch (_) {
    return null;
  }
}

export async function ensureLocalAuthPersistence() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (_) {}
}

function extractAuthErrorCode(error) {
  if (error?.code) {
    return String(error.code).toLowerCase();
  }
  const msg = String(error?.message || '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1].toLowerCase() : '';
}

export function mapAuthErrorMessage(error) {
  const rawMessage = String(error?.message || '');
  const code = extractAuthErrorCode(error);

  if (code === 'auth/username-taken' || code === 'auth/email-already-in-use') {
    return 'Этот логин уже занят. Выберите другой.';
  }
  if (code === 'auth/weak-password') {
    return 'Слишком простой пароль. Используйте минимум 6 символов.';
  }
  if (code === 'auth/invalid-email') {
    return 'Некорректный формат логина.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password'
  ) {
    return 'Неверный логин или пароль.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Вход по логину и паролю отключён в настройках Firebase.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Слишком много попыток. Подождите немного и попробуйте снова.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Нет сети. Проверьте подключение к интернету.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Браузер заблокировал окно входа через Google.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Вход через Google был отменён.';
  }
  if (code === 'permission-denied' || rawMessage.toLowerCase().includes('missing or insufficient permissions')) {
    return 'Недостаточно прав доступа в базе данных. Проверьте правила Firestore.';
  }

  // Если пришло готовое русское сообщение из валидации или обёртки
  if (/[а-яё]/i.test(rawMessage) && !rawMessage.includes('Firebase:')) {
    return rawMessage;
  }

  return 'Ошибка авторизации. Попробуйте ещё раз.';
}

/**
 * Регистрация по логину и паролю с атомарной проверкой уникальности в Firestore
 * через коллекцию резервирования `usernames/{loginLower}`.
 */
export async function registerWithLoginPassword({ login, password, rememberLogin = true }) {
  const check = validateCredentials(login, password);
  if (!check.ok) {
    throw new Error(check.error);
  }

  await ensureLocalAuthPersistence();

  const usernameRef = doc(db, 'usernames', check.login);

  let reservedUid = null;
  const credential = await createUserWithEmailAndPassword(
    auth,
    loginToInternalEmail(check.login),
    check.password
  );

  const user = credential.user;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(usernameRef);
      if (snap.exists()) {
        const err = new Error('Username already taken');
        err.code = 'auth/username-taken';
        throw err;
      }

      reservedUid = user.uid;
      tx.set(usernameRef, {
        uid: user.uid,
        login: check.login,
        createdAt: serverTimestamp()
      });

      const userRef = doc(db, 'users', user.uid);
      const existingUserSnap = await tx.get(userRef);
      const hasCreatedAt = existingUserSnap.exists() && Boolean(existingUserSnap.data()?.createdAt);

      tx.set(
        userRef,
        {
          uid: user.uid,
          authProvider: 'password_login',
          login: check.login,
          displayName: check.login,
          email: user.email || loginToInternalEmail(check.login),
          ...(hasCreatedAt ? {} : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    });

    await updateProfile(user, { displayName: check.login });
    if (rememberLogin) {
      saveRememberedLogin(check.login);
    } else {
      saveRememberedLogin('');
    }
    markPendingAuthEvent('registration');
    return user;
  } catch (err) {
    markPendingAuthEvent(null);
    if (reservedUid === user.uid) {
      try {
        await user.delete();
      } catch (_) {}
    }
    throw err;
  }
}

export async function loginWithLoginPassword({ login, password, rememberLogin = true }) {
  const check = validateCredentials(login, password);
  if (!check.ok) {
    throw new Error(check.error);
  }

  await ensureLocalAuthPersistence();

  const credential = await signInWithEmailAndPassword(
    auth,
    loginToInternalEmail(check.login),
    check.password
  );

  if (rememberLogin) {
    saveRememberedLogin(check.login);
  } else {
    saveRememberedLogin('');
  }

  markPendingAuthEvent('login');
  return credential.user;
}