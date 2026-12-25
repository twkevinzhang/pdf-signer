import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFPage,
  StandardFonts,
  degrees,
} from 'pdf-lib';

/** All personal data in these fixtures is fictional. */

export const CROP = { x: 37, y: 53, width: 500, height: 700 };

export async function plain(pageCount = 2, label = 'Page'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i += 1) {
    doc
      .addPage([595, 842])
      .drawText(`${label} ${i}`, { x: 60, y: 760, size: 24, font });
  }
  return doc.save();
}

/** Four pages rotated 0/90/180/270 with a CropBox away from the origin. */
export async function rotated(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const angle of [0, 90, 180, 270]) {
    const page = doc.addPage([612, 792]);
    page.setCropBox(CROP.x, CROP.y, CROP.width, CROP.height);
    page.drawText('SECRET keep', { x: 200, y: 400, size: 20, font });
    page.setRotation(degrees(angle));
  }
  return doc.save();
}

export async function form(value = 'Form value'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const field = doc.getForm().createTextField('tenant.name');
  field.setText(value);
  field.addToPage(page, { x: 60, y: 700, width: 240, height: 28 });
  return doc.save();
}

export async function signed(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const { context } = doc;
  const signature = context.register(
    context.obj({
      Type: 'Sig',
      Filter: 'Adobe.PPKLite',
      SubFilter: 'adbe.pkcs7.detached',
      ByteRange: [0, 1, 2, 3],
      Contents: PDFHexString.of('00'),
    })
  );
  const field = context.register(
    context.obj({
      Type: 'Annot',
      Subtype: 'Widget',
      FT: 'Sig',
      T: PDFHexString.fromText('sig'),
      V: signature,
      Rect: [0, 0, 0, 0],
      P: page.ref,
    })
  );
  page.node.addAnnot(field);
  doc.catalog.set(
    PDFName.of('AcroForm'),
    context.obj({ Fields: [field], SigFlags: 3 })
  );
  return doc.save();
}

export async function xfa(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage();
  const { context } = doc;
  doc.catalog.set(
    PDFName.of('AcroForm'),
    context.obj({
      Fields: [],
      XFA: context.register(context.stream('<xdp:xdp/>')),
    })
  );
  return doc.save();
}

const utf16 = (text: string) =>
  [...text].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');

/** Registers a Chinese font that is referenced by name but not embedded. */
export function useUnembeddedKai(doc: PDFDocument, page: PDFPage): void {
  const { context } = doc;
  const name = 'DFKaiShu-SB-Estd-BF';
  const descriptor = context.register(
    context.obj({
      Type: 'FontDescriptor',
      FontName: name,
      Flags: 4,
      FontBBox: [0, -200, 1000, 900],
      ItalicAngle: 0,
      Ascent: 800,
      Descent: -200,
      CapHeight: 700,
      StemV: 80,
    })
  );
  const cid = context.obj({
    Type: 'Font',
    Subtype: 'CIDFontType2',
    BaseFont: name,
    FontDescriptor: descriptor,
    DW: 1000,
  });
  cid.set(
    PDFName.of('CIDSystemInfo'),
    context.obj({
      Registry: PDFHexString.of('41646F6265'),
      Ordering: PDFHexString.of('434E5331'),
      Supplement: 3,
    })
  );
  const font = context.obj({
    Type: 'Font',
    Subtype: 'Type0',
    BaseFont: name,
    Encoding: 'UniCNS-UTF16-H',
    DescendantFonts: [context.register(cid)],
  });
  page.node.set(
    PDFName.of('Resources'),
    context.obj({ Font: { F1: context.register(font) } })
  );
}

export async function unembeddedKai(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  useUnembeddedKai(doc, page);
  const lines = ['承租人：王小明，請保留這段', '證號 A123456789 結尾'];
  const body = lines
    .map((line, i) => `${i ? '0 -30' : '50 780'} Td <${utf16(line)}> Tj`)
    .join(' ');
  page.node.set(
    PDFName.of('Contents'),
    doc.context.register(doc.context.flateStream(`BT /F1 14 Tf ${body} ET`))
  );
  return doc.save();
}
