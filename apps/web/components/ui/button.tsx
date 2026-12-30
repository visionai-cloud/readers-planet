import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

// Restyled from shadcn's base-nova button to design-system/readers-planet/MASTER.md: 48 px primary targets (44 px
// small), press feedback by scale, and no focus-ring classes, so the global :focus-visible outline applies. Pills in
// the store; the admin keeps its 10 px corners (--button-radius, globals.css).
const variants = cva(
  'group/button inline-flex shrink-0 touch-manipulation items-center justify-center gap-2 rounded-(--button-radius) border-[1.5px] border-transparent font-bold whitespace-nowrap no-underline transition-[transform,background-color,color] duration-160 ease-spring select-none active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover',
        outline: 'border-foreground bg-card text-foreground hover:bg-foreground hover:text-background',
        dark: 'border-foreground bg-foreground text-surface hover:bg-ink-2',
        ghost: 'text-foreground hover:bg-muted',
        // For ink surfaces (the hero, the footer).
        'on-dark': 'border-on-dark-border bg-transparent text-paper hover:bg-ink-2',
        link: 'h-auto min-h-11 border-0 px-0 text-foreground underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-12 px-5 text-base',
        sm: 'h-11 px-3.5 text-sm',
        icon: 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

/**
 * Button classes, for links styled as buttons too. A className wins over the classes it conflicts with (cva alone
 * only appends it, leaving the stylesheet order to decide).
 */
const buttonVariants = ({ className, ...props }: VariantProps<typeof variants> & { className?: string } = {}) =>
  cn(variants(props), className);

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof variants>) {
  // Base UI also accepts a className computed from the button's state.
  const classes =
    typeof className === 'function'
      ? (state: ButtonPrimitive.State) => buttonVariants({ variant, size, className: className(state) })
      : buttonVariants({ variant, size, className });
  return <ButtonPrimitive data-slot="button" className={classes} {...props} />;
}

export { Button, buttonVariants };
