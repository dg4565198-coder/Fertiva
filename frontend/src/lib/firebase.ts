import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  Auth
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  Firestore
} from 'firebase/firestore';
import {
  SoilSample,
  Property,
  Plot,
  UserAccount,
  CustomPrescription,
  SavedInterpretation
} from '../types';

export interface FirebaseConfigValues {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const DEFAULT_FIREBASE_CONFIG: FirebaseConfigValues = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyFertivaDefaultPlaceholderKey',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'fertiva-agro.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'fertiva-agro',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'fertiva-agro.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1029384756',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:1029384756:web:abcdef123456'
};

export function getActiveFirebaseConfig(): FirebaseConfigValues {
  const saved = localStorage.getItem('fertiva_firebase_config');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.apiKey === 'string' && parsed.projectId) {
        return parsed;
      }
    } catch {
      // ignora e usa padrão
    }
  }
  return DEFAULT_FIREBASE_CONFIG;
}

export function saveFirebaseConfig(config: FirebaseConfigValues): void {
  localStorage.setItem('fertiva_firebase_config', JSON.stringify(config));
  window.location.reload();
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem('fertiva_firebase_config');
  window.location.reload();
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

try {
  const config = getActiveFirebaseConfig();
  if (config.apiKey && !config.apiKey.includes('Placeholder') && config.projectId) {
    app = getApps().length > 0 ? getApp() : initializeApp(config);
    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (e) {
  console.warn('Firebase inicializado em modo offline/demonstração:', e);
}

export function isFirebaseActive(): boolean {
  return auth !== null && db !== null;
}

export function getFirebaseProjectId(): string | null {
  if (!isFirebaseActive()) return null;
  return getActiveFirebaseConfig().projectId;
}

export function getCurrentFirebaseUid(): string | null {
  return auth?.currentUser?.uid || null;
}

function mapFirebaseUser(fbUser: FirebaseUser, fallbackName?: string, fallbackEmail?: string): UserAccount {
  const email = fbUser.email || fallbackEmail || '';
  return {
    id: fbUser.uid,
    name: fbUser.displayName || fallbackName || email.split('@')[0] || 'Usuário Fertiva',
    email,
    role: email.toLowerCase().includes('guilherme') ? 'admin' : 'produtor',
    tier: 'pro',
    createdAt: new Date().toISOString()
  };
}

// 1. Login com E-mail e Senha
export async function firebaseLoginEmail(email: string, pass: string): Promise<UserAccount | null> {
  if (!auth) {
    throw new Error('Firebase não configurado com credenciais válidas. Usando autenticação local.');
  }
  const userCredential = await signInWithEmailAndPassword(auth, email, pass);
  return mapFirebaseUser(userCredential.user, undefined, email);
}

// 2. Registro com E-mail e Senha
export async function firebaseRegisterEmail(
  name: string,
  email: string,
  pass: string
): Promise<UserAccount | null> {
  if (!auth) {
    throw new Error('Firebase não configurado com credenciais válidas.');
  }
  const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
  const user = mapFirebaseUser(userCredential.user, name, email);

  if (db) {
    try {
      await setDoc(doc(db, 'users', user.id), user, { merge: true });
    } catch (e) {
      console.warn('Erro ao salvar usuário no Firestore:', e);
    }
  }

  return user;
}

// 3. Login com Google Popup
export async function firebaseLoginGoogle(): Promise<UserAccount | null> {
  if (!auth) {
    throw new Error('Firebase não configurado.');
  }
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  const user = mapFirebaseUser(result.user);

  if (db) {
    try {
      await setDoc(doc(db, 'users', user.id), user, { merge: true });
    } catch (e) {
      console.warn('Erro ao salvar perfil Google no Firestore:', e);
    }
  }

  return user;
}

// 4. Logout do Firebase
export async function firebaseLogout(): Promise<void> {
  if (auth) {
    await signOut(auth);
  }
}

// 5. Observador de sessão Firebase (mantém usuário logado ao recarregar)
export function subscribeToAuthState(callback: (user: UserAccount | null) => void): () => void {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, (fbUser) => {
    if (fbUser) callback(mapFirebaseUser(fbUser));
    else callback(null);
  });
}

// 6. Remove campos undefined antes de gravar no Firestore
function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

// 7. Sincronização de Fazenda no Firestore
export async function syncPropertyToFirestore(property: Property, userId?: string): Promise<void> {
  const uid = userId || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(doc(db, 'properties', property.id), stripUndefined({ ...property, userId: uid }), { merge: true });
  } catch (e) {
    console.warn('Erro ao sincronizar fazenda no Firebase:', e);
  }
}

// 8. Sincronização de Talhão no Firestore
export async function syncPlotToFirestore(plot: Plot, userId?: string): Promise<void> {
  const uid = userId || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(doc(db, 'plots', plot.id), stripUndefined({ ...plot, userId: uid }), { merge: true });
  } catch (e) {
    console.warn('Erro ao sincronizar talhão no Firebase:', e);
  }
}

// 9. Sincronização de Laudo de Solo no Firestore
export async function syncSampleToFirestore(sample: SoilSample, userId?: string): Promise<void> {
  const uid = userId || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(doc(db, 'soil_samples', sample.id), stripUndefined({ ...sample, userId: uid }), { merge: true });
  } catch (e) {
    console.warn('Erro ao sincronizar laudo no Firebase:', e);
  }
}

// 10. Sincronização de Adubação Personalizada no Firestore
export async function syncPrescriptionToFirestore(rx: CustomPrescription, userId?: string): Promise<void> {
  const uid = userId || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(doc(db, 'custom_prescriptions', rx.id), stripUndefined({ ...rx, userId: uid }), { merge: true });
  } catch (e) {
    console.warn('Erro ao sincronizar receita personalizada no Firebase:', e);
  }
}

export async function deletePrescriptionFromFirestore(id: string): Promise<void> {
  if (!db || !auth?.currentUser?.uid) return;
  try {
    await deleteDoc(doc(db, 'custom_prescriptions', id));
  } catch (e) {
    console.warn('Erro ao excluir receita personalizada no Firebase:', e);
  }
}

// 11. Sincronização do Histórico de Interpretações no Firestore
export async function syncInterpretationToFirestore(record: SavedInterpretation, userId?: string): Promise<void> {
  const uid = userId || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(doc(db, 'saved_interpretations', record.id), stripUndefined({ ...record, userId: uid }), { merge: true });
  } catch (e) {
    console.warn('Erro ao sincronizar interpretação no Firebase:', e);
  }
}

export async function deleteInterpretationFromFirestore(id: string): Promise<void> {
  if (!db || !auth?.currentUser?.uid) return;
  try {
    await deleteDoc(doc(db, 'saved_interpretations', id));
  } catch (e) {
    console.warn('Erro ao excluir interpretação no Firebase:', e);
  }
}

// 12. Carregamento completo dos dados do usuário a partir do Firestore
export async function fetchAllUserCloudData(userId: string): Promise<{
  properties: Property[];
  plots: Plot[];
  samples: SoilSample[];
  customPrescriptions: CustomPrescription[];
  savedInterpretations: SavedInterpretation[];
}> {
  const empty = {
    properties: [],
    plots: [],
    samples: [],
    customPrescriptions: [],
    savedInterpretations: []
  };
  if (!db || !userId) return empty;

  const fetchCollection = async <T>(name: string): Promise<T[]> => {
    try {
      const q = query(collection(db!, name), where('userId', '==', userId));
      const snap = await getDocs(q);
      const out: T[] = [];
      snap.forEach((d) => out.push(d.data() as T));
      return out;
    } catch (e) {
      console.warn(`Falha ao buscar coleção ${name}:`, e);
      return [];
    }
  };

  const [properties, plots, samples, customPrescriptions, savedInterpretations] = await Promise.all([
    fetchCollection<Property>('properties'),
    fetchCollection<Plot>('plots'),
    fetchCollection<SoilSample>('soil_samples'),
    fetchCollection<CustomPrescription>('custom_prescriptions'),
    fetchCollection<SavedInterpretation>('saved_interpretations')
  ]);

  return {
    properties,
    plots,
    samples,
    customPrescriptions,
    savedInterpretations
  };
}

export async function fetchUserSamplesFromFirestore(userId: string): Promise<SoilSample[]> {
  const data = await fetchAllUserCloudData(userId);
  return data.samples;
}
