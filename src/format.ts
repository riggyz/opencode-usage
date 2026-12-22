import type { ProviderSnapshot, ResetCredits } from "./model"

// Zod-free so the desktop GUI bundle can share these without bundling schemas.

export function durationLabel(ms: number | null, fallback: string): string {
  if (ms === null) return fallback
  if (ms % 86_400_000 === 0) return `${ms / 86_400_000}d`
  if (ms % 3_600_000 === 0) return `${ms / 3_600_000}h`
  return `${Math.round(ms / 60_000)}m`
}

function countdown(at: number, now: number): string | null {
  const minutes = Math.ceil((at - now) / 60_000)
  if (minutes <= 0) return null
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

export function resetLabel(resetsAt: number | null, now: number): string {
  if (resetsAt === null) return "Reset time unavailable"
  const remaining = countdown(resetsAt, now)
  return remaining ?? "Reset pending"
}

export function resetChipLabel(available: number, expirations: (number | null)[], now: number): string {
  const count = `${available} ${available === 1 ? "reset" : "resets"}`
  const dates = expirations.filter((at): at is number => at !== null)
  if (!dates.length) return count
  return `${count} · ${countdown(Math.min(...dates), now) ?? "Expiry pending"}`
}

export function creditExpiryLabel(at: number | null, now: number): string {
  if (at === null) return "Expiration unavailable"
  const remaining = countdown(at, now)
  return remaining ? `Expires in ${remaining}` : "Expiration pending refresh"
}

export function resetSummaryLabel(credits: ResetCredits | undefined, now: number): string | undefined {
  if (!credits?.available) return undefined
  const expirations = [credits.expiresAt, ...(credits.groups ?? []).flatMap((group) => group.expirations)]
  return resetChipLabel(credits.available, expirations, now)
}

export function resetCreditsLabel(credits: ResetCredits | undefined, now: number) {
  if (!credits?.available) return undefined
  const count = `${credits.available} ${credits.available === 1 ? "reset" : "resets"}`
  const remaining = credits.expiresAt === null ? null : countdown(credits.expiresAt, now)
  return { count, expiry: remaining ? `Earliest exp in ${remaining}` : undefined }
}

export function isStale(snapshot: ProviderSnapshot, now: number): boolean {
  return snapshot.status !== "ready" || snapshot.fetchedAt === null || now - snapshot.fetchedAt > 5 * 60_000
}
