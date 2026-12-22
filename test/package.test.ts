import { expect, test } from "bun:test"
import manifest from "../package.json"

test("Git installs do not trigger npm dependency preparation", () => {
  // Pacote prepares Git dependencies with any of these scripts, even with ignoreScripts.
  const scripts: Record<string, string> = manifest.scripts
  for (const name of ["build", "preinstall", "install", "postinstall", "prepack", "prepare"]) {
    expect(scripts[name]).toBeUndefined()
  }
  expect("workspaces" in manifest).toBe(false)
  expect(scripts["build:gui"]).toBe("bun scripts/build-gui.ts")
})

test("the desktop plugin folder is present and included in the package", async () => {
  expect(manifest.files).toContain("gui")
  expect(manifest.exports["./gui-experimental"]).toBe("./gui/plugin.toml")
  expect(await Bun.file(new URL("../gui/init.js", import.meta.url)).exists()).toBe(true)
  const toml = await Bun.file(new URL("../gui/plugin.toml", import.meta.url)).text()
  expect(toml).toContain(`version = "${manifest.version}"`)
  expect(toml).toContain('entry = "init.js"')
  expect(toml).toContain('capabilities = ["server-rpc"]')
})
