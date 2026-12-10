import { buildJoinUrl, normalizePublicUrl, publicUrlError } from './public-url';

describe('public URL validation', () => {
  it('accepts a public https origin', () => {
    expect(publicUrlError('https://quiz.school.edu')).toBeNull();
    expect(normalizePublicUrl('https://quiz.school.edu/')).toBe('https://quiz.school.edu');
  });

  it('builds a join link from the public origin and room code', () => {
    expect(buildJoinUrl('https://quiz.school.edu', 'AB12CD')).toBe(
      'https://quiz.school.edu/join/AB12CD',
    );
  });

  it.each([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://0.0.0.0:3000',
    'http://10.0.0.8',
    'http://192.168.1.20:3000',
    'http://172.16.5.4',
    'http://169.254.1.1',
    'http://[::1]',
    'http://quiz.local',
    'http://myhost',
    'https://quiz.school.edu/play',
    'not-a-url',
  ])('rejects %s', (value) => {
    expect(publicUrlError(value)).toEqual(expect.any(String));
  });

  it('allows a public IPv4 address', () => {
    expect(publicUrlError('https://8.8.8.8')).toBeNull();
  });
});
