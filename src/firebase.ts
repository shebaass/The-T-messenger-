import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AVATAR_PRESETS, type LinkedProfiles, type PresenceStatus, type UserProfile } from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const REMEMBER_ME_KEY = 'the_t_remember_me';

export function getRememberMePreference(): boolean {
  try {
    const saved = localStorage.getItem(REMEMBER_ME_KEY);
    if (saved === null) return true;
    return saved === 'true';
  } catch {
    return true;
  }
}

export function saveRememberMePreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, String(remember));
  } catch {
    // Ignore storage errors
  }
}

// Startup connectivity check required by Firebase integration
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogleRemember(rememberMe: boolean): Promise<User> {
  saveRememberMePreference(rememberMe);
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutGoogle(): Promise<void> {
  await firebaseSignOut(auth);
}

function sanitizeHexColor(raw: unknown): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#E0BE5D';
}

function sanitizeStatus(raw: unknown): PresenceStatus {
  if (raw === 'busy' || raw === 'away' || raw === 'invisible') return raw;
  return 'available';
}

function cleanLinkedField(raw: string | undefined): string {
  return typeof raw === 'string' ? raw.trim().slice(0, 120) : '';
}

function docToUserProfile(uid: string, data: Record<string, unknown>): Omit<UserProfile, 'activeRoomId'> {
  const linkedProfiles: LinkedProfiles = {};
  if (typeof data.grindr === 'string' && data.grindr.trim()) linkedProfiles.grindr = data.grindr.trim().slice(0, 120);
  if (typeof data.yahoo === 'string' && data.yahoo.trim()) linkedProfiles.yahoo = data.yahoo.trim().slice(0, 120);
  if (typeof data.hotmail === 'string' && data.hotmail.trim()) linkedProfiles.hotmail = data.hotmail.trim().slice(0, 120);
  if (typeof data.youtube === 'string' && data.youtube.trim()) linkedProfiles.youtube = data.youtube.trim().slice(0, 120);

  return {
    id: uid,
    name: (typeof data.name === 'string' && data.name.trim().slice(0, 32)) || 'Member',
    avatar:
      (typeof data.avatar === 'string' && data.avatar.trim().slice(0, 350000)) ||
      AVATAR_PRESETS[0].url,
    status: sanitizeStatus(data.status),
    statusMessage: typeof data.statusMessage === 'string' ? data.statusMessage.slice(0, 120) : '',
    color: sanitizeHexColor(data.color),
    linkedProfiles: Object.keys(linkedProfiles).length > 0 ? linkedProfiles : undefined,
  };
}

export async function loadSavedUserProfile(
  uid: string
): Promise<(Omit<UserProfile, 'activeRoomId'> & { rememberMe: boolean }) | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      ...docToUserProfile(uid, data),
      rememberMe: Boolean(data.rememberMe),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createGoogleUserProfile(params: {
  user: User;
  profile: Omit<UserProfile, 'id' | 'activeRoomId'>;
  rememberMe: boolean;
}): Promise<Omit<UserProfile, 'activeRoomId'>> {
  const { user, profile, rememberMe } = params;
  const uid = user.uid;
  const name = profile.name.trim().slice(0, 32);
  const avatar = (profile.avatar || user.photoURL || AVATAR_PRESETS[0].url).slice(0, 350000);
  const status = sanitizeStatus(profile.status);
  const statusMessage = profile.statusMessage.trim().slice(0, 120);
  const color = sanitizeHexColor(profile.color);
  const grindr = cleanLinkedField(profile.linkedProfiles?.grindr);
  const yahoo = cleanLinkedField(profile.linkedProfiles?.yahoo);
  const hotmail = cleanLinkedField(profile.linkedProfiles?.hotmail);
  const youtube = cleanLinkedField(profile.linkedProfiles?.youtube);

  const profilePayload: Record<string, unknown> = {
    uid,
    name: name.length >= 2 ? name : 'Member',
    avatar,
    status,
    statusMessage,
    color,
    rememberMe,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (grindr) profilePayload.grindr = grindr;
  if (yahoo) profilePayload.yahoo = yahoo;
  if (hotmail) profilePayload.hotmail = hotmail;
  if (youtube) profilePayload.youtube = youtube;

  const privatePayload: Record<string, unknown> = {
    uid,
    email: (user.email || '').slice(0, 254),
    rememberMe,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (user.displayName) privatePayload.displayName = user.displayName.slice(0, 120);
  if (user.photoURL) privatePayload.photoURL = user.photoURL.slice(0, 1000);

  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), profilePayload);
    batch.set(doc(db, 'users', uid, 'private', 'account'), privatePayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return docToUserProfile(uid, profilePayload);
}

export async function updateSavedUserProfile(
  uid: string,
  patch: Partial<
    Pick<UserProfile, 'name' | 'avatar' | 'status' | 'statusMessage' | 'color' | 'linkedProfiles'>
  > & { rememberMe?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    const cleaned = patch.name.trim().slice(0, 32);
    if (cleaned.length >= 2) payload.name = cleaned;
  }
  if (patch.avatar !== undefined) payload.avatar = patch.avatar.trim().slice(0, 350000);
  if (patch.status !== undefined) payload.status = sanitizeStatus(patch.status);
  if (patch.statusMessage !== undefined) payload.statusMessage = patch.statusMessage.trim().slice(0, 120);
  if (patch.color !== undefined) payload.color = sanitizeHexColor(patch.color);
  if (patch.rememberMe !== undefined) payload.rememberMe = Boolean(patch.rememberMe);
  if ('linkedProfiles' in patch) {
    payload.grindr = cleanLinkedField(patch.linkedProfiles?.grindr);
    payload.yahoo = cleanLinkedField(patch.linkedProfiles?.yahoo);
    payload.hotmail = cleanLinkedField(patch.linkedProfiles?.hotmail);
    payload.youtube = cleanLinkedField(patch.linkedProfiles?.youtube);
  }

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
