const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_PREFIX = 'SLH';
const HOSTED_ROOMS_STORAGE_KEY = 'slh_hosted_meet_codes_v1';

function readHostedCodes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HOSTED_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function markRoomHostedByMe(roomCode: string): void {
  const normalized = normalizeMeetingCode(roomCode);
  if (!normalized || typeof window === 'undefined') return;
  try {
    const existing = readHostedCodes().filter((code) => code !== normalized);
    const next = [normalized, ...existing].slice(0, 25);
    window.localStorage.setItem(HOSTED_ROOMS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function isRoomHostedByMe(roomCode: string): boolean {
  const normalized = normalizeMeetingCode(roomCode);
  if (!normalized) return false;
  return readHostedCodes().includes(normalized);
}

export function generateMeetingCode(): string {
  let suffix = '';
  const cryptoObj = typeof window !== 'undefined' ? window.crypto : undefined;
  if (cryptoObj?.getRandomValues) {
    const bytes = new Uint8Array(6);
    cryptoObj.getRandomValues(bytes);
    for (let i = 0; i < 6; i += 1) {
      suffix += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
  }
  const code = `${ROOM_PREFIX}-${suffix}`;
  markRoomHostedByMe(code);
  return code;
}

export function normalizeMeetingCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  // Extract ?meet=... from full URL, query fragment, or pasted chat invite text
  const meetParamMatch = trimmed.match(/[?&]meet=([A-Za-z0-9_-]+)/i);
  if (meetParamMatch?.[1]) {
    candidate = meetParamMatch[1];
  } else {
    const codeLabelMatch = trimmed.match(/Room Code:\s*([A-Za-z0-9_-]+)/i);
    if (codeLabelMatch?.[1]) {
      candidate = codeLabelMatch[1];
    } else if (/^https?:\/\//i.test(trimmed)) {
      try {
        const parsed = new URL(trimmed);
        const qp = parsed.searchParams.get('meet');
        if (qp) {
          candidate = qp;
        } else {
          const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
          if (lastSeg) candidate = lastSeg;
        }
      } catch {
        // Keep raw candidate
      }
    }
  }

  candidate = candidate
    .replace(/^SuperiorLearningHub_/i, '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');

  if (candidate.length < 3 || candidate.length > 32) {
    return null;
  }

  // If a bare 6-character code is entered without SLH-, normalize to SLH-XXXXXX
  if (/^[A-Z0-9]{6}$/.test(candidate)) {
    return `${ROOM_PREFIX}-${candidate}`;
  }

  return candidate;
}

export function buildMeetChannelName(roomCode: string): string {
  const normalized = normalizeMeetingCode(roomCode) ?? roomCode.toUpperCase();
  return `study-meet:${normalized}`;
}

export function buildMeetingShareUrl(roomCode: string): string {
  const normalized = normalizeMeetingCode(roomCode) ?? roomCode.toUpperCase();
  if (typeof window === 'undefined') {
    return `?meet=${encodeURIComponent(normalized)}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?meet=${encodeURIComponent(normalized)}`;
}

export function readMeetCodeFromCurrentUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const param = new URLSearchParams(window.location.search).get('meet');
    if (!param) return null;
    return normalizeMeetingCode(param);
  } catch {
    return null;
  }
}

export function buildMeetingChatInviteText(
  roomCode: string,
  hostUsername: string,
  topic?: string
): string {
  const shareUrl = buildMeetingShareUrl(roomCode);
  const titleLine = topic?.trim()
    ? `Study Meet (${topic.trim()}) started by ${hostUsername}`
    : `Study Meet started by ${hostUsername}`;
  return `${titleLine}\nRoom Code: ${roomCode}\nJoin Link: ${shareUrl}`;
}

export function extractMeetCodeFromMessage(text: string): string | null {
  if (!text) return null;
  const linkMatch = text.match(/[?&]meet=(SLH-[A-Z0-9]{4,16}|[A-Z0-9-]{4,20})/i);
  if (linkMatch?.[1]) {
    return normalizeMeetingCode(linkMatch[1]);
  }
  const codeMatch = text.match(/Room Code:\s*([A-Z0-9-]{4,20})/i);
  if (codeMatch?.[1]) {
    return normalizeMeetingCode(codeMatch[1]);
  }
  return null;
}
