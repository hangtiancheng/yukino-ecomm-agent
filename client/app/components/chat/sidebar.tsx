import {
  createRef,
  customElement,
  nothing,
  property,
  state,
} from "@yukino.js/lit-jsx";
import { animate } from "motion";

import { Brand } from "~/components/brand";
import { Btn } from "~/components/ui";
import { cn } from "~/lib/cn";
import { Icon } from "~/lib/icons";
import { LightElement } from "~/lib/light-element";
import {
  EASE_ACCEL,
  enterOnce,
  fxEnter,
  fxOut,
  softSpring,
} from "~/lib/motion";
import type { ConversationItem } from "~/lib/types";

function ConvList(opts: {
  items: ConversationItem[];
  current: number | null;
  busy: boolean;
  onSwitch: (id: number) => void;
}) {
  const { items, current, busy, onSwitch } = opts;
  if (!items.length) {
    return (
      <div class="mx-2 mt-4 flex flex-col items-center gap-2 rounded-lg border border-dashed border-outline-variant px-3 py-6 text-center text-body-small leading-5 text-on-surface-variant">
        <Icon
          name="messages-square"
          class="mb-1 size-7 text-outline"
          strokeWidth={1.6}
        />
        <span>No conversations yet</span>
      </div>
    );
  }
  return (
    <div class="flex flex-col gap-1">
      {items.map((it, i) => (
        <Btn
          variant="ghost"
          size="custom"
          disabled={busy}
          ref={(el: Element | undefined) => {
            enterOnce(el, {
              x: -10,
              duration: 0.3,
              delay: Math.min(i * 0.03, 0.3),
            });
          }}
          class={cn(
            "w-full min-w-0 flex-col items-stretch! gap-1! rounded-md px-3 py-2.5 text-left transition-all duration-200",
            current === it.id
              ? "bg-primary-container/75 hover:bg-primary-container"
              : "hover:bg-on-surface/8",
            busy && "cursor-not-allowed opacity-60",
          )}
          onClick={() => {
            onSwitch(it.id);
          }}
        >
          <div
            class={cn(
              "flex items-center gap-2 text-label-large",
              current === it.id
                ? "text-on-secondary-container"
                : "text-on-surface",
            )}
          >
            <span class="tabular-nums">#{it.id}</span>
            {it.has_summary ? (
              <span class="rounded-full bg-tertiary-container px-2 py-px text-[10px] font-medium text-on-tertiary-container">
                Summarized
              </span>
            ) : null}
          </div>
          <div
            class={cn(
              "mt-0.5 truncate text-body-small",
              current === it.id
                ? "text-on-secondary-container/75"
                : "text-on-surface-variant",
            )}
          >
            {it.preview ?? ""}
          </div>
        </Btn>
      ))}
    </div>
  );
}

@customElement("conv-sidebar")
export class ConvSidebar extends LightElement {
  @property({ attribute: false }) items: ConversationItem[] = [];
  @property({ attribute: false }) current: number | null = null;
  @property({ type: Boolean }) busy = false;
  @property({ attribute: false }) onSwitch?: (id: number) => void;

  @property({ attribute: false }) onNewChat?: () => void;
  protected override render() {
    return (
      <aside class="flex h-full w-64 flex-col border-r border-outline-variant bg-surface-container-low lg:w-72">
        <div class="flex h-[69px] items-center px-5">
          <Brand />
        </div>
        <Btn
          class="mx-4 mt-3"
          variant="go"
          disabled={this.busy}
          onClick={() => {
            this.onNewChat?.();
          }}
        >
          <Icon name="plus" class="size-5" />
          New chat
        </Btn>
        <div class="mt-8 flex items-center gap-2 px-5 text-title-small font-semibold text-on-surface-variant">
          <Icon name="history" class="size-4.5" />
          History
        </div>
        <div class="scroll-slim flex-1 overflow-y-auto px-2 pt-2 pb-2.5">
          {ConvList({
            items: this.items,
            current: this.current,
            busy: this.busy,
            onSwitch: (id) => {
              this.onSwitch?.(id);
            },
          })}
        </div>
      </aside>
    );
  }
}

@customElement("mobile-drawer")
export class MobileDrawer extends LightElement {
  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) onClose?: () => void;
  @property({ attribute: false }) items: ConversationItem[] = [];
  @property({ attribute: false }) current: number | null = null;
  @property({ type: Boolean }) busy = false;
  @property({ attribute: false }) onSwitch?: (id: number) => void;
  @property({ attribute: false }) onNewChat?: () => void;

  @state() private visible = false;
  private backdropRef = createRef<HTMLDivElement>();
  private panelRef = createRef<HTMLDivElement>();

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
        const panel = this.panelRef.value;
        if (backdrop) {
          fxEnter(backdrop, { duration: 0.2 });
        }
        if (panel) {
          panel.focus({ preventScroll: true });
          animate(panel, { x: [-320, 0] }, softSpring);
        }
      });
    } else if (this.visible) {
      void this.close();
    }
  }

  private async close(): Promise<void> {
    const backdrop = this.backdropRef.value;
    const panel = this.panelRef.value;
    const outs: Promise<void>[] = [];
    if (backdrop) {
      outs.push(fxOut(backdrop, { duration: 0.2 }));
    }
    if (panel) {
      outs.push(
        animate(
          panel,
          { x: [0, -320] },
          { duration: 0.25, ease: EASE_ACCEL },
        ).then(() => undefined),
      );
    }
    await Promise.all(outs);
    if (!this.open) {
      this.visible = false;
    }
  }

  protected override render() {
    if (!this.visible) {
      return nothing;
    }
    return (
      <div
        ref={this.backdropRef}
        class="fixed inset-0 z-50 bg-scrim/25 backdrop-blur-sm md:hidden dark:bg-scrim/65"
        onClick={() => {
          this.onClose?.();
        }}
      >
        <div
          ref={this.panelRef}
          class="flex h-full w-75 max-w-[95vw] flex-col rounded-r-xl bg-surface-container-low pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-e5"
          role="dialog"
          tabIndex={-1}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === "Escape") {
              this.onClose?.();
            }
          }}
          aria-label="Conversation history"
          aria-modal="true"
          onClick={(e: MouseEvent) => {
            e.stopPropagation();
          }}
        >
          <div class="flex items-center justify-between px-3 pt-4 pb-3">
            <Brand />
            <Btn
              variant="ghost"
              size="icon"
              onClick={() => {
                this.onClose?.();
              }}
              aria-label="Close conversation list"
              class="text-on-surface-variant transition-colors duration-200 hover:bg-on-surface/8"
            >
              <Icon name="x" class="h-4.5 w-4.5" />
            </Btn>
          </div>
          <div class="scroll-slim flex-1 overflow-y-auto px-2 pt-2 pb-2.5">
            {ConvList({
              items: this.items,
              current: this.current,
              busy: this.busy,
              onSwitch: (id) => {
                this.onSwitch?.(id);
                this.onClose?.();
              },
            })}
          </div>
          <div class="p-3">
            <Btn
              variant="go"
              disabled={this.busy}
              class="w-full"
              onClick={() => {
                if (this.busy) {
                  return;
                }
                this.onNewChat?.();
                this.onClose?.();
              }}
            >
              <Icon name="plus" class="h-4.5 w-4.5" />
              New chat
            </Btn>
          </div>
        </div>
      </div>
    );
  }
}
