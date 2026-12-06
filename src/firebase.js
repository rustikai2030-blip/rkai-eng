// src/firebase.js
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const STAGING_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBVrrDM0tDYGn_jawgnUs0vhCQs0zQQwq0",
  authDomain: "rkai-eng.firebaseapp.com",
  projectId: "rkai-eng",
  storageBucket: "rkai-eng.firebasestorage.app",
  messagingSenderId: "657270448176",
  appId: "1:657270448176:web:66fcbf90aa4746c5eb0df5"
};

const PROD_FIREBASE_CONFIG = {
  apiKey: "AIzaSyC2O7aKMat-XZOFwOt2dv6_ig-sgsyfYcU",
  authDomain: "eng80-319d2.firebaseapp.com",
  projectId: "eng80-319d2",
  storageBucket: "eng80-319d2.firebasestorage.app",
  messagingSenderId: "937422631051",
  appId: "1:937422631051:web:52e960d9b2ce65cfd1248e",
  measurementId: "G-9TRG4D0LNR"
};

function isProductionHostname() {
  if (typeof window === "undefined" || !window.location) {
    return false;
  }
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "eng80.com" || host.endsWith(".eng80.com");
}

function isStagingHostname() {
  if (typeof window === "undefined" || !window.location) {
    return false;
  }
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "eng.rkai.app" || host.endsWith(".rkai.app");
}

export function isProductionHost() {
  if (isProductionHostname()) {
    return true;
  }
  if (isStagingHostname()) {
    return false;
  }
  return import.meta.env.MODE === "prod";
}

function resolveFirebaseConfig() {
  return isProductionHost() ? PROD_FIREBASE_CONFIG : STAGING_FIREBASE_CONFIG;
}

const activeConfig = resolveFirebaseConfig();
const app = getApps().length > 0 ? getApp() : initializeApp(activeConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);