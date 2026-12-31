import "~/components/admin-nav";
import "~/components/lottie";
import { cn } from "~/lib/cn";
import { enterOnce } from "~/lib/motion";

export * from "./buttons";

export const FIELD =
  "rounded-md border border-outline-variant bg-surface-container-low/60 px-3.5 py-2.5 text-body-medium text-on-surface outline-none transition-[border-color,box-shadow] duration-200 focus:border-primary focus:ring-2 focus:ring-primary/15 placeholder:text-on-surface-variant";

export type PillTone =
  | "pass"
  | "fail"
  | "missing"
  | "running"
  | "info"
  | "sev-strict"
  | "sev-medium"
  | "sev-lenient"
  | "plain";

const PILL_TONE: Record<PillTone, string> = {
  pass: "bg-success-container text-on-success-container",
  fail: "bg-error-container text-on-error-container",
  missing: "bg-surface-container-high text-on-surface-variant",
  running: "bg-primary-container text-on-primary-container",
  info: "bg-tertiary-container text-on-tertiary-container",
  "sev-strict": "bg-error-container text-on-error-container",
  "sev-medium": "bg-warning-container text-on-warning-container",
  "sev-lenient": "bg-surface-container-high text-on-surface-variant",
  plain: "bg-surface-container-high text-on-surface-variant",
};

export interface PillProps {
  tone?: PillTone;
  class?: string;
  children?: unknown;
}

export function Pill({ tone = "plain", class: cls, children }: PillProps) {
  return (
    <span
      class={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-label-small font-medium wrap-anywhere whitespace-normal ring-1 ring-outline-variant/60 ring-inset",
        PILL_TONE[tone],
        cls,
      )}
    >
      {children}
    </span>
  );
}

export interface PanelProps {
  title?: unknown;
  pill?: unknown;
  lede?: unknown;
  tight?: boolean;
  class?: string;
  children?: unknown;
}

export function Panel({
  title,
  pill,
  lede,
  tight,
  class: cls,
  children,
}: PanelProps) {
  return (
    <section
      ref={(el: Element | undefined) => {
        enterOnce(el, { y: 14 });
      }}
      class={cn(
        "mt-5 min-w-0 rounded-lg border border-outline-variant bg-card p-4 shadow-e1 sm:p-6",
        tight && "pb-4",
        cls,
      )}
    >
      {title ? (
        <h2 class="flex flex-wrap items-center gap-2.5 text-title-medium font-semibold text-on-surface">
          {title}
          {pill}
        </h2>
      ) : null}
      {lede ? (
        <p class="mt-1.5 mb-4 text-body-medium leading-relaxed text-on-surface-variant">
          {lede}
        </p>
      ) : null}
      {children}
    </section>
  );
}

export interface TopBarProps {
  title: unknown;
  sub?: unknown;
  children?: unknown;
}

export function TopBar({ title, sub, children }: TopBarProps) {
  return (
    <header class="mt-6 mb-5 flex flex-wrap items-center gap-3 sm:mt-8">
      <div class="min-w-0 flex-auto basis-56">
        <h1 class="text-headline-small font-semibold tracking-tight sm:text-headline-medium">
          {title}
        </h1>
        {sub ? (
          <div class="mt-1 max-w-3xl text-body-medium leading-6 text-on-surface-variant">
            {sub}
          </div>
        ) : null}
      </div>
      {children}
    </header>
  );
}

export interface PageShellProps {
  title: unknown;
  sub?: unknown;
  actions?: unknown;
  children?: unknown;
}

export function PageShell({ title, sub, actions, children }: PageShellProps) {
  return (
    <div class="mx-auto w-full max-w-[1440px] px-3 pt-[max(.75rem,env(safe-area-inset-top))] pb-16 wrap-anywhere sm:px-5 sm:pt-5 lg:px-8 max-sm:[&_input]:text-base [&_select]:max-w-full max-sm:[&_select]:text-base max-sm:[&_textarea]:text-base">
      <admin-nav />
      <TopBar title={title} sub={sub}>
        {actions}
      </TopBar>
      {children}
    </div>
  );
}

export interface StatProps {
  label: unknown;
  value: unknown;
  tone?: "pass" | "fail";
  small?: boolean;
}

export function Stat({ label, value, tone, small }: StatProps) {
  return (
    <div class="max-w-full min-w-0 rounded-lg border border-outline-variant bg-card p-3 shadow-e1 sm:p-5">
      <span class="block text-label-medium text-on-surface-variant">
        {label}
      </span>
      <b
        class={cn(
          "mt-2 block font-semibold tracking-tight tabular-nums",
          small
            ? "text-title-medium leading-7"
            : "text-headline-small leading-8",
          tone === "pass" && "text-success",
          tone === "fail" && "text-error",
        )}
      >
        {value}
      </b>
    </div>
  );
}

export function GateBar({ children }: { children?: unknown }) {
  return (
    <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&>:last-child:nth-child(odd)]:max-sm:col-span-2">
      {children}
    </div>
  );
}

export interface TipProps {
  children?: unknown;
  class?: string;
}

export function Tip({ children, class: cls }: TipProps) {
  return (
    <div
      class={cn(
        "mt-3 rounded-md border-l-4 border-primary/50 bg-primary-container/40 px-4 py-3 text-body-small leading-relaxed text-on-primary-container [&_b]:font-semibold",
        cls,
      )}
    >
      {children}
    </div>
  );
}

export interface MissingBoxProps {
  children?: unknown;
  class?: string;
}

export function MissingBox({ children, class: cls }: MissingBoxProps) {
  return (
    <div
      class={cn(
        "rounded-lg border border-dashed border-outline-variant bg-card px-4 py-12 text-center text-body-medium text-on-surface-variant",
        cls,
      )}
    >
      {children ??
        "Artifact not generated yet — run the corresponding node server/main.ts command first"}
    </div>
  );
}

export function TableScroll({
  children,
  class: cls,
}: {
  children?: unknown;
  class?: string;
}) {
  return (
    <div class={cn("scroll-slim max-w-full overflow-x-auto wrap-normal", cls)}>
      {children}
    </div>
  );
}

export function Tbl({
  children,
  class: cls,
}: {
  children?: unknown;
  class?: string;
}) {
  return (
    <table
      class={cn(
        "w-full border-collapse text-[13px] leading-5 [&_tbody_tr:last-child_td]:border-b-0",
        cls,
      )}
    >
      {children}
    </table>
  );
}

export function Th({
  children,
  class: cls,
}: {
  children?: unknown;
  class?: string;
}) {
  return (
    <th
      class={cn(
        "border-b border-outline-variant bg-surface-container-low px-3 py-3 text-left text-label-medium font-semibold whitespace-nowrap text-on-surface-variant",
        cls,
      )}
    >
      {children}
    </th>
  );
}

export interface TdProps {
  children?: unknown;
  class?: string;
  num?: boolean;
  colSpan?: number;
}

export function Td({ children, class: cls, num, colSpan }: TdProps) {
  return (
    <td
      colSpan={colSpan}
      class={cn(
        "border-b border-outline-variant/70 px-3 py-3 text-left align-middle text-on-surface",
        num && "num",
        cls,
      )}
    >
      {children}
    </td>
  );
}

export interface TrProps {
  children?: unknown;
  bad?: boolean;
  class?: string;
}

export function Tr({ children, bad, class: cls }: TrProps) {
  return (
    <tr
      class={cn(
        "transition-colors duration-150 hover:bg-on-surface/4",
        bad && "bg-error-container/50 hover:bg-error-container/70",
        cls,
      )}
    >
      {children}
    </tr>
  );
}

export interface ScoreCellProps {
  v?: number | null;
  redLine?: number | null;
}

export function ScoreCell({ v, redLine }: ScoreCellProps) {
  const width = Math.max(3, Math.round((v ?? 0) * 100));
  const hasLine = redLine !== null && redLine !== undefined;
  const tone = !hasLine
    ? "bg-primary"
    : (v ?? 0) >= redLine
      ? "bg-success"
      : "bg-error";
  return (
    <Td num>
      <div class="flex items-center justify-end gap-2">
        <span class="tabular-nums">
          {v === null || v === undefined ? "—" : v.toFixed(3)}
        </span>
        <span class="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
          <span
            class={cn(
              "block h-full rounded-full transition-[width] duration-500 ease-decel",
              tone,
            )}
            style={{ width: `${width}%` }}
          />
        </span>
      </div>
    </Td>
  );
}

export function KvBox({ label, value }: { label: unknown; value: unknown }) {
  return (
    <div class="min-w-22 rounded-md bg-surface-container-high px-3 py-2 text-label-small text-on-surface-variant">
      <b class="block text-title-medium font-medium text-on-surface tabular-nums">
        {value}
      </b>
      {label}
    </div>
  );
}

export function KvRow({ children }: { children?: unknown }) {
  return <div class="mt-3 flex flex-wrap gap-2">{children}</div>;
}

export interface SectionHeadProps {
  children?: unknown;
  unit?: string;
  class?: string;
}

export function SectionHead({ children, unit, class: cls }: SectionHeadProps) {
  return (
    <div class={cn("mt-5 mb-1.5 text-title-small text-on-surface", cls)}>
      {children}
      {unit ? (
        <span class="ml-1.5 text-label-small font-normal text-on-surface-variant">
          {unit}
        </span>
      ) : null}
    </div>
  );
}

export function PageLoading({ label }: { label?: string }) {
  return (
    <div class="flex flex-col items-center justify-center gap-2 py-14">
      <lottie-anim
        src="/lottie/yarn.lottie"
        loop
        autoplay
        class="h-16 w-16"
      ></lottie-anim>
      <p class="text-body-small text-on-surface-variant">
        {label ?? "Loading…"}
      </p>
    </div>
  );
}
