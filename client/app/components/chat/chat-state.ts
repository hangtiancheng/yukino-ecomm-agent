import type { ActionItem, Citation, InterruptFrame } from "~/lib/types";

export const SESSION_KEY = "yukino_agent2_session_id";
export const CONV_KEY = "yukino_agent2_conversation_id";

export const SUGGESTIONS = [
  {
    icon: "truck",
    label: "Track my order",
    prompt: "How do I track my order?",
    tone: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  },
  {
    icon: "package-open",
    label: "Returns & exchanges",
    prompt: "What is the return & exchange policy?",
    tone: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  },
  {
    icon: "paw-print",
    label: "Choose cat food",
    prompt: "How do I choose cat food?",
    tone: "bg-primary-container text-primary",
  },
  {
    icon: "gift",
    label: "Membership benefits",
    prompt: "What membership benefits are there?",
    tone: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  },
] as const;

export const REPLAY_ACTIONS: { text: string; actions: ActionItem[] }[] = [
  {
    text: "Sorry, I couldn't find definitive information on this question for now, so I don't dare answer blindly. We suggest contacting human customer service to confirm further, so you don't get wrong guidance.",
    actions: [{ type: "transfer_human" }],
  },
  {
    text: "We're very sorry for the bad experience, and we understand how you feel. You can choose to be transferred to human customer service, or let me register a ticket to follow up for you.",
    actions: [{ type: "transfer_human" }, { type: "create_ticket", draft: {} }],
  },
];

export interface UserMsg {
  id: number;
  role: "user";
  text: string;
}

export interface BotMsg {
  id: number;
  role: "bot";
  raw: string;
  tools: string[];
  citations: Citation[];
  actions: ActionItem[];
  interrupt?: InterruptFrame;
  error?: string;
  streaming: boolean;
  feedback?: "up" | "down";
  decided?: boolean;
  acted?: boolean;
  plain?: boolean;
}

export type Msg = UserMsg | BotMsg;

let sessionId = "";
export function getUserId(): string {
  if (sessionId) {
    return sessionId;
  }
  try {
    sessionId = localStorage.getItem(SESSION_KEY)?.trim() ?? "";
  } catch {
    /* Storage blocked */
  }
  if (!sessionId) {
    sessionId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join("");
    try {
      localStorage.setItem(SESSION_KEY, sessionId);
    } catch {
      /* Keep the session in memory. */
    }
  }
  return sessionId;
}

export function savedConversation(): number | null {
  try {
    const id = Number(localStorage.getItem(CONV_KEY));
    return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
  } catch {
    return null;
  }
}
