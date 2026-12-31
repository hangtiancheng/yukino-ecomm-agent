import { customElement } from "@yukino.js/lit-jsx";

import {
  BtnLink,
  MissingBox,
  PageLoading,
  PageShell,
  Pill,
  Tip,
  type PillTone,
} from "~/components/ui";
import { api } from "~/lib/api";
import { enterOnce } from "~/lib/motion";
import { DataLoaderElement } from "~/lib/page-element";

interface AdminMetric {
  label: string;
  value: string | number | null;
}

interface AdminModule {
  key: string;
  title: string;
  page: string;
  lede: string;
  status: string;
  headline: string;
  metrics: AdminMetric[];
  note: string | null;
}

interface Overview {
  modules: AdminModule[];
}

const STATUS_LABEL: Record<string, string> = {
  ok: "Healthy",
  attention: "Needs work",
  missing: "No data",
  error: "Read failed",
};
const STATUS_TONE: Record<string, PillTone> = {
  ok: "pass",
  attention: "running",
  missing: "missing",
  error: "fail",
};

function ModuleCard({ m, i }: { m: AdminModule; i: number }) {
  return (
    <div
      ref={(el: Element | undefined) => {
        enterOnce(el, {
          y: 14,
          duration: 0.35,
          delay: Math.min(i * 0.05, 0.3),
        });
      }}
      class="flex min-w-0 flex-col rounded-lg border border-outline-variant bg-card p-5 shadow-e1"
    >
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-title-medium font-semibold text-on-surface">
          {m.title}
        </h3>
        <span class="flex-1" />
        <Pill tone={STATUS_TONE[m.status] ?? "plain"}>
          {STATUS_LABEL[m.status] ?? m.status}
        </Pill>
      </div>
      <p class="mt-1.5 text-body-medium leading-6 text-on-surface-variant">
        {m.lede}
      </p>
      <div class="mt-2.5 rounded-md bg-surface-container-low px-3 py-2 text-[13px] leading-6 text-on-surface">
        {m.headline}
      </div>
      {m.metrics.length ? (
        <div class="mt-2.5 flex flex-wrap gap-2">
          {m.metrics.map((k) => (
            <div class="min-w-19 grow border-l-2 border-primary/25 px-2.5 py-1.5 text-label-medium text-on-surface-variant">
              <b class="block text-title-medium font-medium text-on-surface tabular-nums">
                {k.value === null || k.value === undefined ? "—" : k.value}
              </b>
              {k.label}
            </div>
          ))}
        </div>
      ) : null}
      {m.note ? (
        <div class="mt-2 text-label-small leading-5 text-on-surface-variant">
          {m.note}
        </div>
      ) : null}
      <div class="mt-auto pt-3">
        <BtnLink to={m.page} variant="go" size="sm">
          Open {m.title}
        </BtnLink>
      </div>
    </div>
  );
}

@customElement("admin-page")
export class AdminPage extends DataLoaderElement<Overview> {
  protected override pageTitle = "Yukino Ecomm · Admin Console";

  protected override load(): Promise<Overview> {
    return api<Overview>("/api/admin/overview");
  }

  protected override render() {
    return (
      <PageShell
        title="Admin Console"
        sub="Check service health, review pending work and run background jobs."
        actions={this.refreshBtn()}
      >
        <details class="text-body-medium text-on-surface-variant">
          <summary class="w-fit cursor-pointer font-medium text-primary">
            What do the statuses mean?
          </summary>
          <Tip>
            <b>Healthy</b> means the module is up to date. <b>Needs work</b>{" "}
            indicates pending work or inconsistent data. <b>No data</b> means
            you can run the module for the first time. For <b>Read failed</b>,
            check the database, vector store or embedding service.
          </Tip>
        </details>
        {this.loadError ? (
          <MissingBox class="mt-4">
            Failed to load data: {this.loadError}
          </MissingBox>
        ) : this.data ? (
          <div class="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] gap-3.5">
            {this.data.modules.map((m, i) => (
              <ModuleCard m={m} i={i} />
            ))}
          </div>
        ) : (
          <PageLoading />
        )}
      </PageShell>
    );
  }
}
