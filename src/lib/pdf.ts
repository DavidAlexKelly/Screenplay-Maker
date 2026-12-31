export interface Line {
  x: number;
  y: number;
  /** page */ p: number;
  t: string;
  /** in the header or footer area */ edge?: boolean;
}
export interface PdfText {
  lines: Line[];
  pages: number;
  empty: number[];
  name: string;
}

const load = async () => {
  // Loading the worker here makes pdf.js run on this page, so it works where workers from other files are blocked.
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  ]);
  (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
  return pdf;
};
interface Piece {
  x: number;
  y: number;
  w: number;
  s: string;
}

/** Rebuilds lines, and how far each is indented, from where the text sits on the page. */
export const readPdf = async (buf: ArrayBuffer, tell: (t: string) => void): Promise<PdfText> => {
  const pdf = await load().catch(() => {
    throw { message: 'The PDF reader didn’t load. Check your connection, or paste the text instead.' };
  });
  const doc = await pdf.getDocument({ data: buf, isEvalSupported: false }).promise.catch((e: { name?: string }) => {
    throw {
      message: e?.name === 'PasswordException' ? 'That PDF is password-protected.' : 'That PDF couldn’t be read.',
    };
  });
  const lines: Line[] = [],
    empty: number[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    tell(`Reading page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p),
      h = page.getViewport({ scale: 1 }).height,
      rows: Record<number, Piece[]> = {};
    let n = 0;
    for (const i of (await page.getTextContent()).items) {
      if (!('str' in i) || !i.str.trim()) continue;
      n += i.str.trim().length;
      const y = Math.round(i.transform[5] / 3);
      (rows[y] ?? rows[y - 1] ?? rows[y + 1] ?? (rows[y] = [])).push({
        x: i.transform[4],
        y: i.transform[5],
        w: i.width,
        s: i.str,
      });
    }
    if (n < 40) empty.push(p);
    Object.values(rows)
      .map((r) => r.sort((a, b) => a.x - b.x))
      .sort((a, b) => b[0].y - a[0].y)
      .forEach((r) => {
        // Scene numbers and revision marks sit in the margins.
        while (r.length > 1 && /^\d+[A-Z]?\.?$/.test(r[0].s.trim()) && r[1].x - r[0].x > 15) r.shift();
        while (r.length > 1 && /^(\d+[A-Z]?\.?|\*+)$/.test(r[r.length - 1].s.trim()) && r[r.length - 1].x > 400)
          r.pop();
        let s = '',
          end: number | null = null;
        r.forEach((i) => {
          s += (end !== null && i.x - end > 1.5 && !s.endsWith(' ') ? ' ' : '') + i.s;
          end = i.x + i.w;
        });
        lines.push({
          x: r[0].x + (/^\s*/.exec(r[0].s)?.[0].length ?? 0) * 7.2,
          y: r[0].y,
          p,
          t: s.replace(/\s+/g, ' ').trim(),
          edge: r[0].y > h - 58 || r[0].y < 40,
        });
      });
  }
  if (!lines.length || empty.length > doc.numPages / 2)
    throw { message: 'This PDF looks scanned, so there is no text to read. A version with selectable text will work.' };
  const info = await doc.getMetadata().then(
    (m) => m.info as { Title?: string },
    () => ({ Title: '' }),
  );
  const name = (info.Title ?? '').replace(/\.(pdf|docx?|fdr|fdx)$/i, '').trim();
  return {
    lines,
    pages: doc.numPages,
    empty,
    name: /[a-z]{3}/i.test(name) && !/untitled|microsoft|^doc/i.test(name) ? name : '',
  };
};
