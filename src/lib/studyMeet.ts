const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_PREFIX = 'SLH';
const JITSI_ROOM_PREFIX = 'SuperiorLearningHub_';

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
  return `${ROOM_PREFIX}-${suffix}`;
}

export function normalizeMeetingCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let candidate = trimmed;

  // Extract ?meet=... from full URL or query fragment
  const meetParamMatch = trimmed.match(/[?&]meet=([A-Za-z0-9_-]+)/i);
  if (meetParamMatch?.[1]) {
    candidate = meetParamMatch[1];
  } else {
    // Handle pasted Jitsi URL or room name (e.g. meet.jit.si/SuperiorLearningHub_SLH-XXXXXX)
    const jitsiMatch = trimmed.match(/SuperiorLearningHub_([A-Za-z0-9-]+)/i);
    if (jitsiMatch?.[1]) {
      candidate = jitsiMatch[1];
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

  if (candidate.length < 4 || candidate.length > 24) {
    return null;
  }

  // If a bare 6-character code is entered without SLH-, normalize to SLH-XXXXXX
  if (/^[A-Z0-9]{6}$/.test(candidate)) {
    return `${ROOM_PREFIX}-${candidate}`;
  }

  return candidate;
}

export function buildJitsiRoomName(roomCode: string): string {
  const normalized = normalizeMeetingCode(roomCode) ?? generateMeetingCode();
  return `${JITSI_ROOM_PREFIX}${normalized}`;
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

export function buildDirectJitsiIframeUrl(roomCode: string, displayName: string): string {
  const jitsiRoom = buildJitsiRoomName(roomCode);
  const safeDisplayName = encodeURIComponent(JSON.stringify(displayName || 'Student'));
  const hashParams = [
    `userInfo.displayName=${safeDisplayName}`,
    'config.prejoinPageEnabled=false',
    'config.disableDeepLinking=true',
    'config.startWithAudioMuted=false',
    'config.startWithVideoMuted=false',
    'config.enableWelcomePage=false',
    'interfaceConfig.SHOW_JITSI_WATERMARK=false',
    'interfaceConfig.MOBILE_APP_PROMO=false',
  ].join('&');
  return `https://meet.jit.si/${encodeURIComponent(jitsiRoom)}#${hashParams}`;
}
