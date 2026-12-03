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
