"use strict";
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/format.ts
function countdown(at, now) {
  const minutes = Math.ceil((at - now) / 6e4);
  if (minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}
function resetLabel(resetsAt, now) {
  if (resetsAt === null) return "Reset time unavailable";
  const remaining = countdown(resetsAt, now);
  return remaining ?? "Reset pending";
}
function resetChipLabel(available, expirations, now) {
  const count = `${available} ${available === 1 ? "reset" : "resets"}`;
  const dates = expirations.filter((at) => at !== null);
  if (!dates.length) return count;
  return `${count} \xB7 ${countdown(Math.min(...dates), now) ?? "Expiry pending"}`;
}
function creditExpiryLabel(at, now) {
  if (at === null) return "Expiration unavailable";
  const remaining = countdown(at, now);
  return remaining ? `Expires in ${remaining}` : "Expiration pending refresh";
}
function resetSummaryLabel(credits, now) {
  if (!credits?.available) return void 0;
  const expirations = [credits.expiresAt, ...(credits.groups ?? []).flatMap((group) => group.expirations)];
  return resetChipLabel(credits.available, expirations, now);
}
function isStale(snapshot, now) {
  return snapshot.status !== "ready" || snapshot.fetchedAt === null || now - snapshot.fetchedAt > 5 * 6e4;
}

// src/presentation.ts
function ringWindows(quota) {
  const windows = quota?.windows.filter((window) => quota.provider !== "codex" || window.id.startsWith("codex:")) ?? [];
  return {
    fiveHour: windows.find((window) => window.durationMs === 18e6),
    sevenDay: windows.find((window) => window.durationMs === 6048e5)
  };
}
function tooltipWindows(quota) {
  const preferred = quota?.provider === "codex" ? [6048e5, 18e6] : [18e6, 6048e5];
  const rank = (window) => {
    const index = preferred.indexOf(window.durationMs ?? -1);
    return index < 0 ? preferred.length : index;
  };
  return [...quota?.windows ?? []].sort((a, b) => rank(a) - rank(b));
}
function weeklyTrack(quota) {
  const windows = ringWindows(quota);
  const expanded = quota?.provider === "codex" && !!windows.sevenDay && !windows.fiveHour;
  return expanded ? { radius: 6.375, strokeWidth: 4.75 } : { radius: 4.75, strokeWidth: 1.5 };
}
function halfRingPath(provider2, radius, fraction = 1) {
  const gap = 1.1;
  const offset = Math.asin(gap / radius);
  const start = provider2 === "claude" ? offset - Math.PI : offset;
  const end = start + (Math.PI - 2 * offset) * Math.min(1, Math.max(0, fraction));
  const point = (angle) => `${Number((10 + radius * Math.cos(angle)).toFixed(3))} ${Number((10 + radius * Math.sin(angle)).toFixed(3))}`;
  return `M ${point(start)} A ${radius} ${radius} 0 0 1 ${point(end)}`;
}

// src/usage-state.ts
var SharedUsage = class {
  constructor(read, initial, changed) {
    __publicField(this, "read", read);
    __publicField(this, "changed", changed);
    __publicField(this, "state");
    __publicField(this, "pending");
    __publicField(this, "disposed", false);
    this.state = { snapshot: initial, busy: false, offline: false };
  }
  refresh(force = false) {
    if (this.disposed) return Promise.resolve();
    if (this.pending) return this.pending;
    this.state.busy = true;
    this.changed({ ...this.state });
    const task = this.load(force);
    this.pending = task;
    return task.finally(() => {
      if (this.pending === task) this.pending = void 0;
    });
  }
  dispose() {
    this.disposed = true;
  }
  async load(force) {
    try {
      const snapshot = await this.read(force);
      if (this.disposed) return;
      this.state.snapshot = snapshot;
      this.state.offline = false;
    } catch {
      if (!this.disposed) this.state.offline = true;
    } finally {
      if (!this.disposed) {
        this.state.busy = false;
        this.changed({ ...this.state });
      }
    }
  }
};

// src/gui/init.ts
var plugin = require("@opencode/plugin");
var ui = require("@opencode/ui");
var providers = ["claude", "codex"];
function provider(snapshot, name) {
  return snapshot?.providers.find((item) => item.provider === name);
}
function isSnapshot(value) {
  return !!value && typeof value === "object" && Array.isArray(value.providers);
}
function halfRing(quota, name, window, radius, strokeWidth, dim) {
  if (!window && (quota?.windows.length || quota?.status === "ready")) return [];
  const track = window ? { kind: "path", d: halfRingPath(name, radius), stroke: "border-weak", strokeWidth, cap: "butt" } : { kind: "path", d: halfRingPath(name, radius), stroke: "icon-weaker", strokeWidth, cap: "butt", dash: [1.5, 2.5] };
  const used = Math.min(100, Math.max(0, window?.usedPercent ?? 0)) / 100;
  if (!window || used <= 0) return [track];
  return [
    track,
    {
      kind: "path",
      d: halfRingPath(name, radius, used),
      stroke: dim ? "icon-weak" : "icon-base",
      strokeWidth,
      cap: "butt"
    }
  ];
}
function ringShapes(state, now) {
  return providers.flatMap((name) => {
    const quota = provider(state.snapshot, name);
    const windows = ringWindows(quota);
    const weekly = weeklyTrack(quota);
    const dim = state.offline || !!quota && isStale(quota, now);
    return [
      ...halfRing(quota, name, windows.fiveHour, 8, 1.5, dim),
      ...halfRing(quota, name, windows.sevenDay, weekly.radius, weekly.strokeWidth, dim)
    ];
  });
}
function warning(message) {
  return ui.box(
    {
      w: 14,
      h: 14,
      radius: 7,
      center: true,
      fill: "status-warning-bg",
      focusable: true,
      label: message,
      help: message
    },
    [ui.text("!", { size: 10, weight: "bold", color: "status-warning" })]
  );
}
function resetGroups(quota) {
  const credits = quota?.resetCredits;
  if (credits?.groups) return credits.groups;
  return credits?.available ? [{ type: "Reset", available: credits.available, expirations: [credits.expiresAt] }] : [];
}
function resetChip(quota, now) {
  const label = resetSummaryLabel(quota?.resetCredits, now);
  if (!label) return null;
  const lines = [
    ...quota?.resetInventoryStatus && quota.resetInventoryStatus !== "ready" ? ["Last observation \u2014 inventory unavailable"] : [],
    ...resetGroups(quota).flatMap((group) => [
      `${group.available} ${group.available === 1 ? "reset" : "resets"} \xB7 ${group.type.replaceAll("_", " ")}`,
      ...group.usableNow === false ? ["Not usable right now"] : [],
      ...[...group.expirations].sort((a, b) => (a ?? Infinity) - (b ?? Infinity)).map((expiry) => `  ${creditExpiryLabel(expiry, now)}`)
    ]),
    ...quota?.resetCredits?.groups ? [] : ["Earliest reported expiration"]
  ];
  return ui.box(
    {
      px: 6,
      py: 1,
      radius: 999,
      border: "border-weak",
      focusable: true,
      label,
      help: lines.join("\n"),
      helpSide: "left"
    },
    [ui.text(label, { size: 10, color: "text-weak", noWrap: true })]
  );
}
function details(state, now) {
  return ui.col(
    { gap: 12 },
    providers.map((name) => {
      const quota = provider(state.snapshot, name);
      const inventoryIssue = !!quota?.resetInventoryStatus && quota.resetInventoryStatus !== "ready";
      const stale = state.offline || !!quota && isStale(quota, now) || inventoryIssue;
      const message = state.offline ? "Offline \u2014 showing last observation" : inventoryIssue ? "Reset inventory unavailable or out of date" : "Usage may be out of date";
      return ui.col({ key: name, gap: 6 }, [
        ui.row({ gap: 8, align: "center" }, [
          ui.text(name === "claude" ? "Claude" : "Codex", { size: 12, weight: "semibold", color: "text-strong" }),
          stale ? warning(message) : null,
          ui.spacer({ grow: 1 }),
          resetChip(quota, now)
        ]),
        ...tooltipWindows(quota).map(
          (window) => ui.row({ key: window.id, gap: 12, align: "center" }, [
            ui.text(window.label, { size: 12, minW: 24 }),
            ui.spacer({ grow: 1 }),
            ui.text(`${Math.round(window.usedPercent)}% used`, { size: 12, tabular: true, textAlign: "end" }),
            ui.text(resetLabel(window.resetsAt, now), {
              size: 11,
              color: "text-weak",
              tabular: true,
              minW: 64,
              textAlign: "end"
            })
          ])
        ),
        quota?.windows.length ? null : ui.text("Usage unavailable", { size: 11, color: "text-weak" })
      ]);
    })
  );
}
function crossedResets(snapshot, time) {
  return snapshot?.providers.flatMap((item) => [
    ...item.windows.filter((window) => window.resetsAt !== null && window.resetsAt <= time).map((window) => `${item.provider}:${window.id}:${window.resetsAt}`),
    ...item.resetCredits?.expiresAt != null && item.resetCredits.expiresAt <= time ? [`${item.provider}:reset-credits:${item.resetCredits.expiresAt}`] : [],
    ...(item.resetCredits?.groups ?? []).flatMap(
      (group) => group.expirations.filter((at) => at !== null && at <= time).map((at) => `${item.provider}:${group.type}:${at}`)
    )
  ]).sort().join("|") ?? "";
}
module.exports = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server");
  const Store = ctx.GetService("Store");
  const memory = Store.Memory("global-usage-v1", {});
  const saved = memory.Get().snapshot;
  const changed = ctx.CreateSignal();
  let state = { snapshot: isSnapshot(saved) ? saved : void 0, busy: false, offline: false };
  let now = Date.now();
  const usage = new SharedUsage(
    async (refresh2) => {
      const res = await Server.RpcAsync("riggyz.usage", "snapshot", { refresh: refresh2 });
      const snapshot = res.json?.output;
      if (!res.ok || !isSnapshot(snapshot)) throw new Error("Usage unavailable");
      return snapshot;
    },
    state.snapshot,
    (next) => {
      state = next;
      if (next.snapshot) memory.Set({ snapshot: next.snapshot });
      changed.Fire();
    }
  );
  const refresh = (force = false) => void usage.refresh(force);
  let resetKey = "";
  const tick = setInterval(() => {
    now = Date.now();
    changed.Fire();
    const crossed = crossedResets(state.snapshot, now);
    if (crossed && crossed !== resetKey) {
      resetKey = crossed;
      refresh(true);
    }
  }, 15e3);
  const poll = setInterval(() => refresh(), 3e4);
  ctx.FocusChanged.Connect((focused) => {
    if (!focused) return;
    now = Date.now();
    changed.Fire();
    refresh();
  });
  ctx.Disposing.Connect(() => {
    usage.dispose();
    clearInterval(tick);
    clearInterval(poll);
  });
  ctx.AddSlot({
    id: "usage-wheel",
    at: "session.header",
    // Before the native context wheel.
    order: 0,
    render: (view) => view.Memo(
      "usage-wheel",
      `${changed.Version()}`,
      () => ui.tooltip({ side: "bottom" }, [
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
              if (event.entered) refresh();
            })
          },
          [ui.canvas({ w: 20, h: 20, viewBox: [20, 20], shapes: ringShapes(state, now) })]
        ),
        details(state, now)
      ])
    )
  });
  refresh();
});
