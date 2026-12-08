import { settings } from "#/config.ts";

const FALLBACK_WINDOW = 65_536;

export function resolveWindow(): number {
  if (settings.modelContextWindow > 0) {
    return settings.modelContextWindow;
  }
  return FALLBACK_WINDOW;
}

export function summaryTokens(): number {
  return settings.summaryInjectSegments * settings.summaryTokensPerSegment;
}

export function evidenceTokens(topK: number | null = null): number {
  const k = topK ?? settings.rerankTopK;
  return k * settings.evidenceTokensPerChunk;
}

export function turnPeakTokens(): number {
  return (
    settings.maxUserInputTokens +
    settings.maxAgentSteps *
      (settings.toolResultMaxTokens + settings.agentStepAiTokens)
  );
}

export function historyPerTurn(): number {
  return (
    settings.maxUserInputTokens +
    settings.maxOutputTokens +
    settings.maxAgentSteps * settings.layer2ToolKeepTokens
  );
}

export interface ContextBudget {
  window: number;
  fixed: number;
  sliding: number;
  turns: number;
  peak: number;
  limitedBy: "turns" | "window";
  healthy: boolean;
  perTurn: number;
}

export function compute(window: number | null = null): ContextBudget {
  const w = window ?? resolveWindow();
  const perTurn = historyPerTurn();
  const peak = turnPeakTokens();

  const fixed =
    settings.systemPromptTokens +
    evidenceTokens() +
    summaryTokens() +
    settings.maxOutputTokens +
    settings.budgetSafetyMargin;

  const room = w - fixed - peak;
  if (room <= 0) {
    return {
      window: w,
      fixed,
      sliding: 0,
      turns: 0,
      peak,
      limitedBy: "window",
      healthy: false,
      perTurn,
    };
  }
  const byTurns = settings.contextBudgetTurns * perTurn;
  const sliding = Math.min(byTurns, room);
  const limitedBy = sliding === byTurns ? "turns" : "window";
  const turns = Math.floor(sliding / perTurn);
  return {
    window: w,
    fixed,
    sliding,
    turns,
    peak,
    limitedBy,
    healthy: turns >= 1,
    perTurn,
  };
}

export function describe(b: ContextBudget): string {
  return (
    `window=${b.window} fixed=${b.fixed} turn_peak=${b.peak} sliding=${b.sliding} ` +
    `turns=${b.turns} (steady_per_turn=${b.perTurn}) limited_by=${b.limitedBy} ` +
    `healthy=${b.healthy ? "yes" : "no"}`
  );
}
