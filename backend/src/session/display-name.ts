export function normalizeDisplayName(input: string): string {
  const cleaned = input.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    throw new Error('Enter your name to join the game.');
  }
  if (cleaned.length > 24) {
    throw new Error('Name must be 24 characters or fewer.');
  }
  if (/[\u0000-\u001F\u007F]/.test(cleaned)) {
    throw new Error('Name contains characters that cannot be displayed.');
  }
  if (!/[\p{L}\p{N}]/u.test(cleaned)) {
    throw new Error('Name must include a letter or number.');
  }
  return cleaned;
}
