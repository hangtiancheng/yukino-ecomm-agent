import type { RouteConfig } from "@yukino.js/lit-jsx/community";

import "~/routes/admin";
import "~/routes/chat";
import "~/routes/kb";
import "~/routes/not-found";
import "~/routes/observability";
import "~/routes/rageval";
import { ReviewRoute } from "~/routes/review";

export const routes: RouteConfig[] = [
  { path: "/", element: () => <chat-page /> },
  { path: "/admin", element: () => <admin-page /> },
  { path: "/kb", element: () => <kb-page /> },
  { path: "/rag-eval", element: () => <rageval-page /> },
  { path: "/review", element: ReviewRoute },
  { path: "/observability", element: () => <observability-page /> },
  { path: "*", element: () => <not-found-page /> },
];
