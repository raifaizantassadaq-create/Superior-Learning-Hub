import type { RealtimeChannel, User } from '@supabase/supabase-js';
import {
  formatSupabaseAuthError,
  getSupabaseClient,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabaseClient';
import type {
  AdminUserRecord,
  CallSignalRecord,
  CallSignalType,
  CampusAnnouncement,
  ChatAttachment,
  ChatMessage,
  CommunityPost,
  FeedbackSubmission,
  LostFoundItem,
  LostFoundStatus,
  PeerContact,
  StudentProfile,
} from '../types';

export const CHAT_ATTACHMENTS_BUCKET = 'chat-attachments';
export const MAX_CHAT_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'text/plain',
]);

const ALLOWED_EXTENSIONS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt']);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE_BODY_REGEX = /^[a-z0-9_]{3,24}$/;

export function isValidUuid(value: string | undefined | null): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

export function normalizeHandleBody(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '_');
}

export function formatAtUsername(raw: string): string {
  const body = normalizeHandleBody(raw);
  return body ? `@${body}` : '';
}

export function isSafeHttpOrBlobUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function formatTimestampLabel(isoString?: string | null): string {
  if (!isoString) {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42703' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

interface ProfileRow {
  id: string;
  username: string;
  full_name?: string | null;
  university?: string | null;
  role?: string | null;
  avatar_url?: string | null;
  major?: string | null;
  year?: string | null;
  bio?: string | null;
  email?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface RawMessageRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  content?: string | null;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: string | null;
  created_at?: string | null;
}

function mapProfileRowToStudent(row: ProfileRow, authUser?: User | null): StudentProfile {
  const email = row.email || authUser?.email || '';
  const username = formatAtUsername(row.username || authUser?.user_metadata?.username || 'student');
  const fullName =
    row.full_name ||
    (typeof authUser?.user_metadata?.full_name === 'string' ? authUser.user_metadata.full_name : '') ||
    username.replace(/^@/, '');
  const university =
    row.university ||
    (typeof authUser?.user_metadata?.university === 'string'
      ? authUser.user_metadata.university
      : '') ||
    'Superior University';
  const role: 'student' | 'admin' = row.role?.toLowerCase() === 'admin' ? 'admin' : 'student';

  return {
    id: row.id,
    fullName,
    username,
    university,
    email,
    major: row.major || university,
    year: row.year || 'Undergraduate',
    bio: row.bio || 'Student on Superior Learning Hub.',
    avatar:
      row.avatar_url ||
      (typeof authUser?.user_metadata?.avatar_url === 'string'
        ? authUser.user_metadata.avatar_url
        : ''),
    role,
    plan: 'Free Student',
    studyHoursWeek: 12,
    quizzesCompleted: 0,
    streakDays: 1,
  };
}

function mapProfileRowToPeer(row: ProfileRow): PeerContact {
  const username = formatAtUsername(row.username);
  return {
    id: row.id,
    fullName: row.full_name || username.replace(/^@/, ''),
    username,
    major: row.major || row.university || 'Superior University',
    year: row.year || 'Student',
    avatar: row.avatar_url || '',
    status: 'Online',
    unreadCount: 0,
    messages: [],
  };
}

function resolveAttachmentType(fileType?: string | null, fileName?: string | null): ChatAttachment['fileType'] {
  const mime = (fileType ?? '').toLowerCase();
  const ext = (fileName ?? '').split('.').pop()?.toLowerCase() ?? '';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
    return 'image';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime === 'text/plain' || ext === 'txt') {
    return 'text';
  }
  return 'file';
}

export function mapRawMessageRow(
  row: RawMessageRow,
  senderUsername: string
): ChatMessage {
  let attachment: ChatAttachment | undefined;
  if (row.file_url && isSafeHttpOrBlobUrl(row.file_url)) {
    const fileType = resolveAttachmentType(row.file_type, row.file_name);
    attachment = {
      id: `att-${row.id}`,
      name: row.file_name || 'Attachment',
      fileType,
      mimeType: row.file_type || undefined,
      size: row.file_size || 'Shared file',
      url: row.file_url,
      previewUrl: fileType === 'image' ? row.file_url : undefined,
    };
  }

  return {
    id: row.id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    senderUsername,
    text: row.content ?? '',
    timestamp: formatTimestampLabel(row.created_at),
    createdAt: row.created_at ?? undefined,
    attachment,
    deliveryStatus: 'sent',
  };
}

// ============================================================================
// 1. AUTHENTICATION & UNIQUE @USERNAME PROFILES (public.profiles)
// ============================================================================

export async function checkUsernameAvailability(
  rawHandle: string
): Promise<{ available: boolean; source: 'supabase' | 'local'; error?: string }> {
  const body = normalizeHandleBody(rawHandle);
  if (!HANDLE_BODY_REGEX.test(body)) {
    return { available: false, source: isSupabaseConfigured ? 'supabase' : 'local' };
  }

  if (!supabase) {
    return { available: true, source: 'local' };
  }

  const atForm = `@${body}`;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username')
    .in('username', [atForm, body])
    .limit(1);

  if (error) {
    return { available: true, source: 'supabase', error: error.message };
  }

  return {
    available: !data || data.length === 0,
    source: 'supabase',
  };
}

export async function upsertUserProfile(params: {
  id: string;
  username: string;
  fullName: string;
  university: string;
  role?: 'student' | 'admin';
  avatarUrl?: string;
}): Promise<ProfileRow> {
  const client = getSupabaseClient();
  const normalized = formatAtUsername(params.username);

  const payload = {
    id: params.id,
    username: normalized,
    full_name: params.fullName.trim(),
    university: params.university.trim() || 'Superior University',
    role: params.role ?? 'student',
    avatar_url: params.avatarUrl ?? '',
  };

  const { data, error, status } = await client
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseAuthError({ ...error, status }, 'Could not save student profile.'));
  }

  return data as ProfileRow;
}

export async function fetchProfileByUserId(user: User): Promise<StudentProfile> {
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!error && data) {
    return mapProfileRowToStudent(data as ProfileRow, user);
  }

  // First login / missing row -> upsert cleanly from auth metadata
  const metaUsername =
    typeof user.user_metadata?.username === 'string' && user.user_metadata.username.trim()
      ? user.user_metadata.username
      : (user.email?.split('@')[0] || `student_${user.id.slice(0, 6)}`).replace(/[^a-zA-Z0-9_]/g, '_');
  const metaFullName =
    typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name
      : metaUsername.replace(/^@/, '');
  const metaUniversity =
    typeof user.user_metadata?.university === 'string' && user.user_metadata.university.trim()
      ? user.user_metadata.university
      : 'Superior University';

  try {
    const upserted = await upsertUserProfile({
      id: user.id,
      username: metaUsername,
      fullName: metaFullName,
      university: metaUniversity,
      role: user.user_metadata?.role === 'admin' ? 'admin' : 'student',
      avatarUrl: typeof user.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '',
    });
    return mapProfileRowToStudent(upserted, user);
  } catch {
    return mapProfileRowToStudent(
      {
        id: user.id,
        username: formatAtUsername(metaUsername),
        full_name: metaFullName,
        university: metaUniversity,
        role: user.user_metadata?.role === 'admin' ? 'admin' : 'student',
        avatar_url: '',
      },
      user
    );
  }
}

export async function signUpStudent(params: {
  email: string;
  password: string;
  fullName: string;
  university: string;
  username: string;
}): Promise<{
  profile: StudentProfile;
  userId: string;
  needsEmailConfirmation: boolean;
}> {
  const client = getSupabaseClient();
  const normalizedUsername = formatAtUsername(params.username);

  const availability = await checkUsernameAvailability(normalizedUsername);
  if (!availability.available) {
    throw new Error(`The username ${normalizedUsername} is already taken. Please choose another.`);
  }

  let signUpData: Awaited<ReturnType<typeof client.auth.signUp>>['data'];
  let signUpError: Awaited<ReturnType<typeof client.auth.signUp>>['error'];
  try {
    const res = await client.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: {
          username: normalizedUsername,
          full_name: params.fullName.trim(),
          university: params.university.trim(),
          role: 'student',
          avatar_url: '',
        },
      },
    });
    signUpData = res.data;
    signUpError = res.error;
  } catch (err) {
    throw new Error(formatSupabaseAuthError(err, 'Registration failed. Please try again.'));
  }

  if (signUpError) {
    throw new Error(formatSupabaseAuthError(signUpError, 'Registration failed. Please try again.'));
  }

  const user = signUpData.user;
  if (!user) {
    throw new Error('Registration did not return a user account. Please try again.');
  }

  let profileRow: ProfileRow | null = null;
  if (signUpData.session) {
    try {
      profileRow = await upsertUserProfile({
        id: user.id,
        username: normalizedUsername,
        fullName: params.fullName,
        university: params.university,
        role: 'student',
        avatarUrl: '',
      });
    } catch {
      // RLS may defer profile upsert until email is confirmed; auth metadata carries fields
    }
  }

  const profile = mapProfileRowToStudent(
    profileRow ?? {
      id: user.id,
      username: normalizedUsername,
      full_name: params.fullName.trim(),
      university: params.university.trim(),
      role: 'student',
      avatar_url: '',
      email: params.email.trim(),
    },
    user
  );

  return {
    profile,
    userId: user.id,
    needsEmailConfirmation: !signUpData.session,
  };
}

export async function signInStudent(params: {
  email: string;
  password: string;
}): Promise<{ profile: StudentProfile; userId: string }> {
  const client = getSupabaseClient();

  let signInData: Awaited<ReturnType<typeof client.auth.signInWithPassword>>['data'];
  let signInError: Awaited<ReturnType<typeof client.auth.signInWithPassword>>['error'];
  try {
    const res = await client.auth.signInWithPassword({
      email: params.email.trim(),
      password: params.password,
    });
    signInData = res.data;
    signInError = res.error;
  } catch (err) {
    throw new Error(formatSupabaseAuthError(err, 'Unable to sign in right now.'));
  }

  if (signInError) {
    throw new Error(formatSupabaseAuthError(signInError, 'Unable to sign in right now.'));
  }
  if (!signInData.user) {
    throw new Error('Login failed to establish a session.');
  }

  const profile = await fetchProfileByUserId(signInData.user);
  return { profile, userId: signInData.user.id };
}

export async function signOutStudent(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function updateProfileInSupabase(
  userId: string,
  patch: Partial<StudentProfile>
): Promise<void> {
  if (!supabase || !isValidUuid(userId)) return;
  const payload: Record<string, unknown> = {};
  if (patch.fullName !== undefined) payload.full_name = patch.fullName;
  if (patch.university !== undefined) payload.university = patch.university;
  if (patch.avatar !== undefined) payload.avatar_url = patch.avatar;
  if (patch.bio !== undefined) payload.bio = patch.bio;
  if (Object.keys(payload).length === 0) return;

  const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (error && !isMissingTableError(error)) {
    // Retry with core columns only in case optional bio column doesn't exist
    const corePayload: Record<string, unknown> = {};
    if (patch.fullName !== undefined) corePayload.full_name = patch.fullName;
    if (patch.university !== undefined) corePayload.university = patch.university;
    if (patch.avatar !== undefined) corePayload.avatar_url = patch.avatar;
    if (Object.keys(corePayload).length > 0) {
      await supabase.from('profiles').update(corePayload).eq('id', userId);
    }
  }
}

const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_OUTPUT_SIZE = 256;

async function compressAvatarImage(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not read the selected image file.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_OUTPUT_SIZE;
    canvas.height = AVATAR_OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Could not prepare avatar image for upload.'));
        },
        'image/jpeg',
        0.84
      );
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProfileAvatarToSupabase(
  userId: string | undefined,
  file: File
): Promise<{ avatarUrl: string; storedInBucket: boolean }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Profile photo must be smaller than 5 MB.');
  }

  const { blob, dataUrl } = await compressAvatarImage(file);
  let avatarUrl = dataUrl;
  let storedInBucket = false;

  if (supabase && userId && isValidUuid(userId)) {
    const storagePath = `avatars/${userId}-${Date.now()}.jpg`;
    try {
      const { error: uploadError } = await supabase.storage
        .from(CHAT_ATTACHMENTS_BUCKET)
        .upload(storagePath, blob, {
          cacheControl: '3600',
          upsert: true,
          contentType: 'image/jpeg',
        });

      if (!uploadError) {
        const { data: urlData } = supabase.storage
          .from(CHAT_ATTACHMENTS_BUCKET)
          .getPublicUrl(storagePath);
        if (urlData?.publicUrl) {
          avatarUrl = urlData.publicUrl;
          storedInBucket = true;
        }
      }
    } catch {
      // Fall back cleanly to compressed data URL
    }

    await updateProfileInSupabase(userId, { avatar: avatarUrl });
    try {
      await supabase.auth.updateUser({
        data: { avatar_url: avatarUrl },
      });
    } catch {
      // Best-effort metadata sync
    }
  }

  return { avatarUrl, storedInBucket };
}

// ============================================================================
// 2. + ADD CONTACT BY @USERNAME & REALTIME 1-ON-1 CHAT (public.messages)
// ============================================================================

function getContactsStorageKey(userId: string): string {
  return `slh_added_contacts_${userId}`;
}

export function readStoredContactIds(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(getContactsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export async function persistAddedContact(userId: string, peerId: string): Promise<void> {
  const existing = readStoredContactIds(userId);
  if (!existing.includes(peerId)) {
    try {
      window.localStorage.setItem(
        getContactsStorageKey(userId),
        JSON.stringify([peerId, ...existing])
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  // Also persist in optional `public.contacts` table if created in user's Supabase project
  if (supabase && isValidUuid(userId) && isValidUuid(peerId)) {
    const { error } = await supabase
      .from('contacts')
      .upsert(
        { user_id: userId, contact_id: peerId },
        { onConflict: 'user_id,contact_id' }
      );
    if (error && !isMissingTableError(error)) {
      // Non-fatal: localStorage + messages history still preserve contact
    }
  }
}

export async function lookupProfileByUsername(rawUsername: string): Promise<PeerContact | null> {
  const client = getSupabaseClient();
  const body = normalizeHandleBody(rawUsername);
  if (!HANDLE_BODY_REGEX.test(body)) {
    return null;
  }

  const atForm = `@${body}`;
  const { data, error, status } = await client
    .from('profiles')
    .select('*')
    .in('username', [atForm, body])
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseAuthError({ ...error, status }, 'Could not look up that @username.'));
  }
  if (!data) return null;

  return mapProfileRowToPeer(data as ProfileRow);
}

export async function fetchProfilePeerById(peerId: string): Promise<PeerContact | null> {
  if (!supabase || !isValidUuid(peerId)) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', peerId)
    .maybeSingle();

  if (error || !data) return null;
  return mapProfileRowToPeer(data as ProfileRow);
}

export async function loadAddedContactsAndHistory(
  userId: string,
  currentUsername: string
): Promise<PeerContact[]> {
  if (!supabase || !isValidUuid(userId)) return [];

  // 1. Collect persisted contact IDs from localStorage + optional public.contacts table
  const contactIdSet = new Set<string>(readStoredContactIds(userId).filter(isValidUuid));

  const { data: dbContacts, error: contactsErr } = await supabase
    .from('contacts')
    .select('contact_id')
    .eq('user_id', userId);
  if (!contactsErr && Array.isArray(dbContacts)) {
    for (const row of dbContacts) {
      const cid = (row as { contact_id?: string }).contact_id;
      if (isValidUuid(cid) && cid !== userId) {
        contactIdSet.add(cid);
      }
    }
  }

  // 2. Load all 1-on-1 messages involving this user from public.messages
  const { data: messageRows, error: msgError } = await supabase
    .from('messages')
    .select('*')
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order('created_at', { ascending: true });

  const safeMessages: RawMessageRow[] =
    !msgError && Array.isArray(messageRows) ? (messageRows as RawMessageRow[]) : [];

  for (const m of safeMessages) {
    if (m.sender_id && m.sender_id !== userId && isValidUuid(m.sender_id)) {
      contactIdSet.add(m.sender_id);
    }
    if (m.receiver_id && m.receiver_id !== userId && isValidUuid(m.receiver_id)) {
      contactIdSet.add(m.receiver_id);
    }
  }

  const allContactIds = Array.from(contactIdSet);
  if (allContactIds.length === 0) return [];

  // Persist merged IDs locally so added list stays in sync
  try {
    window.localStorage.setItem(getContactsStorageKey(userId), JSON.stringify(allContactIds));
  } catch {
    // ignore
  }

  // 3. Fetch profiles for all added / messaged peers
  const { data: profileRows, error: profError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', allContactIds);

  if (profError || !Array.isArray(profileRows)) {
    return [];
  }

  const peersMap = new Map<string, PeerContact>();
  for (const row of profileRows as ProfileRow[]) {
    if (row.id === userId) continue;
    peersMap.set(row.id, mapProfileRowToPeer(row));
  }

  // 4. Bucket messages into each peer's thread
  for (const row of safeMessages) {
    const peerId = row.sender_id === userId ? row.receiver_id : row.sender_id;
    const peer = peersMap.get(peerId);
    if (!peer) continue;
    const senderUsername = row.sender_id === userId ? currentUsername : peer.username;
    peer.messages.push(mapRawMessageRow(row, senderUsername));
  }

  // Sort contacts by most recent message timestamp (newest first), keeping newly added contacts on top
  return Array.from(peersMap.values()).sort((a, b) => {
    const aLast = a.messages[a.messages.length - 1]?.createdAt;
    const bLast = b.messages[b.messages.length - 1]?.createdAt;
    if (!aLast && !bLast) return 0;
    if (!aLast) return -1;
    if (!bLast) return 1;
    return new Date(bLast).getTime() - new Date(aLast).getTime();
  });
}

// ============================================================================
// 3. 50MB CHAT FILE SHARING (chat-attachments Storage Bucket)
// ============================================================================

export function validateChatAttachmentFile(file: File): string | null {
  if (file.size > MAX_CHAT_FILE_BYTES) {
    return `File exceeds the 50MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mime = file.type.toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(mime)) {
    return 'Unsupported file type. Allowed formats: PDF, PNG, JPG, GIF, WEBP, or TXT.';
  }
  return null;
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function uploadChatAttachmentToSupabase(
  userId: string,
  file: File
): Promise<ChatAttachment> {
  const validationError = validateChatAttachmentFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const client = getSupabaseClient();
  const safeName = file.name
    .replace(/[/\\]+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  const storagePath = `${userId}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await client.storage
    .from(CHAT_ATTACHMENTS_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    });

  if (uploadError) {
    throw new Error(
      formatSupabaseAuthError(
        uploadError,
        'Upload failed. Ensure the "chat-attachments" bucket exists and permits authenticated uploads.'
      )
    );
  }

  const { data: urlData } = client.storage
    .from(CHAT_ATTACHMENTS_BUCKET)
    .getPublicUrl(storagePath);

  const publicUrl = urlData?.publicUrl ?? '';
  const fileType = resolveAttachmentType(file.type, file.name);

  return {
    id: `att-${Date.now()}`,
    name: file.name,
    fileType,
    mimeType: file.type || undefined,
    size: formatFileSizeLabel(file.size),
    url: publicUrl,
    previewUrl: fileType === 'image' ? publicUrl : undefined,
  };
}

export async function sendMessageToSupabase(params: {
  senderId: string;
  receiverId: string;
  senderUsername: string;
  text: string;
  attachment?: ChatAttachment;
}): Promise<ChatMessage> {
  const client = getSupabaseClient();

  const insertPayload: Record<string, unknown> = {
    sender_id: params.senderId,
    receiver_id: params.receiverId,
    content: params.text,
    file_url: params.attachment?.url ?? null,
    file_name: params.attachment?.name ?? null,
    file_type: params.attachment?.mimeType ?? params.attachment?.fileType ?? null,
  };

  const { data, error, status } = await client
    .from('messages')
    .insert(insertPayload)
    .select('*')
    .single();

  if (error) {
    throw new Error(formatSupabaseAuthError({ ...error, status }, 'Could not send message.'));
  }

  await persistAddedContact(params.senderId, params.receiverId);
  return mapRawMessageRow(data as RawMessageRow, params.senderUsername);
}

export function buildConversationRoomId(userA: string, userB: string): string {
  return [userA, userB].sort().join('_');
}

export interface BroadcastChatPayload {
  id: string;
  clientTempId?: string;
  sender_id: string;
  receiver_id: string;
  sender_username: string;
  content: string;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
  file_size?: string | null;
  created_at: string;
}

const activeChatRoomChannels = new Map<string, RealtimeChannel>();

function waitForChannelSubscribed(channel: RealtimeChannel, timeoutMs = 4500): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        finish(true);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        finish(false);
      }
    });
  });
}

export function subscribeToConversationRoom(
  chatId: string,
  onMessage: (payload: BroadcastChatPayload) => void
): () => void {
  if (!supabase || !chatId) {
    return () => {};
  }

  const client = supabase;
  const channelName = `room:${chatId}`;

  const existing = activeChatRoomChannels.get(channelName);
  if (existing) {
    void client.removeChannel(existing);
    activeChatRoomChannels.delete(channelName);
  }

  const channel = client.channel(channelName, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  channel.on('broadcast', { event: 'new-message' }, (envelope) => {
    const data = envelope?.payload as BroadcastChatPayload | undefined;
    if (data && data.sender_id && data.receiver_id) {
      onMessage(data);
    }
  });

  channel.subscribe();
  activeChatRoomChannels.set(channelName, channel);

  return () => {
    if (activeChatRoomChannels.get(channelName) === channel) {
      activeChatRoomChannels.delete(channelName);
    }
    void client.removeChannel(channel);
  };
}

export async function broadcastConversationMessage(
  chatId: string,
  payload: BroadcastChatPayload
): Promise<void> {
  if (!supabase || !chatId) return;

  const client = supabase;
  const channelName = `room:${chatId}`;
  const existing = activeChatRoomChannels.get(channelName);

  if (existing) {
    await existing.send({
      type: 'broadcast',
      event: 'new-message',
      payload,
    });
    return;
  }

  // Fallback ephemeral channel if sender hasn't mounted the room listener yet
  const tempChannel = client.channel(channelName, {
    config: { broadcast: { self: false, ack: false } },
  });
  try {
    const ok = await waitForChannelSubscribed(tempChannel, 3500);
    if (ok) {
      await tempChannel.send({
        type: 'broadcast',
        event: 'new-message',
        payload,
      });
    }
  } finally {
    void client.removeChannel(tempChannel);
  }
}

export function subscribeToUserMessages(
  userId: string,
  onInsert: (row: RawMessageRow) => void
): () => void {
  if (!supabase || !isValidUuid(userId)) {
    return () => {};
  }

  const client = supabase;
  const channel = client
    .channel(`messages-realtime-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new) {
          onInsert(payload.new as RawMessageRow);
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `sender_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new) {
          onInsert(payload.new as RawMessageRow);
        }
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 4. LIVE WEBRTC CALL SIGNALING (Supabase Realtime Broadcast Channels)
//    - Personal ring inbox: `calls:<targetUserId>`
//    - Active call room:    `call-session:<callId>`
// ============================================================================

export type WebRTCBroadcastEvent =
  | 'call-invite'
  | 'call-accept'
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'call-end';

export interface WebRTCBroadcastPayload {
  callId: string;
  senderId: string;
  targetId: string;
  callType: 'audio' | 'video';
  senderName?: string;
  senderUsername?: string;
  senderAvatar?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  reason?: 'declined' | 'ended' | 'busy';
}

export function subscribeToUserCallInbox(
  userId: string,
  onEvent: (event: WebRTCBroadcastEvent, payload: WebRTCBroadcastPayload) => void
): () => void {
  if (!supabase || !isValidUuid(userId)) {
    return () => {};
  }

  const client = supabase;
  const channel = client.channel(`calls:${userId}`, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  const events: WebRTCBroadcastEvent[] = ['call-invite', 'call-accept', 'call-end'];
  for (const eventName of events) {
    channel.on('broadcast', { event: eventName }, (envelope) => {
      const data = envelope?.payload as WebRTCBroadcastPayload | undefined;
      if (data && data.callId && data.senderId) {
        onEvent(eventName, data);
      }
    });
  }

  channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export async function sendUserCallInboxSignal(
  targetUserId: string,
  event: WebRTCBroadcastEvent,
  payload: WebRTCBroadcastPayload
): Promise<void> {
  if (!supabase || !isValidUuid(targetUserId)) return;

  const client = supabase;
  const channel = client.channel(`calls:${targetUserId}`, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  try {
    const subscribed = await waitForChannelSubscribed(channel, 4500);
    if (subscribed) {
      await channel.send({
        type: 'broadcast',
        event,
        payload,
      });
    }
  } finally {
    // Allow socket frame flush before removing ephemeral target inbox channel
    window.setTimeout(() => {
      void client.removeChannel(channel);
    }, 350);
  }
}

export interface CallSessionChannelHandle {
  callId: string;
  send: (event: WebRTCBroadcastEvent, payload: WebRTCBroadcastPayload) => Promise<void>;
  close: () => void;
}

export async function joinCallSessionChannel(
  callId: string,
  onEvent: (event: WebRTCBroadcastEvent, payload: WebRTCBroadcastPayload) => void
): Promise<CallSessionChannelHandle | null> {
  if (!supabase || !callId) return null;

  const client = supabase;
  const channel = client.channel(`call-session:${callId}`, {
    config: {
      broadcast: {
        self: false,
        ack: false,
      },
    },
  });

  const events: WebRTCBroadcastEvent[] = [
    'call-accept',
    'offer',
    'answer',
    'ice-candidate',
    'call-end',
  ];

  for (const eventName of events) {
    channel.on('broadcast', { event: eventName }, (envelope) => {
      const data = envelope?.payload as WebRTCBroadcastPayload | undefined;
      if (data && data.callId === callId) {
        onEvent(eventName, data);
      }
    });
  }

  await waitForChannelSubscribed(channel, 5000);

  return {
    callId,
    send: async (event, payload) => {
      await channel.send({
        type: 'broadcast',
        event,
        payload,
      });
    },
    close: () => {
      void client.removeChannel(channel);
    },
  };
}

export async function sendCallSignalToSupabase(params: {
  callerId: string;
  calleeId: string;
  callType: 'audio' | 'video';
  signalType: CallSignalType;
  payload?: Record<string, unknown> | null;
}): Promise<void> {
  if (!supabase || !isValidUuid(params.callerId) || !isValidUuid(params.calleeId)) {
    return;
  }

  const { error } = await supabase.from('call_signals').insert({
    caller_id: params.callerId,
    callee_id: params.calleeId,
    call_type: params.callType,
    signal_type: params.signalType,
    payload: params.payload ?? {},
  });

  if (error && !isMissingTableError(error)) {
    throw new Error(error.message || 'Call signaling failed.');
  }
}

export function subscribeToIncomingCallSignals(
  userId: string,
  onSignal: (signal: CallSignalRecord) => void
): () => void {
  if (!supabase || !isValidUuid(userId)) {
    return () => {};
  }

  const client = supabase;
  const channel = client
    .channel(`call-signals-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'call_signals',
        filter: `callee_id=eq.${userId}`,
      },
      (payload) => {
        if (payload.new) {
          onSignal(payload.new as CallSignalRecord);
        }
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

// ============================================================================
// 5. COMMUNITY, LOST & FOUND, FEEDBACK & ADMIN (Graceful Optional-Table Sync)
// ============================================================================

export async function fetchCommunityPostsFromSupabase(): Promise<CommunityPost[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('community_posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    if (isMissingTableError(error)) return null;
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) return null;

  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id ?? `post-${Date.now()}`),
    title: String(row.title ?? ''),
    body: String(row.body ?? row.content ?? ''),
    subject: String(row.subject ?? 'General'),
    authorName: String(row.author_name ?? 'Student'),
    authorUsername: formatAtUsername(String(row.author_username ?? 'student')),
    authorAvatar: String(row.author_avatar ?? ''),
    createdAt: formatTimestampLabel(row.created_at as string | null),
    upvotes: Number(row.upvotes ?? 0),
    upvotedByMe: false,
    replies: Array.isArray(row.replies) ? (row.replies as CommunityPost['replies']) : [],
    flagged: Boolean(row.flagged),
    flagReason: row.flag_reason ? String(row.flag_reason) : undefined,
  }));
}

export async function createCommunityPostInSupabase(
  post: CommunityPost,
  authorId?: string
): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('community_posts')
    .insert({
      title: post.title,
      body: post.body,
      subject: post.subject,
      author_id: isValidUuid(authorId) ? authorId : null,
      author_name: post.authorName,
      author_username: post.authorUsername,
      author_avatar: post.authorAvatar,
      upvotes: post.upvotes,
      replies: post.replies,
      flagged: false,
    })
    .select('id')
    .maybeSingle();

  if (error) return null;
  return data?.id ? String(data.id) : null;
}

export async function updateCommunityPostInSupabase(
  postId: string,
  patch: Record<string, unknown>
): Promise<void> {
  if (!supabase || !isValidUuid(postId)) return;
  await supabase.from('community_posts').update(patch).eq('id', postId);
}

export async function deleteCommunityPostInSupabase(postId: string): Promise<void> {
  if (!supabase || !isValidUuid(postId)) return;
  await supabase.from('community_posts').delete().eq('id', postId);
}

export async function fetchLostFoundFromSupabase(): Promise<LostFoundItem[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('lost_found_items')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error || !Array.isArray(data) || data.length === 0) return null;

  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id ?? `lf-${Date.now()}`),
    title: String(row.title ?? ''),
    status: (['Lost', 'Found', 'Claimed'].includes(String(row.status))
      ? String(row.status)
      : 'Lost') as LostFoundStatus,
    location: String(row.location ?? 'Campus'),
    reportedAt: formatTimestampLabel(row.created_at as string | null),
    reporterName: String(row.reporter_name ?? 'Student'),
    reporterUsername: formatAtUsername(String(row.reporter_username ?? 'student')),
    description: String(row.description ?? ''),
  }));
}

export async function createLostFoundInSupabase(
  item: Omit<LostFoundItem, 'id' | 'reportedAt'>,
  reporterId?: string
): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('lost_found_items')
    .insert({
      title: item.title,
      status: item.status,
      location: item.location,
      reporter_id: isValidUuid(reporterId) ? reporterId : null,
      reporter_name: item.reporterName,
      reporter_username: item.reporterUsername,
      description: item.description,
    })
    .select('id')
    .maybeSingle();

  if (error) return null;
  return data?.id ? String(data.id) : null;
}

export async function updateLostFoundStatusInSupabase(
  itemId: string,
  status: LostFoundStatus
): Promise<void> {
  if (!supabase || !isValidUuid(itemId)) return;
  await supabase.from('lost_found_items').update({ status }).eq('id', itemId);
}

export async function fetchFeedbackFromSupabase(): Promise<FeedbackSubmission[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('feedback')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error || !Array.isArray(data) || data.length === 0) return null;

  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id ?? `fb-${Date.now()}`),
    senderName: String(row.sender_name ?? 'Student'),
    senderUsername: String(row.sender_username ?? '@student'),
    category: (row.category as FeedbackSubmission['category']) || 'General',
    subject: String(row.subject ?? ''),
    message: String(row.message ?? ''),
    rating: Number(row.rating ?? 5),
    createdAt: formatTimestampLabel(row.created_at as string | null),
    status: row.status === 'Resolved' ? 'Resolved' : 'Open',
  }));
}

export async function createFeedbackInSupabase(
  item: Omit<FeedbackSubmission, 'id' | 'createdAt'>,
  userId?: string
): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('feedback')
    .insert({
      user_id: isValidUuid(userId) ? userId : null,
      sender_name: item.senderName,
      sender_username: item.senderUsername,
      category: item.category,
      subject: item.subject,
      message: item.message,
      rating: item.rating,
      status: item.status,
    })
    .select('id')
    .maybeSingle();

  if (error) return null;
  return data?.id ? String(data.id) : null;
}

export async function updateFeedbackStatusInSupabase(
  feedbackId: string,
  status: 'Open' | 'Resolved'
): Promise<void> {
  if (!supabase || !isValidUuid(feedbackId)) return;
  await supabase.from('feedback').update({ status }).eq('id', feedbackId);
}

export async function fetchAdminUsersFromSupabase(): Promise<AdminUserRecord[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error || !Array.isArray(data) || data.length === 0) return null;

  return (data as ProfileRow[]).map((row) => ({
    id: row.id,
    fullName: row.full_name || formatAtUsername(row.username).replace(/^@/, ''),
    username: formatAtUsername(row.username),
    university: row.university || 'Superior University',
    email: row.email || 'Verified via Supabase Auth',
    major: row.major || row.university || 'Undergraduate',
    role: row.role?.toLowerCase() === 'admin' ? 'Admin' : 'Student',
    status: row.status === 'Suspended' ? 'Suspended' : 'Active',
    joinedAt: formatTimestampLabel(row.created_at),
  }));
}

export async function updateAdminUserStatusInSupabase(
  targetUserId: string,
  status: 'Active' | 'Suspended'
): Promise<void> {
  if (!supabase || !isValidUuid(targetUserId)) return;
  await supabase.from('profiles').update({ status }).eq('id', targetUserId);
}

// ============================================================================
// 6. CAMPUS ANNOUNCEMENTS (public.announcements + Realtime Sync + RLS Checks)
// ============================================================================

const ANNOUNCEMENTS_BROADCAST_CHANNEL = 'campus:announcements';
let announcementsChannel: RealtimeChannel | null = null;

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes('column');
}

function isAnnouncementsTableMissing(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('relation "public.announcements" does not exist') ||
    msg.includes('relation "announcements" does not exist') ||
    msg.includes('could not find the table')
  );
}

function isPermissionDeniedError(
  error: { code?: string; message?: string; status?: number } | null | undefined
): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42501' ||
    error.status === 401 ||
    error.status === 403 ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('not allowed')
  );
}

function normalizeAnnouncementCategory(raw: unknown): CampusAnnouncement['category'] {
  if (raw === 'Exam Update' || raw === 'Campus Event') return raw;
  return 'General Notice';
}

function mapAnnouncementRow(row: Record<string, unknown>): CampusAnnouncement {
  return {
    id: String(row.id ?? `notice-${Date.now()}`),
    title: String(row.title ?? 'Campus Announcement'),
    message: String(row.message ?? row.content ?? row.body ?? ''),
    category: normalizeAnnouncementCategory(row.category),
    authorUsername: formatAtUsername(String(row.author_username ?? row.posted_by ?? 'faizan00')),
    updatedAt: formatTimestampLabel((row.updated_at ?? row.created_at) as string | null),
  };
}

export async function ensureAdminRoleInSupabaseProfile(userId?: string): Promise<void> {
  if (!supabase || !isValidUuid(userId)) return;
  try {
    await supabase.from('profiles').update({ role: 'admin' }).eq('id', userId);
  } catch {
    // Best-effort sync for RLS policies that inspect profiles.role = 'admin'
  }
}

export async function fetchAnnouncementsFromSupabase(): Promise<CampusAnnouncement[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    if (isAnnouncementsTableMissing(error)) return null;
    return null;
  }
  if (!Array.isArray(data)) return null;
  return data.map((row) => mapAnnouncementRow(row as Record<string, unknown>));
}

async function broadcastAnnouncementEvent(
  event: 'announcement-created' | 'announcement-deleted',
  payload: Record<string, unknown>
): Promise<void> {
  if (!supabase) return;
  try {
    if (announcementsChannel) {
      await announcementsChannel.send({
        type: 'broadcast',
        event,
        payload,
      });
      return;
    }
    const tempChannel = supabase.channel(ANNOUNCEMENTS_BROADCAST_CHANNEL, {
      config: { broadcast: { self: false, ack: false } },
    });
    const ok = await waitForChannelSubscribed(tempChannel, 2500);
    if (ok) {
      await tempChannel.send({
        type: 'broadcast',
        event,
        payload,
      });
    }
    void supabase.removeChannel(tempChannel);
  } catch {
    // Non-fatal broadcast error
  }
}

export async function createAnnouncementInSupabase(
  payload: Omit<CampusAnnouncement, 'id' | 'authorUsername' | 'updatedAt'>,
  author: { id?: string; username: string }
): Promise<{ announcement: CampusAnnouncement; persistedToDb: boolean }> {
  const localFallback: CampusAnnouncement = {
    id: `notice-${Date.now()}`,
    title: payload.title,
    message: payload.message,
    category: payload.category,
    authorUsername: formatAtUsername(author.username),
    updatedAt: formatTimestampLabel(new Date().toISOString()),
  };

  if (!supabase) {
    return { announcement: localFallback, persistedToDb: false };
  }

  await ensureAdminRoleInSupabaseProfile(author.id);

  const fullInsert: Record<string, unknown> = {
    title: payload.title,
    message: payload.message,
    category: payload.category,
    author_username: formatAtUsername(author.username),
    ...(isValidUuid(author.id) ? { author_id: author.id } : {}),
  };

  let result = await supabase.from('announcements').insert(fullInsert).select('*').single();

  // Retry with minimal columns if optional columns don't exist in user's table
  if (result.error && isMissingColumnError(result.error)) {
    result = await supabase
      .from('announcements')
      .insert({
        title: payload.title,
        message: payload.message,
      })
      .select('*')
      .single();

    if (result.error && isMissingColumnError(result.error)) {
      result = await supabase
        .from('announcements')
        .insert({
          title: payload.title,
          content: payload.message,
        })
        .select('*')
        .single();
    }
  }

  if (result.error) {
    if (isAnnouncementsTableMissing(result.error)) {
      await broadcastAnnouncementEvent('announcement-created', { announcement: localFallback });
      return { announcement: localFallback, persistedToDb: false };
    }
    if (isPermissionDeniedError(result.error)) {
      throw new Error(
        `Permission denied by Supabase RLS while publishing to "announcements": ${result.error.message}. Run supabase/announcements_rls.sql in Supabase SQL Editor to grant admin INSERT/DELETE access.`
      );
    }
    throw new Error(
      formatSupabaseAuthError(result.error, 'Could not publish announcement to Supabase.')
    );
  }

  const created = mapAnnouncementRow(result.data as Record<string, unknown>);
  // Preserve UI category/author if DB table omitted optional columns
  const merged: CampusAnnouncement = {
    ...created,
    category: payload.category,
    authorUsername: formatAtUsername(author.username),
  };

  await broadcastAnnouncementEvent('announcement-created', { announcement: merged });
  return { announcement: merged, persistedToDb: true };
}

export async function deleteAnnouncementFromSupabase(
  announcementId: string,
  adminUserId?: string
): Promise<{ deletedFromDb: boolean }> {
  const isLocalOnlyId = announcementId.startsWith('notice-');

  if (!supabase || isLocalOnlyId) {
    await broadcastAnnouncementEvent('announcement-deleted', { id: announcementId });
    return { deletedFromDb: false };
  }

  await ensureAdminRoleInSupabaseProfile(adminUserId);

  const { data, error, status } = await supabase
    .from('announcements')
    .delete()
    .eq('id', announcementId)
    .select('id');

  if (error) {
    if (isAnnouncementsTableMissing(error)) {
      await broadcastAnnouncementEvent('announcement-deleted', { id: announcementId });
      return { deletedFromDb: false };
    }
    if (isPermissionDeniedError({ ...error, status })) {
      throw new Error(
        `Permission denied by Supabase RLS while deleting from "announcements": ${error.message}. Apply the admin DELETE policy in supabase/announcements_rls.sql.`
      );
    }
    throw new Error(
      formatSupabaseAuthError({ ...error, status }, 'Could not delete announcement from Supabase.')
    );
  }

  // Catch silent RLS block where DELETE returns 200 OK with 0 rows deleted
  if (!data || data.length === 0) {
    const { data: stillExists } = await supabase
      .from('announcements')
      .select('id')
      .eq('id', announcementId)
      .maybeSingle();

    if (stillExists) {
      throw new Error(
        'Delete was blocked by Supabase Row-Level Security (RLS) on the "announcements" table (0 rows deleted). Ensure your admin DELETE RLS policy is applied in Supabase.'
      );
    }
  }

  await broadcastAnnouncementEvent('announcement-deleted', { id: announcementId });
  return { deletedFromDb: true };
}

export function subscribeToAnnouncementsRealtime(handlers: {
  onCreated: (announcement: CampusAnnouncement) => void;
  onDeleted: (announcementId: string) => void;
  onRefreshRequested: () => void;
}): () => void {
  if (!supabase) return () => {};

  const client = supabase;
  const channel = client
    .channel(ANNOUNCEMENTS_BROADCAST_CHANNEL, {
      config: { broadcast: { self: false, ack: false } },
    })
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'announcements',
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          handlers.onCreated(mapAnnouncementRow(payload.new as Record<string, unknown>));
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'announcements',
      },
      () => {
        handlers.onRefreshRequested();
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'DELETE',
        schema: 'public',
        table: 'announcements',
      },
      (payload) => {
        const oldRow = payload.old as Record<string, unknown> | undefined;
        if (oldRow?.id) {
          handlers.onDeleted(String(oldRow.id));
        } else {
          handlers.onRefreshRequested();
        }
      }
    )
    .on('broadcast', { event: 'announcement-created' }, (msg) => {
      const created = msg.payload?.announcement as CampusAnnouncement | undefined;
      if (created?.id) {
        handlers.onCreated(created);
      } else {
        handlers.onRefreshRequested();
      }
    })
    .on('broadcast', { event: 'announcement-deleted' }, (msg) => {
      const deletedId = msg.payload?.id;
      if (typeof deletedId === 'string' && deletedId) {
        handlers.onDeleted(deletedId);
      } else {
        handlers.onRefreshRequested();
      }
    })
    .subscribe();

  announcementsChannel = channel;

  return () => {
    if (announcementsChannel === channel) {
      announcementsChannel = null;
    }
    void client.removeChannel(channel);
  };
}
