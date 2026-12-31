import { customElement } from "@yukino.js/lit-jsx";
import { Link, NavLink } from "@yukino.js/lit-jsx/community";

import "~/components/theme-toggle";
import { Brand } from "~/components/brand";
import { cn } from "~/lib/cn";
import { Icon } from "~/lib/icons";
import { LightElement } from "~/lib/light-element";

const NAV = [
  {
    href: "/admin",
    label: "Admin Console",
    short: "Admin",
    icon: "layout-dashboard",
  },
  { href: "/kb", label: "Knowledge Base", short: "KB", icon: "book-open" },
  {
    href: "/rag-eval",
    label: "RAG Eval",
    short: "Eval",
    icon: "chart-no-axes-combined",
  },
  {
    href: "/review",
    label: "Review Queue",
    short: "Review",
    icon: "clipboard-list",
  },
  {
    href: "/observability",
    label: "Observability",
    short: "Metrics",
    icon: "activity",
  },
] as const;

@customElement("admin-nav")
export class AdminNav extends LightElement {
  protected override render() {
    return (
      <nav
        class="flex flex-wrap items-center gap-y-3 xl:flex-nowrap xl:gap-5"
        aria-label="Admin navigation"
      >
        <Brand />
        <div class="order-last grid w-full grid-cols-5 gap-0.5 rounded-lg border border-outline-variant bg-card p-1 shadow-e1 lg:flex lg:justify-center xl:order-none xl:mx-auto xl:w-auto">
          {NAV.map((m) => (
            <NavLink
              to={m.href}
              aria-label={m.label}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center justify-center gap-1 rounded-md py-2 text-[11px] font-medium no-underline transition-colors sm:text-label-medium lg:flex-row lg:gap-2 lg:px-3 lg:py-3 lg:text-label-large",
                  isActive
                    ? "bg-primary-container text-on-primary-container"
                    : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface",
                )
              }
            >
              <Icon name={m.icon} class="size-4.5" />
              <span class="md:hidden">{m.short}</span>
              <span class="max-md:hidden">{m.label}</span>
            </NavLink>
          ))}
        </div>
        <div class="ml-auto flex items-center gap-1 sm:gap-3 xl:ml-0">
          <Link
            to="/"
            aria-label="Chat"
            className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md text-label-large text-primary hover:bg-primary/8"
          >
            <Icon name="message-square" class="size-5" />
            <span class="max-sm:hidden">Chat</span>
          </Link>
          <theme-toggle />
        </div>
      </nav>
    );
  }
}
