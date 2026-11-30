import { initializeApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import config from '../firebase-applet-config.json';

const isNativeCapacitorEnvironment = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
      return true;
    }
    const proto = window.location?.protocol || '';
    if (proto === 'capacitor:' || proto === 'ionic:') {
      return true;
    }
  } catch {
    // Ignore access errors
  }
  return false;
};

const detectPreviewEnvironment = (): boolean => {
  if (typeof window === 'undefined') return true;

  const isNative = isNativeCapacitorEnvironment();
  if (isNative) {
    try {
      if (window.localStorage?.getItem('fleet_cloud_prohibited') === 'true') {
        return true;
      }
    } catch {
      // Ignore storage access errors
    }
    return false;
  }

  try {
    if (window.localStorage?.getItem('fleet_cloud_prohibited') === 'true') {
      return true;
    }
  } catch {
    // Ignore storage access errors
  }

  // Block Vite dev/preview runtime (non-native)
  try {
    if ((import.meta as unknown as { env?: { DEV?: boolean } })?.env?.DEV) {
      return true;
    }
  } catch {
    // Ignore env errors
  }

  const hostname = (window.location?.hostname || '').toLowerCase();
  const previewHostTokens = ['ais-pre', 'ais-dev', 'aistudio', 'idx.google', 'cloudworkstations'];
  if (previewHostTokens.some((token) => hostname.includes(token))) {
    return true;
  }

  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.local')
  ) {
    return true;
  }

  // Embedded iframe previews (e.g. AI Studio preview pane)
  try {
    if (window.self !== window.top) {
      return true;
    }
  } catch {
    return true;
  }

  try {
    const ref = (document.referrer || '').toLowerCase();
    if (ref.includes('aistudio.google.com') || ref.includes('makersuite.google.com')) {
      return true;
    }
  } catch {
    // Ignore referrer errors
  }

  return false;
};

export const isPreview: boolean = detectPreviewEnvironment();
export const isCloudConnectionProhibited: boolean = isPreview;
export const isCloudConnectionAllowed: boolean = !isCloudConnectionProhibited;
export const CLOUD_PROHIBITION_REASON = isCloudConnectionProhibited
  ? 'Proibição ativa: ambiente de preview desconectado da nuvem.'
  : '';

export const assertCloudConnectionAllowed = (operation = 'cloud_operation'): boolean => {
  if (!isCloudConnectionAllowed || isCloudConnectionProhibited || isPreview) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn(`[CloudProhibition] Operação "${operation}" bloqueada: preview desconectado da nuvem.`);
    }
    return false;
  }
  return true;
};

const createProhibitedCloudProxy = <T extends object>(serviceName: string): T => {
  const blockError = () =>
    new Error(`[CloudProhibition] Conexão com ${serviceName} proibida no ambiente de preview.`);
  return new Proxy({} as T, {
    get(_target, prop) {
      if (prop === '__isCloudProhibited') return true;
      if (prop === Symbol.toStringTag) return `Prohibited${serviceName}`;
      throw blockError();
    },
    set() {
      throw blockError();
    },
    apply() {
      throw blockError();
    },
  });
};

export const app: FirebaseApp = isCloudConnectionAllowed
  ? initializeApp({
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      storageBucket: config.storageBucket,
      messagingSenderId: config.messagingSenderId,
      appId: config.appId,
      measurementId: config.measurementId || undefined,
    })
  : createProhibitedCloudProxy<FirebaseApp>('FirebaseApp');

const dbId =
  config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
    ? config.firestoreDatabaseId
    : undefined;

export const db: Firestore = isCloudConnectionAllowed
  ? dbId
    ? getFirestore(app, dbId)
    : getFirestore(app)
  : createProhibitedCloudProxy<Firestore>('Firestore');
