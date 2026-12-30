import Image, { type StaticImageData } from 'next/image';
import confirm from '@/assets/art/step-confirm.webp';
import order from '@/assets/art/step-order.webp';
import pack from '@/assets/art/step-pack.webp';
import pay from '@/assets/art/step-pay.webp';

/** An order's way to the door, as the store runs it (docs/ARCHITECTURE.md, COD). */
const STEPS: { art: StaticImageData; title: string; text: string }[] = [
  { art: order, title: 'You order, and pay nothing yet', text: 'Check out with cash on delivery.' },
  { art: confirm, title: 'We confirm by phone or WhatsApp', text: 'A real person checks the order with you.' },
  { art: pack, title: 'We pack it and send it', text: 'Your parcel leaves with the courier.' },
  { art: pay, title: 'You pay at your door', text: 'Hand over the cash when the books are in your hands.' },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="below-fold mx-auto max-w-[1280px] px-4 pt-12 lg:px-8 lg:pt-20">
      <h2 id="how" className="font-serif text-[29px] leading-[1.1] font-[650] tracking-tight lg:text-[40px]">
        From our shelf to your door
      </h2>
      <ol className="mt-5 grid grid-cols-2 gap-x-[18px] gap-y-7 lg:mt-7 lg:grid-cols-4 lg:gap-x-[26px]">
        {STEPS.map((s) => (
          <li key={s.title}>
            <Image src={s.art} alt="" sizes="(min-width: 1024px) 290px, 50vw" className="h-auto w-full" />
            <h3 className="mt-3 font-serif text-lg leading-[1.2] font-[640] lg:text-xl">{s.title}</h3>
            <p className="mt-1 text-[15px] text-ink-3 lg:text-base">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
