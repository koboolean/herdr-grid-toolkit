export function quota(usedPercent, minutes, resetsAt) {
  if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 ||
      !Number.isSafeInteger(minutes) || minutes <= 0) return null;
  const reset = Number.isSafeInteger(resetsAt) && resetsAt > 0 && resetsAt < 253402300800 ? resetsAt : null;
  return { usedPercent, minutes, resetsAt: reset };
}

export function codexWindows(result) {
  const limit = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  if (limit?.limitId && limit.limitId !== "codex") return [];
  return [limit?.primary, limit?.secondary]
    .map(window => quota(window?.usedPercent, window?.windowDurationMins, window?.resetsAt)).filter(Boolean);
}

export function claudeWindows(payload) {
  return [["five_hour", 300], ["seven_day", 10080]].map(([name, minutes]) => {
    const window = payload?.rate_limits?.[name];
    return quota(window?.used_percentage, minutes, window?.resets_at);
  }).filter(Boolean);
}

// ---- Claude Code statusLine link (shared by the installer and collect.mjs) ----------------------
// The only official, documented source of Claude.ai plan limits is the JSON Claude Code passes to a
// statusLine command (`rate_limits.five_hour` / `seven_day`). The Toolkit's command is recognised by
// this marker, so it is never mistaken for a person's own status line.
export const STATUSLINE_MARKER = "claude-statusline";
export function statusLineKind(settings) {
  const line = settings?.statusLine;
  if (line === undefined || line === null) return "none";
  if (typeof line !== "object" || line.type !== "command" || typeof line.command !== "string") return "unsupported";
  return /usage-bar[\\/]collect\.mjs["']?\s+claude-statusline\b/.test(line.command) ? "toolkit" : "user";
}
