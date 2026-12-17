// The little Markdown staff can use in help pages: `##` and `###` headings, paragraphs, `-` and `1.` lists, **bold** and
// [links](/delivery). It is read into plain data and rendered as React elements, never as HTML, so nothing typed in
// the admin can run in a shopper's browser.

export type Block = { type: 'h2' | 'h3' | 'p'; text: string } | { type: 'ul' | 'ol'; items: string[] };

export type Inline = string | { bold: string } | { link: string; href: string };

const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', text: paragraph.join(' ') });
    paragraph = [];
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = BULLET.exec(raw);
    const numbered = NUMBERED.exec(raw);
    if (!line) {
      endParagraph();
    } else if (heading) {
      endParagraph();
      blocks.push({ type: heading[1]!.length === 3 ? 'h3' : 'h2', text: heading[2]!.trim() });
    } else if (bullet || numbered) {
      endParagraph();
      const type = bullet ? 'ul' : 'ol';
      const item = (bullet ?? numbered)![1]!.trim();
      const last = blocks.at(-1);
      if (last && last.type === type) last.items.push(item);
      else blocks.push({ type, items: [item] });
    } else {
      paragraph.push(line);
    }
  }
  endParagraph();
  return blocks;
}

/** A link target staff may use: the store's own pages (`/…`), https, email and phone. */
const SAFE_HREF = /^(\/(?!\/)|https:\/\/|mailto:|tel:)/;
const TOKEN = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (s: string) => {
    if (!s) return;
    const last = out.at(-1);
    if (typeof last === 'string') out[out.length - 1] = last + s;
    else out.push(s);
  };
  let at = 0;
  for (const m of text.matchAll(TOKEN)) {
    push(text.slice(at, m.index));
    if (m[1] != null) out.push({ bold: m[1] });
    else if (SAFE_HREF.test(m[3]!)) out.push({ link: m[2]!, href: m[3]! });
    else push(m[0]);
    at = m.index + m[0].length;
  }
  push(text.slice(at));
  return out;
}
