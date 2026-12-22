import type { ProviderSnapshot, QuotaWindow } from "./model"

export function ringWindows(quota: ProviderSnapshot | undefined) {
  // Extra Codex model buckets aren't the account's primary quota pool.
  const windows = quota?.windows.filter((window) => quota.provider !== "codex" || window.id.startsWith("codex:")) ?? []
  return {
    fiveHour: windows.find((window) => window.durationMs === 18_000_000),
    sevenDay: windows.find((window) => window.durationMs === 604_800_000),
  }
}

export function tooltipWindows(quota: ProviderSnapshot | undefined): QuotaWindow[] {
  const preferred = quota?.provider === "codex" ? [604_800_000, 18_000_000] : [18_000_000, 604_800_000]
  const rank = (window: QuotaWindow) => {
    const index = preferred.indexOf(window.durationMs ?? -1)
    return index < 0 ? preferred.length : index
  }
  return [...(quota?.windows ?? [])].sort((a, b) => rank(a) - rank(b))
}

export function weeklyTrack(quota: ProviderSnapshot | undefined) {
  const windows = ringWindows(quota)
  const expanded = quota?.provider === "codex" && !!windows.sevenDay && !windows.fiveHour
  // Preserve the exact outer/inner bounds of the normal two-track drawing.
  return expanded ? { radius: 6.375, strokeWidth: 4.75 } : { radius: 4.75, strokeWidth: 1.5 }
}

/** Clockwise half ring in a 20×20 box: Claude left→right over the top, Codex right→left under the bottom. */
export function halfRingPath(provider: ProviderSnapshot["provider"], radius: number, fraction = 1): string {
  const gap = 1.1
  const offset = Math.asin(gap / radius)
  const start = provider === "claude" ? offset - Math.PI : offset
  const end = start + (Math.PI - 2 * offset) * Math.min(1, Math.max(0, fraction))
  const point = (angle: number) =>
    `${Number((10 + radius * Math.cos(angle)).toFixed(3))} ${Number((10 + radius * Math.sin(angle)).toFixed(3))}`
  return `M ${point(start)} A ${radius} ${radius} 0 0 1 ${point(end)}`
}
