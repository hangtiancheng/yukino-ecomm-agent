import { createRef, customElement, state } from "@yukino.js/lit-jsx";

import "~/components/chat/cite-popover";
import "~/components/chat/message-bubble";
import "~/components/chat/modals";
import "~/components/chat/sidebar";
import { YukinoIllustration } from "~/components/brand";
import "~/components/theme-toggle";
import {
  CONV_KEY,
  REPLAY_ACTIONS,
  SUGGESTIONS,
  getUserId,
  savedConversation,
  type BotMsg,
  type Msg,
} from "~/components/chat/chat-state";
import type { CiteTarget } from "~/components/chat/cite-popover";
import type { BubbleCallbacks } from "~/components/chat/message-bubble";
import { toast } from "~/components/toast";
import { Btn } from "~/components/ui";
import { api, jsonPost, errMsg } from "~/lib/api";
import { Icon } from "~/lib/icons";
import { LightElement } from "~/lib/light-element";
import { enterOnce } from "~/lib/motion";
import { readSSEStream } from "~/lib/sse";
import type { ConversationItem, HistoryMessage } from "~/lib/types";

@customElement("chat-page")
export class ChatPage extends LightElement {
  @state() private messages: Msg[] = [];
  @state() private busy = false;
  @state() private conversations: ConversationItem[] = [];
  @state() private conversationId: number | null = null;
  @state() private collapsed = false;
  @state() private drawer = false;
  @state() private cite: CiteTarget | null = null;
  @state() private ticketFor: number | null = null;
  @state() private refundFor: { msgId: number; order: string } | null = null;

  private nextId = 1;
  private historyRequest = 0;
  private listRequest = 0;
  private busyFlag = false;
  private listRef = createRef<HTMLDivElement>();
  private inputRef = createRef<HTMLTextAreaElement>();

  private cb: BubbleCallbacks = {
    onCite: (c, el) => {
      this.cite = { c, rect: el.getBoundingClientRect() };
    },
    onFeedback: (id, rating) => {
      this.giveFeedback(id, rating);
    },
    onTransfer: () => {
      this.transferHuman();
    },
    onCreateTicket: (msgId) => {
      this.ticketFor = msgId;
    },
    onRefund: (msgId, draft) => {
      this.refundFor = { msgId, order: draft.order_id ?? "" };
    },
    onPickOrderResume: (msgId, o) => {
      this.markDecided(msgId);
      void this.resume("I choose order " + o.order_id, {
        order_id: o.order_id,
      });
    },
    onPickOrderAsk: (msgId, o) => {
      this.markDecided(msgId);
      void this.send("Look up order " + o.order_id);
    },
    onConfirmTicket: (msgId, confirmed) => {
      this.markDecided(msgId);
      void this.resume(
        confirmed ? "Confirm ticket submission" : "Cancel ticket creation",
        { confirmed },
      );
    },
  };

  override connectedCallback(): void {
    super.connectedCallback();
    document.title = "Yukino Ecomm · AI Assistant";
    const cid = savedConversation();
    if (cid) {
      void this.switchConversation(cid);
    } else {
      void this.loadConversations();
    }
  }

  protected override updated(
    changed: Map<string | number | symbol, unknown>,
  ): void {
    if (changed.has("messages")) {
      const el = this.listRef.value;
      if (el) {
        el.scrollTop = this.messages.length ? el.scrollHeight : 0;
      }
    }
    if (
      changed.has("busy") &&
      !this.busy &&
      matchMedia("(pointer: fine)").matches
    ) {
      this.inputRef.value?.focus();
    }
  }

  private growInput(): void {
    const el = this.inputRef.value;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${String(Math.min(el.scrollHeight, 128))}px`;
    }
  }

  private persistConvId(id: number | null): void {
    try {
      if (id === null) {
        localStorage.removeItem(CONV_KEY);
      } else {
        localStorage.setItem(CONV_KEY, String(id));
      }
    } catch {
      /* Browser storage is optional. */
    }
    this.conversationId = id;
  }

  private async loadConversations(): Promise<void> {
    const request = ++this.listRequest;
    try {
      const d = await api<{ items: ConversationItem[] }>(
        "/api/conversations?user_id=" + encodeURIComponent(getUserId()),
      );
      if (request !== this.listRequest) {
        return;
      }
      this.conversations = d.items ?? [];
    } catch {
      // sidebar history is best-effort; keep the current list on failure
    }
  }

  private updateBot(id: number, fn: (m: BotMsg) => BotMsg): void {
    this.messages = this.messages.map((m) =>
      m.id === id && m.role === "bot" ? fn(m) : m,
    );
  }

  private mkBot(): BotMsg {
    return {
      id: this.nextId++,
      role: "bot",
      raw: "",
      tools: [],
      citations: [],
      actions: [],
      streaming: true,
    };
  }

  private async streamInto(
    botId: number,
    doFetch: () => Promise<Response>,
  ): Promise<void> {
    try {
      const resp = await doFetch();
      await readSSEStream(resp, {
        delta: (d) => {
          this.updateBot(botId, (m) => ({ ...m, raw: m.raw + d }));
        },
        tool: (name) => {
          this.updateBot(botId, (m) => ({ ...m, tools: [...m.tools, name] }));
        },
        citations: (items) => {
          this.updateBot(botId, (m) => ({ ...m, citations: items }));
        },
        actions: (items) => {
          this.updateBot(botId, (m) => ({ ...m, actions: items }));
        },
        interrupt: (data) => {
          if (data.conversation_id) {
            this.persistConvId(data.conversation_id);
          }
          this.updateBot(botId, (m) => ({
            ...m,
            interrupt: data,
            streaming: false,
          }));
        },
        done: (cid) => {
          this.persistConvId(cid);
        },
      });
      this.updateBot(botId, (m) => ({ ...m, streaming: false }));
    } catch (e) {
      this.updateBot(botId, (m) => ({
        ...m,
        streaming: false,
        error: errMsg(e) || "Reply failed, please try again",
        raw: "",
        tools: [],
      }));
    }
  }

  private async send(text: string): Promise<void> {
    const message = text.trim();
    if (!message || this.busyFlag) {
      return;
    }
    this.busyFlag = true;
    this.busy = true;
    const userMsg: Msg = { id: this.nextId++, role: "user", text: message };
    const botMsg = this.mkBot();
    const bid = botMsg.id;
    this.messages = [...this.messages, userMsg, botMsg];
    try {
      await this.streamInto(bid, () =>
        fetch(
          "/api/chat",
          jsonPost({
            user_id: getUserId(),
            message,
            conversation_id: this.conversationId,
          }),
        ),
      );
    } finally {
      this.busyFlag = false;
      this.busy = false;
      void this.loadConversations();
    }
  }

  private async resume(
    userText: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    if (this.busyFlag) {
      return;
    }
    this.busyFlag = true;
    this.busy = true;
    const userMsg: Msg = { id: this.nextId++, role: "user", text: userText };
    const botMsg = this.mkBot();
    const bid = botMsg.id;
    this.messages = [...this.messages, userMsg, botMsg];
    try {
      await this.streamInto(bid, () =>
        fetch(
          "/api/actions/resume",
          jsonPost({
            conversation_id: this.conversationId,
            ...payload,
          }),
        ),
      );
    } finally {
      this.busyFlag = false;
      this.busy = false;
    }
  }

  private transferHuman(): void {
    const sys: BotMsg = {
      id: this.nextId++,
      role: "bot",
      raw: "Transferred to a human agent",
      tools: [],
      citations: [],
      actions: [],
      streaming: false,
      plain: true,
    };
    const greet: BotMsg = {
      id: this.nextId++,
      role: "bot",
      raw: "Hi, I'm Yukino from customer support. How can I help you?",
      tools: [],
      citations: [],
      actions: [],
      streaming: false,
      plain: true,
    };
    this.messages = [...this.messages, sys, greet];
  }

  private pushSystem(text: string): void {
    const sys: BotMsg = {
      id: this.nextId++,
      role: "bot",
      raw: text,
      tools: [],
      citations: [],
      actions: [],
      streaming: false,
      plain: true,
    };
    this.messages = [...this.messages, sys];
  }

  private giveFeedback(botId: number, rating: "up" | "down"): void {
    const xs = this.messages;
    const idx = xs.findIndex((m) => m.id === botId);
    const target = xs[idx];
    if (target?.role !== "bot" || target.feedback) {
      return;
    }
    let question = "";
    for (let i = idx - 1; i >= 0; i--) {
      const m = xs[i];
      if (m?.role === "user") {
        question = m.text;
        break;
      }
    }
    this.updateBot(botId, (m) => ({ ...m, feedback: rating }));
    void api(
      "/api/feedback",
      jsonPost({
        conversation_id: this.conversationId,
        rating,
        question,
      }),
    ).catch((error: unknown) => {
      this.updateBot(botId, (m) => ({ ...m, feedback: undefined }));
      toast("Could not save feedback. " + errMsg(error), true);
    });
  }

  private markDecided(botId: number): void {
    this.updateBot(botId, (m) => ({ ...m, decided: true }));
  }

  private markActed(botId: number): void {
    this.updateBot(botId, (m) => ({ ...m, acted: true }));
  }

  private async switchConversation(cid: number): Promise<void> {
    if (this.busyFlag) {
      return;
    }
    if (cid === this.conversationId && this.messages.length > 0) {
      return;
    }
    const request = ++this.historyRequest;
    this.busy = true;
    this.messages = [];
    try {
      const d = await api<{ items: HistoryMessage[] }>(
        "/api/conversations/" +
          String(cid) +
          "/messages?user_id=" +
          encodeURIComponent(getUserId()),
      );
      if (request !== this.historyRequest) {
        return;
      }
      this.persistConvId(cid);
      const msgs: Msg[] = [];
      for (const m of d.items ?? []) {
        if (!m.content) {
          continue;
        }
        if (m.role === "user") {
          msgs.push({ id: this.nextId++, role: "user", text: m.content });
        } else {
          const hit = REPLAY_ACTIONS.find((ra) => m.content.trim() === ra.text);
          msgs.push({
            id: this.nextId++,
            role: "bot",
            raw: m.content,
            tools: [],
            citations: [],
            actions: hit ? hit.actions : [],
            streaming: false,
          });
        }
      }
      this.messages = msgs;
    } catch (e) {
      if (request !== this.historyRequest) {
        return;
      }
      this.persistConvId(null);
      toast("Could not restore conversation. " + errMsg(e), true);
    } finally {
      if (request === this.historyRequest) {
        this.busy = false;
      }
    }
    void this.loadConversations();
  }

  private newChat(): void {
    if (this.busyFlag) {
      return;
    }
    ++this.historyRequest;
    this.busy = false;
    this.persistConvId(null);
    this.messages = [];
    void this.loadConversations();
  }

  private submit(preset?: string): void {
    const el = this.inputRef.value;
    const message = (preset ?? el?.value ?? "").trim();
    if (!message || this.busy) {
      return;
    }
    if (el) {
      el.value = "";
      this.growInput();
    }
    void this.send(message);
  }

  private emptyState() {
    return (
      <div
        ref={(el: Element | undefined) => {
          enterOnce(el, { y: 8, duration: 0.35 });
        }}
        class="m-auto flex w-full max-w-[620px] flex-col items-center py-3 text-center [@media(max-height:640px)]:py-0"
      >
        <YukinoIllustration />
        <h1 class="mt-3 text-[28px] leading-tight font-bold tracking-tight sm:text-[36px]">
          Hi, I'm Yukino!
        </h1>
        <p class="mt-2 text-[15px] leading-6 text-on-surface-variant sm:text-[17px]">
          How can I help you today?
        </p>
        <div class="mt-6 grid w-full gap-2.5 sm:mt-9 sm:grid-cols-2 sm:gap-3 md:max-lg:[&_button]:px-2 md:max-lg:[&_button]:text-sm md:max-lg:[&_button>svg]:hidden [@media(max-height:640px)]:mt-3 [@media(max-height:640px)]:gap-2">
          {SUGGESTIONS.map((s) => (
            <Btn
              size="custom"
              variant="ghost"
              disabled={this.busy}
              class="group rounded-lg border border-outline-variant bg-card p-3 text-left text-[15px] shadow-e1 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-e2 sm:p-4 [@media(max-height:640px)]:py-1.5"
              onClick={() => {
                this.submit(s.prompt);
              }}
            >
              <span
                class={
                  "grid size-9 shrink-0 place-items-center rounded-md sm:size-10 " +
                  s.tone
                }
              >
                <Icon name={s.icon} class="size-5" />
              </span>
              <span class="ml-1 flex-1">{s.label}</span>
              <Icon
                name="arrow-up-right"
                class="size-4.5 text-outline group-hover:text-primary"
              />
            </Btn>
          ))}
        </div>
      </div>
    );
  }

  protected override render() {
    return (
      <div class="flex h-dvh w-full overflow-hidden bg-card">
        <conv-sidebar
          className={this.collapsed ? "hidden" : "shrink-0 max-md:hidden"}
          onNewChat={() => {
            this.newChat();
          }}
          items={this.conversations}
          current={this.conversationId}
          busy={this.busy}
          onSwitch={(id: number) => {
            void this.switchConversation(id);
          }}
        ></conv-sidebar>
        <div class="flex min-w-0 flex-1 flex-col">
          <header class="flex shrink-0 items-center gap-2 border-b border-outline-variant/80 px-2 py-2 pt-[max(.5rem,env(safe-area-inset-top))] sm:gap-3 sm:px-5 sm:py-3">
            <Btn
              variant="ghost"
              size="icon"
              class="text-on-surface-variant hover:bg-surface-container md:hidden"
              aria-label="Open conversation list"
              onClick={() => {
                this.drawer = true;
              }}
            >
              <Icon name="menu" />
            </Btn>
            <Btn
              variant="ghost"
              size="icon"
              class="text-on-surface-variant hover:bg-surface-container max-md:hidden"
              aria-label={this.collapsed ? "Show history" : "Hide history"}
              aria-expanded={!this.collapsed}
              onClick={() => {
                this.collapsed = !this.collapsed;
              }}
            >
              <Icon name="panel-left" />
            </Btn>
            <span class="h-5 w-px bg-outline-variant max-md:hidden" />
            <span class="truncate text-title-medium font-semibold">
              Yukino<span class="max-sm:hidden"> AI</span>
            </span>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-success-container/60 px-2.5 py-1 text-label-medium text-success">
              <span class="size-1.5 rounded-full bg-emerald-500" />
              Online
            </span>
            <div class="flex-1" />
            <theme-toggle />
            <Btn
              variant="go"
              size="icon"
              aria-label="New chat"
              class={this.collapsed ? "" : "md:hidden"}
              disabled={this.busy}
              onClick={() => {
                this.newChat();
              }}
            >
              <Icon name="plus" />
            </Btn>
          </header>
          <div ref={this.listRef} class="scroll-slim flex-1 overflow-y-auto">
            <div class="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-5 px-3 pt-5 pb-2 sm:px-5 [@media(max-height:640px)]:pt-2">
              {this.messages.length === 0
                ? this.emptyState()
                : this.messages.map((m) => (
                    <message-bubble key={m.id} msg={m} cb={this.cb} />
                  ))}
            </div>
          </div>

          <footer class="shrink-0 px-3 pt-2 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
            <div class="mx-auto w-full max-w-3xl">
              <div class="flex items-end gap-2 rounded-xl border border-outline-variant bg-card py-2.5 pr-2.5 pl-3 shadow-[0_4px_24px_var(--e-key)] transition-[border-color,box-shadow] duration-200 focus-within:border-primary/45 focus-within:ring-3 focus-within:ring-primary/10 sm:pl-4">
                <textarea
                  ref={this.inputRef}
                  rows={1}
                  disabled={this.busy}
                  aria-label="Message"
                  placeholder="Ask Yukino anything…"
                  onInput={() => {
                    this.growInput();
                  }}
                  onKeyDown={(e: KeyboardEvent) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                      e.preventDefault();
                      this.submit();
                    }
                  }}
                  class="max-h-32 min-w-0 flex-1 resize-none border-none bg-transparent px-1 py-2.5 text-base leading-normal text-on-surface outline-none! placeholder:text-on-surface-variant disabled:opacity-60"
                />
                <Btn
                  variant="go"
                  size="icon"
                  aria-label="Send"
                  disabled={this.busy}
                  onClick={() => {
                    this.submit();
                  }}
                >
                  <Icon name="arrow-up" class="size-6" />
                </Btn>
              </div>
              <p class="mt-3 text-center text-body-small text-on-surface-variant max-[480px]:hidden [@media(max-height:640px)]:hidden">
                Yukino is an AI assistant. A human agent verifies order-specific
                questions.
              </p>
            </div>
          </footer>
        </div>

        <mobile-drawer
          open={this.drawer}
          onClose={() => {
            this.drawer = false;
          }}
          items={this.conversations}
          current={this.conversationId}
          busy={this.busy}
          onSwitch={(id: number) => {
            void this.switchConversation(id);
          }}
          onNewChat={() => {
            this.newChat();
          }}
        ></mobile-drawer>
        <cite-popover
          target={this.cite}
          onClose={() => {
            this.cite = null;
          }}
        ></cite-popover>
        <ticket-modal
          open={this.ticketFor !== null}
          conversationId={this.conversationId}
          onClose={() => {
            this.ticketFor = null;
          }}
          onSuccess={(no: string) => {
            if (this.ticketFor !== null) {
              this.markActed(this.ticketFor);
            }
            this.ticketFor = null;
            this.pushSystem("Ticket created: " + no);
          }}
        ></ticket-modal>
        <refund-modal
          open={this.refundFor !== null}
          order={this.refundFor?.order ?? ""}
          conversationId={this.conversationId}
          onClose={() => {
            this.refundFor = null;
          }}
          onSuccess={(no: string) => {
            if (this.refundFor) {
              this.markActed(this.refundFor.msgId);
            }
            this.refundFor = null;
            this.pushSystem("Refund request submitted: " + no);
          }}
        ></refund-modal>
      </div>
    );
  }
}
