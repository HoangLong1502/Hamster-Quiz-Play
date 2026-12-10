export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function extractMessage(body: unknown) {
  if (!body || typeof body !== 'object') return 'Request failed.';
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map(String).join(' ');
  return 'Request failed.';
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = typeof window !== 'undefined' ? localStorage.getItem('quizplay-admin-token') : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`/api${path}`, { ...init, headers });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new ApiError(extractMessage(data), response.status);
  return data as T;
}

export function playerKey(roomCode: string) {
  return `quizplay-player:${roomCode.toUpperCase()}`;
}

export interface StoredPlayer {
  token: string;
  displayName: string;
  playerId: string;
}

export function readPlayer(roomCode: string): StoredPlayer | null {
  const raw = localStorage.getItem(playerKey(roomCode));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredPlayer;
    if (!parsed.token || !parsed.displayName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writePlayer(roomCode: string, player: StoredPlayer) {
  localStorage.setItem(playerKey(roomCode), JSON.stringify(player));
}

export function clearPlayer(roomCode: string) {
  localStorage.removeItem(playerKey(roomCode));
}
