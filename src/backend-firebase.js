/* Firebase data layer.
   Everybody may read the published timetables without signing in.
   Only administrators (the school account and the admin logins it creates) may change anything.
   Timetable records keep their existing place and shape:
     users/{libraryUid}/timetables/{id}            current state of one timetable
     users/{libraryUid}/timetables/{id}/versions   saved change history
   Two small documents describe the portal itself:
     portal/config   public  – which timetables are published and from which date
     portal/access   private – the admin logins                                           */
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth, GoogleAuthProvider, EmailAuthProvider, browserLocalPersistence, inMemoryPersistence, setPersistence,
  onAuthStateChanged, signInWithPopup, signInWithCredential, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, updateProfile, reauthenticateWithCredential, updatePassword, signOut,
} from "firebase/auth";
import {
  getFirestore, initializeFirestore, collection, doc, getDoc, getDocs, deleteDoc, query, orderBy, limit,
  startAfter, serverTimestamp, writeBatch, runTransaction, onSnapshot, updateDoc,
  persistentLocalCache, persistentMultipleTabManager,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || "(default)";

export const firebaseConfigured = [
  firebaseConfig.apiKey, firebaseConfig.authDomain, firebaseConfig.projectId, firebaseConfig.appId,
].every((value) => value && !/^(replace_me|your-)/i.test(value));

/* Admin logins are usernames; Firebase needs an e-mail shaped name behind each one. */
const LOGIN_DOMAIN = "admin.ges-timetable.invalid";
export function loginToEmail(login) {
  const value = String(login || "").trim();
  if (value.includes("@")) return value.toLowerCase();
  return `${value.toLowerCase()}@${LOGIN_DOMAIN}`;
}
export function emailToLogin(email) {
  const value = String(email || "");
  return value.endsWith(`@${LOGIN_DOMAIN}`) ? value.slice(0, -LOGIN_DOMAIN.length - 1) : value;
}

function publicUser(user) {
  if (!user) return null;
  const password = user.providerData.some((p) => p.providerId === "password");
  return {
    uid: user.uid,
    email: user.email || "",
    login: emailToLogin(user.email || ""),
    name: user.displayName || emailToLogin(user.email || "") || "Administrator",
    photo: user.photoURL || "",
    usesPassword: password,
  };
}

export function createFirebaseBackend(platform = {}) {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  /* Keep the last timetable on the device, so it still opens without a connection. */
  const transport = platform.forceLongPolling ? { experimentalForceLongPolling: true } : {};
  let db;
  try {
    db = initializeFirestore(app, { ...transport, localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }, databaseId);
  } catch (error) {
    console.warn("Offline copy unavailable", error);
    db = platform.forceLongPolling ? initializeFirestore(app, transport, databaseId) : getFirestore(app, databaseId);
  }
  setPersistence(auth, browserLocalPersistence).catch((error) => console.warn("Sign-in persistence unavailable", error));

  const configRef = doc(db, "portal", "config");
  const accessRef = doc(db, "portal", "access");
  const library = (uid) => collection(db, "users", uid, "timetables");
  const timetable = (uid, id) => doc(db, "users", uid, "timetables", id);
  const versionsOf = (uid, id) => collection(timetable(uid, id), "versions");
  const item = (snapshot) => ({ id: snapshot.id, ...snapshot.data() });

  return {
    kind: "firebase",

    /* ---------- people ---------- */
    onAuth(callback) { return onAuthStateChanged(auth, (user) => callback(publicUser(user))); },
    async signInGoogle() {
      if (platform.googleIdToken) {
        const idToken = await platform.googleIdToken();
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      } else {
        await signInWithPopup(auth, new GoogleAuthProvider());
      }
    },
    async signInPassword(login, password) {
      await signInWithEmailAndPassword(auth, loginToEmail(login), password);
    },
    async signOut() {
      await signOut(auth);
      if (platform.nativeSignOut) await platform.nativeSignOut().catch(() => {});
    },
    async getIdToken() {
      if (!auth.currentUser) throw new Error("Please sign in as an administrator before generating a PDF.");
      return auth.currentUser.getIdToken();
    },
    async changeOwnPassword(currentPassword, nextPassword) {
      const user = auth.currentUser;
      if (!user || !user.email) throw new Error("Please sign in again first.");
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
      await updatePassword(user, nextPassword);
    },
    /* Creates the sign-in for a new administrator without disturbing the person who is signed in. */
    async createAdminLogin(login, password, displayName) {
      const email = loginToEmail(login);
      const secondary = initializeApp(firebaseConfig, `admin-login-${Date.now()}`);
      try {
        const secondaryAuth = getAuth(secondary);
        await setPersistence(secondaryAuth, inMemoryPersistence);
        let credential;
        try {
          credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
        } catch (error) {
          if (error?.code !== "auth/email-already-in-use") throw error;
          // The username existed before (for example it was removed earlier): accept it when the password matches.
          try { credential = await signInWithEmailAndPassword(secondaryAuth, email, password); }
          catch { const taken = new Error("That username is already in use. Choose another username."); taken.code = "portal/login-taken"; throw taken; }
        }
        if (displayName) await updateProfile(credential.user, { displayName }).catch(() => {});
        const uid = credential.user.uid;
        await signOut(secondaryAuth).catch(() => {});
        return { uid, email };
      } finally {
        await deleteApp(secondary).catch(() => {});
      }
    },

    /* ---------- portal documents ---------- */
    watchConfig(callback, onError) {
      return onSnapshot(configRef, (snapshot) => callback(snapshot.exists() ? snapshot.data() : null), onError);
    },
    async getConfig() {
      const snapshot = await getDoc(configRef);
      return snapshot.exists() ? snapshot.data() : null;
    },
    /* mutate(current or null) returns the whole next document. */
    async saveConfig(mutate, who) {
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(configRef);
        const next = mutate(snapshot.exists() ? snapshot.data() : null);
        if (!next) return null;
        transaction.set(configRef, { ...next, updatedAt: serverTimestamp(), updatedBy: who || null });
        return next;
      });
    },
    async getAccess() {
      const snapshot = await getDoc(accessRef);
      return snapshot.exists() ? snapshot.data() : { adminUids: [], admins: {} };
    },
    async saveAccess(mutate, who) {
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(accessRef);
        const next = mutate(snapshot.exists() ? snapshot.data() : { adminUids: [], admins: {} });
        transaction.set(accessRef, { ...next, updatedAt: serverTimestamp(), updatedBy: who || null });
        return next;
      });
    },

    /* ---------- timetables ---------- */
    async getTimetable(uid, id) {
      const snapshot = await getDoc(timetable(uid, id));
      return snapshot.exists() ? item(snapshot) : null;
    },
    watchTimetable(uid, id, callback, onError) {
      return onSnapshot(timetable(uid, id), (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        callback(snapshot.exists() ? item(snapshot) : null);
      }, onError);
    },
    watchLibrary(uid, callback, onError) {
      return onSnapshot(query(library(uid), orderBy("updatedAt", "desc")), (snapshot) => {
        callback(snapshot.docs.map(item));
      }, onError);
    },
    async listLibrary(uid) {
      const snapshot = await getDocs(query(library(uid), orderBy("updatedAt", "desc")));
      return snapshot.docs.map(item);
    },
    async createTimetable(uid, record, version) {
      const parent = doc(library(uid));
      const first = doc(collection(parent, "versions"));
      const batch = writeBatch(db);
      batch.set(parent, { ...record, versionCount: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      batch.set(first, { ...version, versionNumber: 1, createdAt: serverTimestamp() });
      await batch.commit();
      return parent.id;
    },
    /* plan(currentRecord, nextVersion) → { parent, version } where version is null,
       { create: data } for a new history entry or { id, update: data } to extend the entry
       that is still open. Fails with code "portal/conflict" when another device saved first. */
    async saveTimetable(uid, id, expectedVersion, plan) {
      const parent = timetable(uid, id);
      return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(parent);
        if (!snapshot.exists()) { const gone = new Error("That timetable no longer exists."); gone.code = "portal/missing"; throw gone; }
        const currentVersion = Number(snapshot.data().versionCount || 1);
        if (expectedVersion !== null && expectedVersion !== undefined && currentVersion !== expectedVersion) {
          const conflict = new Error("Another device saved a newer version."); conflict.code = "portal/conflict";
          conflict.remote = item(snapshot); throw conflict;
        }
        const nextVersion = currentVersion + 1;
        const step = plan(snapshot.data(), nextVersion);
        transaction.update(parent, { ...step.parent, versionCount: nextVersion, updatedAt: serverTimestamp() });
        let versionId = null;
        if (step.version?.create) {
          const ref = doc(collection(parent, "versions"));
          versionId = ref.id;
          transaction.set(ref, { ...step.version.create, createdAt: serverTimestamp() });
        } else if (step.version?.id) {
          versionId = step.version.id;
          transaction.update(doc(collection(parent, "versions"), versionId), { ...step.version.update, updatedAt: serverTimestamp() });
        }
        return { version: nextVersion, versionId };
      });
    },
    async renameTimetable(uid, id, name) {
      await updateDoc(timetable(uid, id), { name });
    },
    async deleteTimetable(uid, id) {
      const parent = timetable(uid, id);
      for (;;) {
        const snapshot = await getDocs(query(collection(parent, "versions"), limit(300)));
        if (snapshot.empty) break;
        const batch = writeBatch(db);
        snapshot.docs.forEach((entry) => batch.delete(entry.ref));
        await batch.commit();
      }
      await deleteDoc(parent);
    },

    /* ---------- change history ---------- */
    async listVersions(uid, id, { pageSize = 20, after = null } = {}) {
      const parts = [orderBy("createdAt", "desc")];
      if (after) parts.push(startAfter(after));
      parts.push(limit(pageSize));
      const snapshot = await getDocs(query(versionsOf(uid, id), ...parts));
      return { items: snapshot.docs.map(item), cursor: snapshot.docs.length === pageSize ? snapshot.docs[snapshot.docs.length - 1] : null };
    },
    async labelVersion(uid, id, versionId, label, who) {
      await updateDoc(doc(versionsOf(uid, id), versionId), { label, labelledAt: serverTimestamp(), labelledBy: who || null });
    },
  };
}
