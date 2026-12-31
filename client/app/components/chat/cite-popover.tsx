import {
  createRef,
  customElement,
  nothing,
  property,
  state,
} from "@yukino.js/lit-jsx";

import { LightElement } from "~/lib/light-element";
import { fxEnter } from "~/lib/motion";
import type { Citation } from "~/lib/types";

export interface CiteTarget {
  c: Citation;
  rect: DOMRect;
}

@customElement("cite-popover")
export class CitePopover extends LightElement {
  @property({ attribute: false }) target: CiteTarget | null = null;
  @property({ attribute: false }) onClose?: () => void;

  @state() private pos: { left: number; top: number; width: number } | null =
    null;
  private popRef = createRef<HTMLDivElement>();

  private onDoc = (e: MouseEvent): void => {
    const pop = this.popRef.value;
    if (e.target instanceof Node && pop?.contains(e.target)) {
      return;
    }
    this.onClose?.();
  };
  private onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      this.onClose?.();
    }
  };
  private onWin = (e: Event): void => {
    if (e.target instanceof Node && this.popRef.value?.contains(e.target)) {
      return;
    }
    this.onClose?.();
  };

  protected override updated(
    changed: Map<string | number | symbol, unknown>,
  ): void {
    if (!changed.has("target")) {
      return;
    }
    if (!this.target) {
      this.pos = null;
      this.detach();
      return;
    }
    void this.updateComplete.then(() => {
      this.measure();
      const pop = this.popRef.value;
      if (pop) {
        fxEnter(pop, { y: -6, scale: 0.96, duration: 0.2 });
      }
    });
    this.attach();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.detach();
  }

  private attach(): void {
    this.detach();
    document.addEventListener("mousedown", this.onDoc);
    document.addEventListener("keydown", this.onKey);
    window.addEventListener("resize", this.onWin);
    window.addEventListener("scroll", this.onWin, true);
  }

  private detach(): void {
    document.removeEventListener("mousedown", this.onDoc);
    document.removeEventListener("keydown", this.onKey);
    window.removeEventListener("resize", this.onWin);
    window.removeEventListener("scroll", this.onWin, true);
  }

  private measure(): void {
    if (!this.target) {
      return;
    }
    const r = this.target.rect;
    const pw = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - pw - 12));
    let top = r.bottom + 6;
    const ph = this.popRef.value?.offsetHeight ?? 220;
    if (top + ph > window.innerHeight - 12) {
      top = Math.max(12, r.top - ph - 6);
    }
    this.pos = { left, top, width: pw };
  }

  protected override render() {
    if (!this.target) {
      return nothing;
    }
    const c = this.target.c;
    const pos = this.pos;
    return (
      <div
        ref={this.popRef}
        class="scroll-slim fixed z-50 max-h-[50dvh] overflow-y-auto overscroll-contain rounded-lg border border-outline-variant bg-card p-4 text-body-small leading-relaxed wrap-anywhere text-on-surface shadow-e4"
        style={
          pos
            ? {
                left: `${String(pos.left)}px`,
                top: `${String(pos.top)}px`,
                width: `${String(pos.width)}px`,
              }
            : { left: "0", top: "0", visibility: "hidden" }
        }
      >
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-medium text-on-primary-container">
            {"Source [" + String(c.n) + "]"}
          </span>
          {c.content_type ? (
            <span class="text-label-small text-on-surface-variant">
              {c.content_type}
            </span>
          ) : null}
        </div>
        <div class="text-label-medium wrap-break-word text-primary">
          {c.section_path ?? "Source"}
        </div>
        {c.question ? (
          <div class="mt-2 font-medium text-on-surface">{c.question}</div>
        ) : null}
        <div class="mt-1.5 wrap-break-word whitespace-pre-wrap text-on-surface-variant">
          {c.answer ?? ""}
        </div>
      </div>
    );
  }
}
