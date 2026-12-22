import plugin = require("@opencode/plugin")
import ui = require("@opencode/ui")
import type { ProviderSnapshot, QuotaWindow, ResetCredits, Snapshot } from "../model"
import { creditExpiryLabel, isStale, resetLabel, resetSummaryLabel } from "../format"
import { halfRingPath, ringWindows, tooltipWindows, weeklyTrack } from "../presentation"
import { SharedUsage, type UsageView } from "../usage-state"

const providers = ["claude", "codex"] as const

function provider(snapshot: Snapshot | undefined, name: ProviderSnapshot["provider"]) {
  return snapshot?.providers.find((item) => item.provider === name)
}

function isSnapshot(value: unknown): value is Snapshot {
  return !!value && typeof value === "object" && Array.isArray((value as Snapshot).providers)
}

function halfRing(
  quota: ProviderSnapshot | undefined,
  name: ProviderSnapshot["provider"],
  window: QuotaWindow | undefined,
  radius: number,
  strokeWidth: number,
  dim: boolean,
): CanvasOp[] {
  if (!window && (quota?.windows.length || quota?.status === "ready")) return []
  const track: CanvasOp = window
    ? { kind: "path", d: halfRingPath(name, radius), stroke: "border-weak", strokeWidth, cap: "butt" }
    : { kind: "path", d: halfRingPath(name, radius), stroke: "icon-weaker", strokeWidth, cap: "butt", dash: [1.5, 2.5] }
  const used = Math.min(100, Math.max(0, window?.usedPercent ?? 0)) / 100
  if (!window || used <= 0) return [track]
  return [
    track,
    {
      kind: "path",
      d: halfRingPath(name, radius, used),
      stroke: dim ? "icon-weak" : "icon-base",
      strokeWidth,
      cap: "butt",
    },
  ]
}

function ringShapes(state: UsageView, now: number): CanvasOp[] {
  return providers.flatMap((name) => {
    const quota = provider(state.snapshot, name)
    const windows = ringWindows(quota)
    const weekly = weeklyTrack(quota)
    const dim = state.offline || (!!quota && isStale(quota, now))
    return [
      ...halfRing(quota, name, windows.fiveHour, 8, 1.5, dim),
      ...halfRing(quota, name, windows.sevenDay, weekly.radius, weekly.strokeWidth, dim),
    ]
  })
}

function warning(message: string): UiNode {
  return ui.box(
    {
      w: 14,
      h: 14,
      radius: 7,
      center: true,
      fill: "status-warning-bg",
      focusable: true,
      label: message,
      help: message,
    },
    [ui.text("!", { size: 10, weight: "bold", color: "status-warning" })],
  )
}

function resetGroups(quota: ProviderSnapshot | undefined): NonNullable<ResetCredits["groups"]> {
  const credits = quota?.resetCredits
  if (credits?.groups) return credits.groups
  return credits?.available ? [{ type: "Reset", available: credits.available, expirations: [credits.expiresAt] }] : []
}

function resetChip(quota: ProviderSnapshot | undefined, now: number): UiNode | null {
  const label = resetSummaryLabel(quota?.resetCredits, now)
  if (!label) return null
  const lines = [
    ...(quota?.resetInventoryStatus && quota.resetInventoryStatus !== "ready"
      ? ["Last observation — inventory unavailable"]
      : []),
    ...resetGroups(quota).flatMap((group) => [
      `${group.available} ${group.available === 1 ? "reset" : "resets"} · ${group.type.replaceAll("_", " ")}`,
      ...(group.usableNow === false ? ["Not usable right now"] : []),
      ...[...group.expirations]
        .sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
        .map((expiry) => `  ${creditExpiryLabel(expiry, now)}`),
    ]),
    ...(quota?.resetCredits?.groups ? [] : ["Earliest reported expiration"]),
  ]
  return ui.box(
    {
      px: 6,
      py: 1,
      radius: 999,
      border: "border-weak",
      focusable: true,
      label,
      help: lines.join("\n"),
      helpSide: "left",
    },
    [ui.text(label, { size: 10, color: "text-weak", noWrap: true })],
  )
}

function details(state: UsageView, now: number): UiNode {
  return ui.col(
    { gap: 12 },
    providers.map((name) => {
      const quota = provider(state.snapshot, name)
      const inventoryIssue = !!quota?.resetInventoryStatus && quota.resetInventoryStatus !== "ready"
      const stale = state.offline || (!!quota && isStale(quota, now)) || inventoryIssue
      const message = state.offline
        ? "Offline — showing last observation"
        : inventoryIssue
          ? "Reset inventory unavailable or out of date"
          : "Usage may be out of date"
      return ui.col({ key: name, gap: 6 }, [
        ui.row({ gap: 8, align: "center" }, [
          ui.text(name === "claude" ? "Claude" : "Codex", { size: 12, weight: "semibold", color: "text-strong" }),
          stale ? warning(message) : null,
          ui.spacer({ grow: 1 }),
          resetChip(quota, now),
        ]),
        ...tooltipWindows(quota).map((window) =>
          ui.row({ key: window.id, gap: 12, align: "center" }, [
            ui.text(window.label, { size: 12, minW: 24 }),
            ui.spacer({ grow: 1 }),
            ui.text(`${Math.round(window.usedPercent)}% used`, { size: 12, tabular: true, textAlign: "end" }),
            ui.text(resetLabel(window.resetsAt, now), {
              size: 11,
              color: "text-weak",
              tabular: true,
              minW: 64,
              textAlign: "end",
            }),
          ]),
        ),
        quota?.windows.length ? null : ui.text("Usage unavailable", { size: 11, color: "text-weak" }),
      ])
    }),
  )
}

function crossedResets(snapshot: Snapshot | undefined, time: number): string {
  return (
    snapshot?.providers
      .flatMap((item) => [
        ...item.windows
          .filter((window) => window.resetsAt !== null && window.resetsAt <= time)
          .map((window) => `${item.provider}:${window.id}:${window.resetsAt}`),
        ...(item.resetCredits?.expiresAt != null && item.resetCredits.expiresAt <= time
          ? [`${item.provider}:reset-credits:${item.resetCredits.expiresAt}`]
          : []),
        ...(item.resetCredits?.groups ?? []).flatMap((group) =>
          group.expirations
            .filter((at) => at !== null && at <= time)
            .map((at) => `${item.provider}:${group.type}:${at}`),
        ),
      ])
      .sort()
      .join("|") ?? ""
  )
}

export = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server")
  const Store = ctx.GetService("Store")
  const memory = Store.Memory<{ snapshot?: Snapshot }>("global-usage-v1", {})
  const saved = memory.Get().snapshot
  const changed = ctx.CreateSignal()
  let state: UsageView = { snapshot: isSnapshot(saved) ? saved : undefined, busy: false, offline: false }
  let now = Date.now()

  const usage = new SharedUsage(
    async (refresh) => {
      const res = await Server.RpcAsync<{ output?: unknown }>("riggyz.usage", "snapshot", { refresh })
      const snapshot = res.json?.output
      if (!res.ok || !isSnapshot(snapshot)) throw new Error("Usage unavailable")
      return snapshot
    },
    state.snapshot,
    (next) => {
      state = next
      if (next.snapshot) memory.Set({ snapshot: next.snapshot })
      changed.Fire()
    },
  )
  const refresh = (force = false) => void usage.refresh(force)

  let resetKey = ""
  const tick = setInterval(() => {
    now = Date.now()
    changed.Fire()
    const crossed = crossedResets(state.snapshot, now)
    if (crossed && crossed !== resetKey) {
      resetKey = crossed
      refresh(true)
    }
  }, 15_000)
  const poll = setInterval(() => refresh(), 30_000)
  ctx.FocusChanged.Connect((focused) => {
    if (!focused) return
    now = Date.now()
    changed.Fire()
    refresh()
  })
  ctx.Disposing.Connect(() => {
    usage.dispose()
    clearInterval(tick)
    clearInterval(poll)
  })

  ctx.AddSlot({
    id: "usage-wheel",
    at: "session.header",
    // Before the native context wheel.
    order: 0,
    render: (view) =>
      view.Memo("usage-wheel", `${changed.Version()}`, () =>
        ui.tooltip({ side: "bottom" }, [
          ui.box(
            {
              w: 28,
              h: 28,
              radius: 6,
              center: true,
              hover: "surface-hover",
              press: "surface-press",
              role: "button",
              focusable: true,
              label: "Claude and Codex account usage",
              onPress: view.Handler(() => refresh(true)),
              onHover: view.Handler((event) => {
                if (event.entered) refresh()
              }),
            },
            [ui.canvas({ w: 20, h: 20, viewBox: [20, 20], shapes: ringShapes(state, now) })],
          ),
          details(state, now),
        ]),
      ),
  })
  refresh()
})
