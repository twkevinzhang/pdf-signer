import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import * as fixtures from '../../../tests/fixtures/build';
import { applyStamps, type Stamp } from './applyStamps';
import { formatDate } from './formatDate';

const dot = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  ),
  (c) => c.charCodeAt(0)
);
const image = { bytes: dot, width: 1, height: 1 };
const stamp = (page: number): Stamp => ({
  id: String(page),
  page,
  rect: { x: 0.1, y: 0.1, width: 0.2, height: 0.1 },
  image,
});

describe('formatDate', () => {
  const date = new Date(2026, 11, 25);
  it('writes the western calendar', () =>
    expect(formatDate(date, 'iso')).toBe('2026/12/25'));
  it('writes the ROC calendar', () =>
    expect(formatDate(date, 'roc')).toBe('民國115年12月25日'));
  it('pads single digits only in the western style', () => {
    expect(formatDate(new Date(2026, 0, 5), 'iso')).toBe('2026/01/05');
    expect(formatDate(new Date(2026, 0, 5), 'roc')).toBe('民國115年1月5日');
  });
});

describe('applyStamps', () => {
  it('keeps existing form fields editable', async () => {
    const out = await applyStamps(await fixtures.form(), [stamp(1)]);
    const form = (await PDFDocument.load(out)).getForm();
    expect(form.getTextField('tenant.name').getText()).toBe('Form value');
  });

  it('embeds an image repeated on several pages once', async () => {
    const out = await applyStamps(await fixtures.plain(3), [1, 2, 3].map(stamp));
    const doc = await PDFDocument.load(out);
    const images = doc.context
      .enumerateIndirectObjects()
      .filter(
        ([, object]) =>
          'dict' in object &&
          (object as { dict: Map<unknown, unknown> }).dict.get(
            PDFName.of('Subtype')
          ) === PDFName.of('Image')
      );
    // One picture plus its transparency mask.
    expect(images.length).toBeLessThanOrEqual(2);
    expect(images.length).toBeGreaterThan(0);
  });
});
