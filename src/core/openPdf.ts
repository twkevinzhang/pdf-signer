import { PDFAcroSignature, PDFDocument, PDFName } from 'pdf-lib';

export type PdfOpenErrorCode = 'encrypted' | 'xfa' | 'corrupt';

export class PdfOpenError extends Error {
  constructor(readonly code: PdfOpenErrorCode) {
    super(code);
    this.name = 'PdfOpenError';
  }
}

export interface PdfInfo {
  pageCount: number;
  hasForm: boolean;
  hasSignature: boolean;
}

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInfo> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    // pdf-lib's ES5 build breaks `instanceof EncryptedPDFError`.
    throw new PdfOpenError(
      /is encrypted/.test(String(error)) ? 'encrypted' : 'corrupt'
    );
  }

  // Read the catalog directly: `getForm()` silently deletes XFA data.
  const form = doc.catalog.getAcroForm();
  if (form?.dict.has(PDFName.of('XFA'))) throw new PdfOpenError('xfa');

  try {
    const fields = form?.getAllFields().map(([field]) => field) ?? [];
    return {
      pageCount: doc.getPageCount(),
      hasForm: fields.length > 0,
      hasSignature: fields.some(
        (field) => field instanceof PDFAcroSignature && Boolean(field.V())
      ),
    };
  } catch {
    throw new PdfOpenError('corrupt');
  }
}
