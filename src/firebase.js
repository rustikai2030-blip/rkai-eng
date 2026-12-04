// src/firebase.js
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Единая база и авторизация (проект rkai-eng) для тестового и боевого доменов
const firebaseConfig = {
  apiKey: "AIzaSyBVrrDM0tDYGn_jawgnUs0vhCQs0zQQwq0",
  authDomain: "rkai-eng.firebaseapp.com",
  projectId: "rkai-eng",
  storageBucket: "rkai-eng.firebasestorage.app",
  messagingSenderId: "657270448176",
  appId: "1:657270448176:web:66fcbf90aa4746c5eb0df5"
};

export function isProductionHost() {
  if (typeof window === "undefined" || !window.location) {
    return import.meta.env.MODE === "prod";
  }
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "eng80.com" || host.endsWith(".eng80.com");
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);