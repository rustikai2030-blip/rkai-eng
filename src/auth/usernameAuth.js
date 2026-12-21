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

export async function ensureLocalAuthPersistence() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (_) {}
}

export function mapAuthErrorMessage(error) {
  const code = error?.code || '';
  if (code === 'auth/username-taken') {
    return 'Этот логин уже занят. Выберите другой.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
    return 'Неверный логин или пароль.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Слишком много попыток. Подождите немного и попробуйте снова.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Нет сети. Проверьте подключение к интернету.';
  }
  return error?.message || 'Ошибка авторизации.';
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

  // Сначала проверяем/резервируем логин в транзакции до создания Auth-аккаунта
  // (при ошибке создания Auth откатываем резерв в catch)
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
      tx.set(
        userRef,
        {
          uid: user.uid,
          authProvider: 'password_login',
          login: check.login,
          displayName: check.login,
          email: user.email || loginToInternalEmail(check.login),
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
    return user;
  } catch (err) {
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

  return credential.user;
}