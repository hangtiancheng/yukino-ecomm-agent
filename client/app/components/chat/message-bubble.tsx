import { customElement, nothing, property, state } from "@yukino.js/lit-jsx";

import type { BotMsg, Msg } from "./chat-state";

import { Btn } from "~/components/ui";
import { cn } from "~/lib/cn";
import { Icon } from "~/lib/icons";
import { LightElement } from "~/lib/light-element";
import { Markdown } from "~/lib/markdown";
import { enterOnce } from "~/lib/motion";
import type { Citation, Order, TicketPreview } from "~/lib/types";

const TICKET_TYPE_LABEL: Record<string, string> = {
  after_sales: "After-sales",
  complaint: "Complaint",
  inquiry: "Inquiry",
};

export interface BubbleCallbacks {
  onCite: (c: Citation, el: HTMLElement) => void;
  onFeedback: (id: number, rating: "up" | "down") => void;
  onTransfer: () => void;
  onCreateTicket: (msgId: number) => void;
  onRefund: (msgId: number, draft: { order_id?: string }) => void;
  onPickOrderResume: (msgId: number, o: Order) => void;
  onPickOrderAsk: (msgId: number, o: Order) => void;
  onConfirmTicket: (msgId: number, confirmed: boolean) => void;
}

function TypingDots() {
  return (
    <span class="flex items-center gap-1.5 py-1.5">
      {[0, 1, 2].map((i) => (
        <span
          class="typing-dot h-2 w-2 rounded-full bg-primary"
          style={{ animationDelay: `${String(i * 0.16)}s` }}
        />
      ))}
    </span>
  );
}

@customElement("message-bubble")
export class MessageBubble extends LightElement {
  @property({ attribute: false }) msg?: Msg;
  @property({ attribute: false }) cb?: BubbleCallbacks;

  @state() private pickedOrder: string | null = null;
  @state() private transferred = false;

  override connectedCallback(): void {
    super.connectedCallback();
    enterOnce(this, { y: 12, duration: 0.3 });
  }

  private fbBtn(opts: {
    down?: boolean;
    active: boolean;
    dim: boolean;
    disabled: boolean;
    label: string;
    onClick: () => void;
  }) {
    const { down, active, dim, disabled, label, onClick } = opts;
    return (
      <Btn
        size="custom"
        variant="ghost"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        class={cn(
          "size-11 rounded-full disabled:opacity-100! sm:size-9",
          active
            ? "bg-primary-container text-primary hover:bg-primary-container-hover"
            : "text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface",
          dim && "opacity-40",
          disabled && !active && "cursor-default",
        )}
      >
        <Icon name={down ? "thumbs-down" : "thumbs-up"} class="h-4.5 w-4.5" />
      </Btn>
    );
  }

  private feedbackBar(m: BotMsg) {
    const given = m.feedback;
    return (
      <div class="mt-2 flex items-center gap-1.5">
        {this.fbBtn({
          active: given === "up",
          dim: given === "down",
          disabled: given !== undefined,
          label: "This reply was helpful",
          onClick: () => {
            this.cb?.onFeedback(m.id, "up");
          },
        })}
        {this.fbBtn({
          down: true,
          active: given === "down",
          dim: given === "up",
          disabled: given !== undefined,
          label: "This reply was not helpful",
          onClick: () => {
            this.cb?.onFeedback(m.id, "down");
          },
        })}
        {given ? (
          <span
            ref={(el: Element | undefined) => {
              enterOnce(el, { x: -6, duration: 0.25 });
            }}
            class="ml-1 text-label-small text-on-surface-variant"
          >
            Thanks for your feedback!
          </span>
        ) : null}
      </div>
    );
  }

  private orderCards(
    orders: Order[],
    decided: boolean | undefined,
    onPick: (o: Order) => void,
  ) {
    const locked = decided || this.pickedOrder !== null;
    return (
      <div>
        <div class="text-body-medium text-on-surface">
          {orders.length
            ? "Please select the order you'd like to handle:"
            : "No selectable orders found. Please provide the order number directly."}
        </div>
        {orders.length ? (
          <div class="mt-2.5 flex flex-col gap-2">
            {orders.map((o) => (
              <Btn
                size="custom"
                variant="ghost"
                disabled={locked}
                class={cn(
                  "block! min-w-0 rounded-md border px-4 py-3 text-left disabled:opacity-100!",
                  this.pickedOrder === o.order_id
                    ? "border-primary bg-primary-container/45 shadow-e1"
                    : "border-outline-variant bg-card hover:border-primary hover:shadow-e1",
                  locked && this.pickedOrder !== o.order_id && "opacity-50",
                  locked && "cursor-not-allowed",
                )}
                onClick={() => {
                  this.pickedOrder = o.order_id;
                  onPick(o);
                }}
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-title-small text-on-surface">
                    Order {o.order_id}
                  </span>
                  {this.pickedOrder === o.order_id ? (
                    <span
                      ref={(el: Element | undefined) => {
                        enterOnce(el, { scale: 0, duration: 0.3 });
                      }}
                      class="grid place-items-center text-primary"
                    >
                      <Icon name="circle-check" class="h-5 w-5" />
                    </span>
                  ) : null}
                </div>
                <div class="mt-0.5 text-body-small text-on-surface">
                  {o.product ?? ""}
                </div>
                <div class="mt-0.5 text-label-small text-on-surface-variant">
                  {(o.status ?? "") + " · ¥" + String(o.amount ?? "")}
                </div>
              </Btn>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  private ticketConfirm(
    preview: TicketPreview,
    decided: boolean | undefined,
    m: BotMsg,
  ) {
    return (
      <div
        class={cn(
          "mt-3 rounded-lg border border-outline-variant bg-card p-4 transition-opacity",
          decided && "opacity-70",
        )}
      >
        <div class="mb-2 flex items-center gap-2 text-title-small text-on-surface">
          <span class="grid h-7 w-7 place-items-center rounded-full bg-primary-container text-primary">
            <Icon name="clipboard-list" class="h-4 w-4" />
          </span>
          Ticket preview
        </div>
        <div class="flex gap-2 text-body-small">
          <span class="shrink-0 text-on-surface-variant">Ticket type</span>
          <span class="text-on-surface">
            {preview.ticket_type
              ? (TICKET_TYPE_LABEL[preview.ticket_type] ?? preview.ticket_type)
              : "Inquiry"}
          </span>
        </div>
        <div class="mt-1.5 flex gap-2 text-body-small">
          <span class="shrink-0 text-on-surface-variant">Description</span>
          <span class="wrap-break-word text-on-surface">
            {preview.description ?? ""}
          </span>
        </div>
        <div class="mt-3.5 flex flex-wrap gap-2">
          <Btn
            size="sm"
            variant="go"
            disabled={decided}
            onClick={() => {
              this.cb?.onConfirmTicket(m.id, true);
            }}
          >
            Confirm & submit
          </Btn>
          <Btn
            size="sm"
            variant="text"
            disabled={decided}
            onClick={() => {
              this.cb?.onConfirmTicket(m.id, false);
            }}
          >
            Cancel
          </Btn>
        </div>
      </div>
    );
  }

  private actionBar(m: BotMsg) {
    const buttons: unknown[] = [];
    const extras: unknown[] = [];
    for (const a of m.actions) {
      if (a.type === "select_order") {
        extras.push(
          this.orderCards(a.orders ?? [], m.decided, (o) => {
            this.cb?.onPickOrderAsk(m.id, o);
          }),
        );
        continue;
      }
      if (a.type === "transfer_human") {
        buttons.push(
          <Btn
            size="sm"
            variant="tonal"
            disabled={this.transferred}
            onClick={() => {
              this.transferred = true;
              this.cb?.onTransfer();
            }}
          >
            Transfer to a human agent
          </Btn>,
        );
      } else if (a.type === "create_ticket") {
        buttons.push(
          <Btn
            size="sm"
            variant="tonal"
            disabled={m.acted}
            onClick={() => {
              this.cb?.onCreateTicket(m.id);
            }}
          >
            Create ticket
          </Btn>,
        );
      } else if (a.type === "refund_form") {
        buttons.push(
          <Btn
            size="sm"
            variant="tonal"
            disabled={m.acted}
            onClick={() => {
              this.cb?.onRefund(m.id, a.draft ?? {});
            }}
          >
            Submit refund ticket
          </Btn>,
        );
      }
    }
    return (
      <>
        {extras}
        {buttons.length ? (
          <div
            ref={(el: Element | undefined) => {
              enterOnce(el, { y: 6, duration: 0.3 });
            }}
            class="mt-3 flex flex-wrap gap-2"
          >
            {buttons}
          </div>
        ) : null}
      </>
    );
  }

  protected override render() {
    const msg = this.msg;
    if (!msg) {
      return nothing;
    }
    if (msg.role === "user") {
      return (
        <div class="flex items-end justify-end">
          <div class="max-w-[95%] min-w-0 rounded-lg rounded-br-xs bg-primary-container px-4 py-2.5 text-[15px] leading-relaxed font-medium wrap-anywhere wrap-break-word whitespace-pre-wrap text-on-primary-container sm:max-w-[74%]">
            {msg.text}
          </div>
        </div>
      );
    }
    const m = msg;
    const citeMap =
      !m.streaming && m.citations.length
        ? new Map(m.citations.map((c) => [String(c.n), c]))
        : undefined;
    return (
      <div class="flex items-start justify-start gap-2.5">
        <div class="hidden h-9 w-9 shrink-0 place-items-center rounded-2xl bg-primary-container shadow-e1 sm:grid">
          <Icon name="cat" class="h-5 w-5 text-primary" strokeWidth={1.6} />
        </div>
        <div
          class={cn(
            "max-w-[95%] min-w-0 rounded-lg rounded-tl-xs border border-outline-variant/60 px-4 py-3 text-[15px] leading-relaxed wrap-anywhere shadow-e1 sm:max-w-[78%]",
            m.error
              ? "border-error-container bg-error-container text-on-error-container"
              : "bg-card text-on-surface",
          )}
        >
          {m.error ??
            (m.plain ? (
              <span class="wrap-break-word whitespace-pre-wrap">{m.raw}</span>
            ) : (
              <>
                {m.tools.length ? (
                  <div class="mb-2 flex flex-col items-start gap-1.5">
                    {m.tools.map((t) => (
                      <span
                        ref={(el: Element | undefined) => {
                          enterOnce(el, { scale: 0.9, duration: 0.2 });
                        }}
                        class="inline-flex items-center gap-1.5 rounded-full bg-primary-container/70 px-2.5 py-1 text-label-small font-medium text-on-primary-container"
                      >
                        <Icon name="wrench" class="h-3 w-3" />
                        Called {t}
                      </span>
                    ))}
                  </div>
                ) : null}
                {m.interrupt ? (
                  m.interrupt.kind === "confirm_ticket" ? (
                    this.ticketConfirm(m.interrupt.preview ?? {}, m.decided, m)
                  ) : (
                    this.orderCards(
                      m.interrupt.orders ?? [],
                      m.decided,
                      (o) => {
                        this.cb?.onPickOrderResume(m.id, o);
                      },
                    )
                  )
                ) : (
                  <>
                    {m.streaming && m.raw === "" ? (
                      <TypingDots />
                    ) : m.raw === "" ? (
                      <span class="text-on-surface-variant">(No reply)</span>
                    ) : (
                      <Markdown
                        text={m.raw}
                        citations={citeMap}
                        onCite={(c, el) => {
                          this.cb?.onCite(c, el);
                        }}
                      />
                    )}
                    {!m.streaming && m.actions.length
                      ? this.actionBar(m)
                      : null}
                    {!m.streaming && m.raw !== "" ? this.feedbackBar(m) : null}
                  </>
                )}
              </>
            ))}
        </div>
      </div>
    );
  }
}
