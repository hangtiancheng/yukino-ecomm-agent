import { Link } from "@yukino.js/lit-jsx/community";

import { cn } from "~/lib/cn";
export type BtnVariant =
  "default" | "go" | "no" | "ok" | "tonal" | "text" | "ghost";
export type BtnSize = "md" | "sm" | "icon" | "custom";

const BTN_BASE =
  "inline-flex cursor-pointer items-center justify-center gap-2 max-w-full font-medium whitespace-normal wrap-anywhere select-none [&_svg]:shrink-0 " +
  "transition-[background-color,color,box-shadow,transform,border-color] duration-200 ease-standard active:scale-[0.97] " +
  "disabled:pointer-events-none disabled:opacity-40";
const BTN_SIZE: Record<BtnSize, string> = {
  custom: "",
  icon: "size-11 shrink-0 rounded-md",
  md: "rounded-md min-h-11 px-4 py-2 sm:px-5 text-label-large",
  sm: "rounded-sm min-h-11 px-3.5 py-1.5 sm:min-h-9 text-label-medium",
};
const BTN_VARIANT: Record<BtnVariant, string> = {
  ghost: "",
  default:
    "border border-outline-variant text-on-surface hover:border-primary/50 hover:bg-primary/8 hover:text-primary active:bg-primary/12",
  go: "bg-primary-container text-on-primary-container shadow-e1 hover:bg-primary-container-hover",
  no: "bg-error-container text-on-error-container hover:bg-error-container-hover",
  ok: "bg-success-container text-on-success-container hover:bg-success-container-hover",
  tonal:
    "bg-secondary-container text-on-secondary-container hover:bg-secondary-container-hover hover:shadow-e1",
  text: "px-3.5 text-primary hover:bg-primary/10 active:bg-primary/16",
};

export interface BtnProps {
  variant?: BtnVariant;
  size?: BtnSize;
  class?: string;
  children?: unknown;
  disabled?: boolean;
  title?: string;
  onClick?: (e: MouseEvent) => void;
  [prop: string]: unknown;
}

export function Btn(props: BtnProps) {
  const {
    variant = "default",
    size = "md",
    class: cls,
    children,
    ...rest
  } = props;
  return (
    <button
      type="button"
      class={cn(BTN_BASE, BTN_SIZE[size], BTN_VARIANT[variant], cls)}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface BtnLinkProps {
  to: string;
  variant?: BtnVariant;
  size?: BtnSize;
  class?: string;
  children?: unknown;
}

export function BtnLink({
  to,
  variant = "default",
  size = "md",
  class: cls,
  children,
}: BtnLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        BTN_BASE,
        BTN_SIZE[size],
        BTN_VARIANT[variant],
        "no-underline",
        cls,
      )}
    >
      {children}
    </Link>
  );
}
