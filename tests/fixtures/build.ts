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

export async function plain(
  pageCount = 2,
  label = 'Page'
): Promise<Uint8Array> {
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

/** Personal data in every place other than the page text. */
export async function hiddenPlaces(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('ID A123456789 keep this', { x: 60, y: 760, size: 14, font });
  doc.addPage([595, 842]).drawText('Second page', { x: 60, y: 760, font });
  doc.setTitle('Lease E155555555');
  await doc.attach(new TextEncoder().encode('file D112233445'), 'note.txt');
  const field = doc.getForm().createTextField('tenant.id');
  field.setText('B187654321');
  field.addToPage(page, { x: 60, y: 600, width: 240, height: 28 });
  const { context } = doc;
  page.node.addAnnot(
    context.register(
      context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [400, 700, 420, 720],
        Contents: PDFHexString.fromText('comment C199999999'),
      })
    )
  );
  page.node.set(
    PDFName.of('Thumb'),
    context.register(
      context.stream(new Uint8Array(48).fill(90), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      })
    )
  );
  return doc.save();
}

/** A "7" made of lines, a gradient, and a hidden layer, one per file. */
export async function drawing(
  kind: 'outline' | 'gradient' | 'layer'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const { context } = doc;
  let body =
    '0 g 101.237 700 m 141.913 700 l 118.571 640 l 108 640 l 128 690 l 101.237 690 l h f';
  const resources = context.obj({});
  if (kind === 'gradient') {
    body = 'q 80 620 120 100 re W n /S1 sh Q';
    resources.set(
      PDFName.of('Shading'),
      context.obj({
        S1: {
          ShadingType: 2,
          ColorSpace: 'DeviceRGB',
          Coords: [80, 0, 200, 0],
          Function: {
            FunctionType: 2,
            Domain: [0, 1],
            C0: [1, 0, 0],
            C1: [0, 0, 1],
            N: 1,
          },
          Extend: [true, true],
        },
      })
    );
  }
  if (kind === 'layer') {
    const layer = context.register(
      context.obj({ Type: 'OCG', Name: PDFHexString.fromText('hidden') })
    );
    doc.catalog.set(
      PDFName.of('OCProperties'),
      context.obj({ OCGs: [layer], D: { OFF: [layer], Order: [layer] } })
    );
    resources.set(PDFName.of('Properties'), context.obj({ L1: layer }));
    body = `/OC /L1 BDC ${body} EMC 0 g 60 500 200 20 re f`;
  }
  page.node.set(PDFName.of('Resources'), resources);
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.flateStream(body))
  );
  return doc.save();
}

/** Two pages with a picture each, listed in one shared resource dictionary. */
export async function sharedPictures(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const picture = (seed: number) =>
    context.register(
      context.flateStream(
        Uint8Array.from({ length: 64 * 64 * 3 }, (_, i) => (i * seed) % 251),
        {
          Type: 'XObject',
          Subtype: 'Image',
          Width: 64,
          Height: 64,
          ColorSpace: 'DeviceRGB',
          BitsPerComponent: 8,
        }
      )
    );
  const shared = context.register(
    context.obj({ XObject: { Im1: picture(7), Im2: picture(11) } })
  );
  for (const name of ['Im1', 'Im2']) {
    const page = doc.addPage([595, 842]);
    page.node.set(PDFName.of('Resources'), shared);
    page.node.set(
      PDFName.of('Contents'),
      context.register(
        context.flateStream(`q 200 0 0 200 100 500 cm /${name} Do Q`)
      )
    );
  }
  return doc.save();
}

/**
 * Pages whose shape comes from something other than what is painted: the
 * painted area is far larger than the shape, so erasing part of the paint
 * leaves the shape itself in the file.
 */
export async function shapedPaint(
  kind: 'formMask' | 'pathMask' | 'clip' | 'textClip' | 'tiling'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const { context } = doc;
  const font = context.register(
    context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })
  );
  const text = 'BT /F1 24 Tf 90 650 Td (SECRET99) Tj ET';
  const outline =
    '101.237 700 m 141.913 700 l 118.571 640 l 108 640 l 128 690 l 101.237 690 l h';
  const area = '0 g 60 500 400 300 re f';
  const stream = (body: string, dict: Record<string, unknown>) =>
    context.register(context.flateStream(body, dict as never));
  const form = (body: string, resources: object) =>
    stream(body, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 595, 842],
      Group: { S: 'Transparency', CS: 'DeviceGray' },
      Resources: resources,
    });
  const masked = (group: unknown) => ({
    G1: { Type: 'ExtGState', SMask: { S: 'Luminosity', G: group } },
  });
  let body = '';
  let resources: object = {};
  if (kind === 'formMask') {
    const group = form(`1 g ${text}`, { Font: { F1: font } });
    const outer = form(`/G1 gs ${area}`, { ExtGState: masked(group) });
    resources = { XObject: { X1: outer } };
    body = '/X1 Do';
  } else if (kind === 'pathMask') {
    resources = { ExtGState: masked(form(`1 g ${outline} f`, {})) };
    body = `/G1 gs ${area}`;
  } else if (kind === 'clip') {
    body = `q ${outline} W n ${area} Q`;
  } else if (kind === 'textClip') {
    resources = { Font: { F1: font } };
    body = `q BT 7 Tr /F1 24 Tf 90 650 Td (SECRET99) Tj ET ${area} Q`;
  } else {
    resources = {
      Pattern: {
        P1: stream(`0 g ${text}`, {
          Type: 'Pattern',
          PatternType: 1,
          PaintType: 1,
          TilingType: 1,
          BBox: [0, 0, 595, 842],
          XStep: 595,
          YStep: 842,
          Resources: { Font: { F1: font } },
        }),
      },
    };
    body = '/Pattern cs /P1 scn 60 500 400 300 re f';
  }
  page.node.set(PDFName.of('Resources'), context.obj(resources as never));
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.flateStream(body))
  );
  return doc.save();
}
