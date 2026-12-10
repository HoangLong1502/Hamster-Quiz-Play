import { normalizeDisplayName } from './display-name';

describe('normalizeDisplayName', () => {
  it('rejects empty names', () => {
    expect(() => normalizeDisplayName('   ')).toThrow(/name/i);
  });

  it('collapses extra spaces and keeps the visible name', () => {
    expect(normalizeDisplayName('  Minh   Anh ')).toBe('Minh Anh');
  });

  it('rejects a name with no letter or number', () => {
    expect(() => normalizeDisplayName('...')).toThrow(/letter or number/i);
  });
});
