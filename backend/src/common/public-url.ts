const BLOCKED_SUFFIXES = ['.local', '.localhost', '.internal', '.lan', '.home', '.localdomain'];

export function publicUrlError(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return 'Set a public application URL before generating a QR code.';
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return 'Enter a full URL starting with http:// or https://.';
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'URL must start with http:// or https://.';
  }
  if (url.username || url.password) {
    return 'URL must not include a username or password.';
  }
  if (url.search || url.hash) {
    return 'URL must not include a query string or hash.';
  }
  if (url.pathname && url.pathname !== '/') {
    return 'Use the site origin without a path, for example https://quiz.school.edu.';
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) {
    return 'URL is missing a hostname.';
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return 'Localhost addresses cannot be used in a join QR code.';
  }
  if (isPrivateHost(host)) {
    return 'Private network addresses cannot be used in a join QR code.';
  }
  if (!host.includes('.') && !host.includes(':')) {
    return 'Use a public domain so phones on other networks can open the link.';
  }
  return null;
}

export function normalizePublicUrl(input: string): string {
  const error = publicUrlError(input);
  if (error) {
    throw new Error(error);
  }
  const url = new URL(input.trim());
  return `${url.protocol}//${url.host}`;
}

export function buildJoinUrl(publicUrl: string, roomCode: string): string {
  return `${publicUrl}/join/${roomCode}`;
}

function isPrivateHost(host: string): boolean {
  if (host.includes(':')) {
    return isPrivateIpv6(host);
  }
  return isPrivateIpv4(host);
}

function isPrivateIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const parts = match.slice(1).map(Number);
  if (parts.some((part) => part > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  const value = host.toLowerCase();
  if (value === '::' || value === '::1' || value === '0:0:0:0:0:0:0:1') return true;
  if (value.startsWith('fe80')) return true;
  if (value.startsWith('fc') || value.startsWith('fd')) return true;
  if (value.startsWith('::ffff:')) {
    return isPrivateIpv4(value.slice('::ffff:'.length));
  }
  return false;
}
