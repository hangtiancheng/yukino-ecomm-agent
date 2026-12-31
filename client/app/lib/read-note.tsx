import { cn } from "./cn";

const NUM_RE = /(?<![A-Za-z@_.\-\d])\d+(?:,\d{3})*(?:\.\d+)?%?(?![A-Za-z_])/g;

function boldNumbers(s: string): unknown[] {
  const parts: unknown[] = [];
  let last = 0;
  NUM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NUM_RE.exec(s)) !== null) {
    if (m.index > last) {
      parts.push(s.slice(last, m.index));
    }
    parts.push(<b>{m[0]}</b>);
    last = m.index + m[0].length;
  }
  if (last < s.length) {
    parts.push(s.slice(last));
  }
  return parts;
}

export interface ReadNoteProps {
  note?: string | null;
  fallback: unknown;
  class?: string;
}

export function ReadNote({ note, fallback, class: cls }: ReadNoteProps) {
  return (
    <div
      class={cn(
        "mt-3 rounded-lg bg-secondary-container px-4 py-3 text-body-small leading-relaxed text-on-secondary-container [&_b]:font-semibold",
        cls,
      )}
    >
      <span class="mr-2 inline-block rounded-full bg-primary-container px-2.5 py-0.5 align-middle text-[11px] font-medium text-on-primary-container">
        Insight
      </span>
      {note ? boldNumbers(note) : fallback}
    </div>
  );
}
