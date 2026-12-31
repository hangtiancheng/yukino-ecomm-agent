import { createRef, customElement, property, state } from "@yukino.js/lit-jsx";
import { useSearchParams } from "@yukino.js/lit-jsx/community";
import { animate } from "motion";

import { ModalShell } from "~/components/modal-shell";
import { toast } from "~/components/toast";
import {
  Btn,
  FIELD,
  Tip,
  MissingBox,
  PageLoading,
  PageShell,
} from "~/components/ui";
import { api, errMsg, jsonPost } from "~/lib/api";
import { cn } from "~/lib/cn";
import { EASE_STANDARD, enterOnce } from "~/lib/motion";
import { DataLoaderElement } from "~/lib/page-element";

interface ReviewItem {
  id: number;
  normalized_question: string;
  ai_suggested_answer: string | null;
  occurrence_count: number;
  review_status: string;
  created_at: string | null;
}

interface SnapshotChunk {
  question?: string;
  answer?: string;
  rerank_score?: number;
  section_path?: string;
}

interface ReviewRaw {
  raw_question: string;
  source: string;
  reason?: string | null;
  created_at: string | null;
  retrieved_chunks: SnapshotChunk[] | null;
}

interface ReviewDetail {
  raws: ReviewRaw[];
}

interface Queue {
  items: ReviewItem[];
}

const SRC_LABEL: Record<string, string> = {
  retrieval_low_conf: "Low retrieval confidence",
  self_check: "Failed model self-check",
  user_feedback: "User reported unresolved",
};

const SRC_CLS: Record<string, string> = {
  retrieval_low_conf: "bg-warning-container text-on-warning-container",
  self_check: "bg-tertiary-container text-on-tertiary",
  user_feedback: "bg-error-container text-on-error-container",
};

const ST_CLS: Record<string, string> = {
  pending_review: "bg-primary-container text-on-primary-container",
  approved: "bg-success-container text-on-success-container",
  rejected: "bg-error-container text-on-error-container",
};

const ST_LABEL: Record<string, string> = {
  pending_review: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const TABS: [string, string][] = [
  ["pending_review", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["", "All"],
];

function Snapshots({ chunks }: { chunks: SnapshotChunk[] | null }) {
  if (chunks === null || chunks === undefined) {
    return (
      <div class="rounded-md border border-dashed border-outline-variant px-2.5 py-1.5 text-xs text-on-surface-variant">
        Retrieval never ran for this entry — no recall snapshots
      </div>
    );
  }
  if (!chunks.length) {
    return (
      <div class="rounded-md border border-dashed border-outline-variant px-2.5 py-1.5 text-xs text-on-surface-variant">
        Retrieval ran with zero hits — the Knowledge Base truly has no relevant
        content
      </div>
    );
  }
  return (
    <div class="flex flex-col gap-2">
      {chunks.map((c) => {
        const score = Number(c.rerank_score ?? 0);
        return (
          <div class="rounded-md bg-surface-container-low px-2.5 py-2 text-[12.5px]">
            <div class="font-medium">{c.question || "(untitled)"}</div>
            <div class="my-1 text-on-surface-variant">{c.answer ?? ""}</div>
            <div class="flex items-center gap-2 text-[11.5px] text-on-surface-variant">
              <span>Rerank score {score.toFixed(3)}</span>
              <span class="h-1.5 w-35 shrink-0 overflow-hidden rounded-full bg-surface-container-highest">
                <span
                  class="block h-full rounded-full bg-primary"
                  style={{
                    width: `${String(Math.min(100, Math.round(score * 100)))}%`,
                  }}
                />
              </span>
              {c.section_path ? <span>{c.section_path}</span> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

@customElement("approve-dialog")
export class ApproveDialog extends ModalShell {
  @property({ attribute: false }) item: ReviewItem | null = null;
  @property({ attribute: false }) onApproved?: () => void;

  @state() private answer = "";
  @state() private submitting = false;
  private textareaRef = createRef<HTMLTextAreaElement>();

  protected override cardMaxW = "max-w-[560px]";

  protected override updated(
    changed: Map<string | number | symbol, unknown>,
  ): void {
    super.updated(changed);
    if (changed.has("open") && this.open) {
      this.answer = this.item?.ai_suggested_answer ?? "";
      this.submitting = false;
      void this.updateComplete.then(() => {
        const el = this.textareaRef.value;
        if (el) {
          el.value = this.answer;
          el.focus();
        }
      });
    }
  }

  private async doApprove(): Promise<void> {
    if (!this.item) {
      return;
    }
    if (!this.answer.trim()) {
      toast("The approved answer cannot be empty", true);
      return;
    }
    this.submitting = true;
    try {
      await api(
        "/api/review/" + String(this.item.id) + "/approve",
        jsonPost({ approved_answer: this.answer.trim() }),
      );
      toast(
        "Written back to the Knowledge Base — similar questions will now recall directly ✓",
      );
      this.onApproved?.();
    } catch (e) {
      toast("Failed to write back: " + errMsg(e), true);
    } finally {
      this.submitting = false;
    }
  }

  protected override dialogTitle(): string {
    return "Approve & write back to Knowledge Base";
  }
  protected override dialogSub(): string {
    return "Normalized question: " + (this.item?.normalized_question ?? "");
  }

  protected override dialogBody() {
    return (
      <>
        <textarea
          ref={this.textareaRef}
          class={cn(FIELD, "min-h-32 w-full resize-y")}
          placeholder="Approved answer (prefilled with the AI suggestion — review it before submitting)"
          onInput={(e: Event) => {
            // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
            this.answer = (e.target as HTMLTextAreaElement).value;
          }}
        />
        <div class="mt-3 flex justify-end gap-2.5">
          <Btn onClick={() => this.onClose?.()}>Cancel</Btn>
          <Btn
            variant="ok"
            disabled={this.submitting}
            onClick={() => {
              void this.doApprove();
            }}
          >
            {this.submitting ? "Writing back…" : "Approve"}
          </Btn>
        </div>
      </>
    );
  }
}

export function ReviewRoute() {
  const [params, setParams] = useSearchParams();
  return (
    <review-page
      status={params.get("status") ?? "pending_review"}
      onStatusChange={(status: string) => {
        setParams({ status });
      }}
    />
  );
}

@customElement("review-page")
export class ReviewPage extends DataLoaderElement<Queue> {
  @property() status = "pending_review";
  @property({ attribute: false }) onStatusChange?: (status: string) => void;

  @state() private openId: number | null = null;
  @state() private details: Record<number, ReviewDetail> = {};
  @state() private detailErr: Record<number, string> = {};
  @state() private loadingId: number | null = null;
  @state() private approving: ReviewItem | null = null;
  @state() private rejecting: number | null = null;

  protected override pageTitle = "Yukino Ecomm · Review Queue";
  private detailRef = createRef<HTMLDivElement>();

  protected override updated(
    changed: Map<string | number | symbol, unknown>,
  ): void {
    if (changed.get("status") !== undefined) {
      void this.reload();
    }
  }

  protected override async load(): Promise<Queue> {
    const qs = this.status ? "?status=" + encodeURIComponent(this.status) : "";
    return api<Queue>("/api/review/queue" + qs);
  }

  private async toggleDetail(id: number): Promise<void> {
    if (this.openId === id) {
      const el = this.detailRef.value;
      if (el) {
        await animate(
          el,
          { height: [el.offsetHeight, 0], opacity: [1, 0] },
          { duration: 0.2, ease: EASE_STANDARD },
        ).then(() => undefined);
      }
      this.openId = null;
      return;
    }
    this.openId = id;
    void this.updateComplete.then(() => {
      const el = this.detailRef.value;
      if (el) {
        void animate(
          el,
          { height: [0, "auto"], opacity: [0, 1] },
          { duration: 0.2, ease: EASE_STANDARD },
        ).then(() => {
          el.style.height = "";
        });
      }
    });
    if (this.details[id] || this.loadingId === id) {
      return;
    }
    this.detailErr = { ...this.detailErr, [id]: "" };
    this.loadingId = id;
    try {
      const d = await api<ReviewDetail>("/api/review/" + String(id));
      this.details = { ...this.details, [id]: d };
    } catch (e) {
      this.detailErr = { ...this.detailErr, [id]: errMsg(e) };
    } finally {
      if (this.loadingId === id) {
        this.loadingId = null;
      }
    }
  }

  private async doReject(it: ReviewItem): Promise<void> {
    this.rejecting = it.id;
    try {
      await api("/api/review/" + String(it.id) + "/reject", jsonPost());
      toast("Rejected");
      void this.reload();
    } catch (e) {
      toast("Failed to reject: " + errMsg(e), true);
    } finally {
      this.rejecting = null;
    }
  }

  protected override render() {
    return (
      <PageShell
        title="Review Queue"
        sub="Review unanswered questions and publish approved answers to the Knowledge Base."
        actions={
          <>
            <div class="flex max-w-full flex-wrap rounded-md border border-outline-variant bg-card p-1">
              {TABS.map(([st, label]) => (
                <Btn
                  size="custom"
                  aria-pressed={this.status === st}
                  variant="ghost"
                  class={cn(
                    "min-h-11 grow rounded-sm px-2 text-label-medium sm:min-h-9 sm:px-3.5",
                    this.status === st
                      ? "bg-primary-container text-on-primary-container shadow-e1"
                      : "text-on-surface-variant hover:bg-on-surface/8",
                  )}
                  onClick={() => {
                    if (this.status !== st) {
                      this.onStatusChange?.(st);
                    }
                  }}
                >
                  {label}
                </Btn>
              ))}
            </div>
            {this.refreshBtn()}
          </>
        }
      >
        <Tip>
          <b>Before approving</b>, check how often the question comes up and
          whether the answer will stay useful. Reject spam, test messages,
          short-lived promotions and one-off requests.
        </Tip>
        {this.loadError ? (
          <MissingBox class="mt-4">Failed to load: {this.loadError}</MissingBox>
        ) : !this.data ? (
          <PageLoading />
        ) : !this.data.items.length ? (
          <MissingBox class="mt-4">No items in this status yet</MissingBox>
        ) : (
          <div class="mt-4 flex flex-col gap-3.5">
            {this.data.items.map((it) => {
              const open = this.openId === it.id;
              const detail = this.details[it.id];
              return (
                <div
                  ref={(el: Element | undefined) => {
                    enterOnce(el, { y: 8, duration: 0.35 });
                  }}
                  class="overflow-hidden rounded-lg border border-outline-variant bg-card shadow-e1"
                >
                  <div
                    class="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors duration-150 hover:bg-on-surface/4"
                    onClick={() => {
                      void this.toggleDetail(it.id);
                    }}
                  >
                    <span
                      title="Occurrence count (accumulated by dedupe merging); the higher it is, the sooner this should be filled"
                      class={cn(
                        "rounded-full px-2.5 py-0.5 text-label-small whitespace-nowrap",
                        it.occurrence_count >= 3
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-surface-container-high text-on-surface-variant",
                      )}
                    >
                      ×{it.occurrence_count}
                    </span>
                    <div class="min-w-0 grow basis-48 text-[15px] font-medium">
                      {it.normalized_question}
                    </div>
                    <div class="hidden max-w-80 truncate text-xs text-on-surface-variant lg:block">
                      {it.ai_suggested_answer ?? "(no suggested answer)"}
                    </div>
                    <span
                      class={cn(
                        "rounded-full px-2.5 py-0.5 text-label-small whitespace-nowrap",
                        ST_CLS[it.review_status] ??
                          "bg-surface-container-high text-on-surface-variant",
                      )}
                    >
                      {ST_LABEL[it.review_status] ?? it.review_status}
                    </span>
                    {it.review_status === "pending_review" ? (
                      <div
                        class="flex gap-2"
                        onClick={(e: MouseEvent) => {
                          e.stopPropagation();
                        }}
                      >
                        <Btn
                          size="sm"
                          variant="ok"
                          onClick={() => {
                            this.approving = it;
                          }}
                        >
                          Approve
                        </Btn>
                        <Btn
                          size="sm"
                          variant="no"
                          disabled={this.rejecting === it.id}
                          onClick={() => {
                            void this.doReject(it);
                          }}
                        >
                          {this.rejecting === it.id ? "Rejecting…" : "Reject"}
                        </Btn>
                      </div>
                    ) : null}
                  </div>
                  {open ? (
                    <div
                      ref={this.detailRef}
                      class="overflow-hidden border-t border-outline-variant"
                    >
                      <div class="bg-surface-container-low px-4 py-3.5">
                        {this.loadingId === it.id && !detail ? (
                          <div class="text-xs text-on-surface-variant">
                            Loading details…
                          </div>
                        ) : this.detailErr[it.id] ? (
                          <div class="text-xs text-error">
                            Failed to load details: {this.detailErr[it.id]}
                          </div>
                        ) : detail ? (
                          <>
                            <div class="mb-2.5 text-xs text-on-surface-variant">
                              Judge from the snapshots: is the Knowledge Base
                              truly missing this, or does it have the answer but
                              fail to recall it? Merged original questions:{" "}
                              {detail.raws.length} ↓
                            </div>
                            {detail.raws.length ? (
                              detail.raws.map((r) => (
                                <div class="mb-3 rounded-md bg-card p-2.5 shadow-e1 last:mb-0">
                                  <div class="mb-1.5 flex flex-wrap items-center gap-2">
                                    <span
                                      class={cn(
                                        "rounded-full px-2.5 py-0.5 text-label-small",
                                        SRC_CLS[r.source] ??
                                          "bg-surface-container-high text-on-surface-variant",
                                      )}
                                    >
                                      {SRC_LABEL[r.source] ?? r.source}
                                    </span>
                                    <span class="text-[11.5px] text-on-surface-variant">
                                      {(r.created_at ?? "")
                                        .replace("T", " ")
                                        .slice(0, 16)}
                                    </span>
                                  </div>
                                  <div class="mb-2 text-[13.5px]">
                                    “{r.raw_question}”
                                  </div>
                                  {Snapshots({ chunks: r.retrieved_chunks })}
                                </div>
                              ))
                            ) : (
                              <div class="rounded-md border border-dashed border-outline-variant px-2.5 py-1.5 text-xs text-on-surface-variant">
                                No merged originals yet (backfilled after the
                                flywheel batch runs)
                              </div>
                            )}
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <approve-dialog
          open={this.approving !== null}
          item={this.approving}
          onClose={() => {
            this.approving = null;
          }}
          onApproved={() => {
            this.approving = null;
            void this.reload();
          }}
        ></approve-dialog>
      </PageShell>
    );
  }
}
