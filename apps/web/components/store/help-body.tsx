import Link from 'next/link';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';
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

// How each kind of text looks: `plain` in the admin's preview, `guide` on the store's own help pages (guide.tsx).
const LOOKS = {
  plain: {
    h2: 'pt-2 text-[22px] font-semibold',
    p: '',
    list: 'gap-1.5 pl-5',
    contents: 'rounded-xl border border-line bg-surface px-5 py-[18px]',
    entry: 'py-[3px]',
  },
  guide: {
    h2: 'pt-5 text-[25px] leading-tight font-[650] tracking-[-0.018em] text-balance lg:pt-6 lg:text-[28px]',
    p: 'text-[17px]',
    list: 'gap-2 pl-6 text-[17px] marker:font-bold marker:text-brand',
    contents: 'rounded-3xl bg-soft px-5 py-5 lg:px-6 xl:order-last xl:sticky xl:top-8',
    // The whole line is the link's, tall enough for a thumb.
    entry: '[&>a]:block [&>a]:py-2.5 lg:[&>a]:py-1',
  },
} as const;
type Look = keyof typeof LOOKS;

function BlockView({ block, look }: { block: Block; look: Look }) {
  switch (block.type) {
    case 'h2':
      return (
        <h2 id={anchorOf(block.text)} className={cn('scroll-mt-6 font-serif', LOOKS[look].h2)}>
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
        <p className={cn('leading-[1.7] text-ink-2', LOOKS[look].p)}>
          <Text text={block.text} />
        </p>
      );
    case 'ul':
    case 'ol': {
      const List = block.type;
      return (
        <List
          className={cn(
            'flex flex-col leading-[1.6] text-ink-2',
            LOOKS[look].list,
            List === 'ul' ? 'list-disc' : 'list-decimal',
          )}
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
export function HelpBody({ body, look = 'plain' }: { body: string; look?: Look }) {
  const blocks = parseBlocks(body);
  const sections = blocks.flatMap((b) => (b.type === 'h2' ? [b.text] : []));
  const text = (
    <>
      {sections.length >= 3 && (
        <nav aria-label="On this page" className={LOOKS[look].contents}>
          <strong className="text-[15px]">On this page</strong>
          <ol
            className={cn(
              'mt-2.5 list-decimal gap-x-8 pl-5 text-[15px] sm:columns-2',
              look === 'guide' && 'xl:columns-1',
            )}
          >
            {sections.map((s) => (
              <li key={s} className={LOOKS[look].entry}>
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
          <BlockView key={i} block={b} look={look} />
        ))}
      </div>
    </>
  );
  if (look === 'plain') return text;
  // Desktop: what is on the page stays beside it.
  return (
    <div
      className={cn(
        'grid items-start gap-7 lg:max-w-[720px]',
        sections.length >= 3 && 'xl:max-w-none xl:grid-cols-[minmax(0,1fr)_232px] xl:gap-12',
      )}
    >
      {text}
    </div>
  );
}
