import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6B84A] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#172033] text-white hover:bg-[#263955] shadow-sm active:scale-[0.99]",
        gold: "bg-[#F6B84A] text-[#172033] hover:bg-[#C6983F] shadow-sm active:scale-[0.99]",
        wood: "bg-[#E66A3C] text-white hover:bg-[#A06A37] shadow-sm",
        outline:
          "border border-[#DECDB7] bg-white text-[#172033] hover:bg-[#FFF9F2]",
        ghost: "text-[#172033] hover:bg-[#172033]/5",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-md px-3.5 text-xs",
        lg: "h-12 rounded-xl px-7 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#DED4C3] bg-white shadow-[0_10px_34px_-18px_rgba(23,32,51,0.32)]",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "gold" | "success" | "warning" | "destructive" | "outline";
}) {
  const styles = {
    default: "bg-[#172033] text-white",
    gold: "bg-[#F6B84A]/20 text-[#8B6217] border border-[#F6B84A]/40",
    success: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border border-amber-200",
    destructive: "bg-red-50 text-red-700 border border-red-200",
    outline: "border border-[#DECDB7] text-[#475569] bg-white",
  }[variant];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        styles,
        className
      )}
      {...props}
    />
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 py-2 text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F6B84A] focus:border-[#F6B84A] disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[84px] w-full rounded-lg border border-[#DECDB7] bg-white px-3 py-2 text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F6B84A] focus:border-[#F6B84A] disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5 block",
        className
      )}
      {...props}
    />
  );
}

export function MysoreArchDivider({ className }: { className?: string }) {
  return (
    <div
      className={cn("flex items-center justify-center gap-3 my-2", className)}
      aria-hidden="true"
    >
      <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#F6B84A]" />
      <svg
        width="28"
        height="18"
        viewBox="0 0 28 18"
        fill="none"
        className="text-[#F6B84A]"
      >
        <path
          d="M2 17V10C2 5.5 6.5 2.5 14 1C21.5 2.5 26 5.5 26 10V17"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M7 17V11C7 8 10 6 14 5C18 6 21 8 21 11V17"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
      </svg>
      <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#F6B84A]" />
    </div>
  );
}
