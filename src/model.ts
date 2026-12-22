import { z } from "zod"

// All internal timestamps are milliseconds. Percentage always means USED.
export const QuotaWindow = z.object({
  id: z.string(),
  label: z.string(),
  usedPercent: z.number().finite(),
  durationMs: z.number().positive().nullable(),
  resetsAt: z.number().finite().nullable(),
})
export type QuotaWindow = z.infer<typeof QuotaWindow>

// Saved provider resets. Absent means not reported, never zero.
export const ResetCredits = z.object({
  available: z.number().int().nonnegative(),
  expiresAt: z.number().finite().nullable(),
  fetchedAt: z.number().finite().optional(),
  groups: z
    .array(
      z.object({
        type: z.string(),
        available: z.number().int().positive(),
        expirations: z.array(z.number().finite().nullable()),
        usableNow: z.boolean().optional(),
      }),
    )
    .optional(),
})
export type ResetCredits = z.infer<typeof ResetCredits>

export const ProviderSnapshot = z.object({
  provider: z.enum(["codex", "claude"]),
  source: z.enum(["codex-oauth-private", "claude-code-statusline", "claude-response-headers"]),
  accountLabel: z.string(),
  status: z.enum(["ready", "signed-out", "unsupported", "unavailable", "rate-limited", "disabled"]),
  message: z.string(),
  fetchedAt: z.number().finite().nullable(),
  retryAt: z.number().finite().nullable(),
  windows: z.array(QuotaWindow),
  resetCredits: ResetCredits.optional(),
  resetInventoryStatus: z.enum(["ready", "unavailable", "signed-out", "rate-limited"]).optional(),
})
export type ProviderSnapshot = z.infer<typeof ProviderSnapshot>

export const Snapshot = z.object({ providers: z.array(ProviderSnapshot) })
export type Snapshot = z.infer<typeof Snapshot>

export * from "./format"
