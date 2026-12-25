import { describe, expect, it } from 'vitest';
import { FACTURAE_VERSIONS } from '../src/index.js';

describe('scaffold', () => {
  it('exports supported Facturae versions', () => {
    expect(FACTURAE_VERSIONS).toEqual(['3.2.1', '3.2.2']);
  });
});
