import { build } from "esbuild"
import manifest from "../package.json"

// OpenCode Desktop loads `gui/` as a Psychoscript folder; both files are committed so Git installs need no build.
await build({
  entryPoints: ["src/gui/init.ts"],
  outfile: "gui/init.js",
  bundle: true,
  format: "cjs",
  target: "es2021",
  platform: "neutral",
  external: ["@opencode/*", "@rune/*"],
  legalComments: "none",
  logLevel: "warning",
})

await Bun.write(
  "gui/plugin.toml",
  `#:schema ../node_modules/@opencode/plugin/gui-experimental/plugin.schema.json
id = "riggyz-usage"
name = "Usage"
version = "${manifest.version}"
contract = "1.22"
entry = "init.js"
description = "${manifest.description}"
capabilities = ["server-rpc"]
`,
)
