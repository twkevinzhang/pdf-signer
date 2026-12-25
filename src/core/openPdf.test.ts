import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as fixtures from '../../tests/fixtures/build';
import { inspectPdf } from './openPdf';

describe('inspectPdf', () => {
  it('counts pages and reports a plain document', async () => {
    expect(await inspectPdf(await fixtures.plain(3))).toEqual({
      pageCount: 3,
      hasForm: false,
      hasSignature: false,
    });
  });

  it('detects form fields', async () => {
    expect(await inspectPdf(await fixtures.form())).toMatchObject({
      hasForm: true,
      hasSignature: false,
    });
  });

  it('detects an existing digital signature', async () => {
    const info = await inspectPdf(await fixtures.signed());
    expect(info.hasSignature).toBe(true);
  });

  it('rejects an encrypted document', async () => {
    const bytes = new Uint8Array(readFileSync('tests/fixtures/encrypted.pdf'));
    await expect(inspectPdf(bytes)).rejects.toMatchObject({
      code: 'encrypted',
    });
  });

  it('rejects an XFA form', async () => {
    await expect(inspectPdf(await fixtures.xfa())).rejects.toMatchObject({
      code: 'xfa',
    });
  });

  it('rejects bytes that are not a PDF', async () => {
    await expect(inspectPdf(new Uint8Array([1, 2]))).rejects.toMatchObject({
      code: 'corrupt',
    });
  });
});
