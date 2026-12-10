import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from '../lib/desktop-bridge.js';

describe('Ponte Desktop e URL da API (@zinc/web)', () => {
  it('resolve URL relativa no navegador e remove barra final quando em modo Desktop', () => {
    expect(resolveApiBaseUrl('')).toBe('');
    expect(resolveApiBaseUrl(undefined)).toBe('');
    expect(resolveApiBaseUrl('http://192.168.1.50:4310/')).toBe('http://192.168.1.50:4310');
  });
});
