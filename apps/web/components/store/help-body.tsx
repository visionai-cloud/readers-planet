import Link from 'next/link';
import { Fragment } from 'react';
import { parseBlocks, parseInline, type Block } from '@/lib/markdown';

/** A heading's anchor: "Returns and refunds" → "returns-and-refunds". */
export const anchorOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Text({ text }: { text: string }) {
  return parseInline(text).map((part, i) =>
    typeof part === 'string' ? (
      <Fragment key={i}>{part}</Fragment>
    ) : 'bold' in part ? (
      <strong key={i}>{part.bold}</strong>
    ) : part.href.startsWith('/') ? (
      <Link key={i} href={part.href} className="font-semibold underline underline-offset-2">
        {part.link}
      </Link>
    ) : (
      <a
        key={i}
        href={part.href}
        {...(part.href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="font-semibold underline underline-offset-2"
      >
        {part.link}
      </a>
    ),
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'h2':
      return (
        <h2 id={anchorOf(block.text)} className="scroll-mt-6 pt-2 font-serif text-[22px] font-semibold">
          <Text text={block.text} />
        </h2>
      );
    case 'h3':
      return (
        <h3 className="font-sans text-lg font-bold">
          <Text text={block.text} />
        </h3>
      );
    case 'p':
      return (
        <p className="leading-[1.7] text-ink-2">
          <Text text={block.text} />
        </p>
      );
    case 'ul':
    case 'ol': {
      const List = block.type;
      return (
        <List
          className={`flex flex-col gap-1.5 pl-5 leading-[1.6] text-ink-2 ${List === 'ul' ? 'list-disc' : 'list-decimal'}`}
        >
          {block.items.map((item, i) => (
            <li key={i}>
              <Text text={item} />
            </li>
          ))}
        </List>
      );
    }
  }
}

/** A help page's text, with "On this page" links when it has three sections or more. */
export function HelpBody({ body }: { body: string }) {
  const blocks = parseBlocks(body);
  const sections = blocks.flatMap((b) => (b.type === 'h2' ? [b.text] : []));
  return (
    <>
      {sections.length >= 3 && (
        <nav aria-label="On this page" className="rounded-xl border border-line bg-surface px-5 py-[18px]">
          <strong className="text-[15px]">On this page</strong>
          <ol className="mt-2.5 list-decimal gap-x-8 pl-5 text-[15px] sm:columns-2">
            {sections.map((s) => (
              <li key={s} className="py-[3px]">
                <a href={`#${anchorOf(s)}`} className="underline underline-offset-2">
                  {parseInline(s)
                    .map((p) => (typeof p === 'string' ? p : 'bold' in p ? p.bold : p.link))
                    .join('')}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-col gap-3">
        {blocks.map((b, i) => (
          <BlockView key={i} block={b} />
        ))}
      </div>
    </>
  );
}
