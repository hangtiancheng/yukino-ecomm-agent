import { createRef, nothing, property, state } from "@yukino.js/lit-jsx";
import { animate } from "motion";

import { cn } from "~/lib/cn";
import { LightElement } from "~/lib/light-element";
import { EASE_ACCEL, EASE_DECEL, fxEnter, fxOut } from "~/lib/motion";

export abstract class ModalShell extends LightElement {
  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) onClose?: () => void;

  @state() protected visible = false;
  protected backdropRef = createRef<HTMLDivElement>();
  protected cardRef = createRef<HTMLDivElement>();
  private keyHandler = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      this.onClose?.();
    }
  };

  protected override updated(
    changed: Map<string | number | symbol, unknown>,
  ): void {
    if (!changed.has("open")) {
      return;
    }
    if (this.open) {
      this.visible = true;
      void this.updateComplete.then(() => {
        const backdrop = this.backdropRef.value;
        const card = this.cardRef.value;
        if (backdrop) {
          fxEnter(backdrop, { duration: 0.2 });
        }
        if (card) {
          card.focus({ preventScroll: true });
          animate(
            card,
            { opacity: [0, 1], scale: [0.92, 1], y: [20, 0] },
            { duration: 0.3, ease: EASE_DECEL },
          );
        }
      });
      document.addEventListener("keydown", this.keyHandler);
    } else if (this.visible) {
      document.removeEventListener("keydown", this.keyHandler);
      void this.close();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener("keydown", this.keyHandler);
  }

  private async close(): Promise<void> {
    const backdrop = this.backdropRef.value;
    const card = this.cardRef.value;
    const outs: Promise<void>[] = [];
    if (backdrop) {
      outs.push(fxOut(backdrop, { duration: 0.2 }));
    }
    if (card) {
      outs.push(
        animate(
          card,
          { opacity: [1, 0], scale: [1, 0.95], y: [0, 10] },
          { duration: 0.2, ease: EASE_ACCEL },
        ).then(() => undefined),
      );
    }
    await Promise.all(outs);
    if (!this.open) {
      this.visible = false;
    }
  }

  protected abstract dialogTitle(): string;
  protected abstract dialogSub(): string;
  protected abstract dialogBody(): unknown;

  protected cardMaxW = "max-w-[440px]";

  protected override render() {
    if (!this.visible) {
      return nothing;
    }
    return (
      <div
        ref={this.backdropRef}
        class="fixed inset-0 z-50 flex items-end justify-center bg-scrim/25 backdrop-blur-[3px] sm:items-center sm:p-5 dark:bg-scrim/65"
        onClick={(e: MouseEvent) => {
          if (e.target === e.currentTarget) {
            this.onClose?.();
          }
        }}
      >
        <div
          ref={this.cardRef}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-label={this.dialogTitle()}
          class={cn(
            "scroll-slim max-h-[90dvh] w-full min-w-0 overflow-y-auto overscroll-contain rounded-2xl border border-outline-variant/70 bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] wrap-anywhere shadow-e5 max-sm:rounded-b-none sm:p-6 max-sm:[&_input]:text-base max-sm:[&_select]:text-base max-sm:[&_textarea]:text-base",
            this.cardMaxW,
          )}
        >
          <h3 class="text-title-large font-semibold text-on-surface">
            {this.dialogTitle()}
          </h3>
          <p class="mt-2 mb-5 text-body-medium leading-6 text-on-surface-variant">
            {this.dialogSub()}
          </p>
          {this.dialogBody()}
        </div>
      </div>
    );
  }
}
