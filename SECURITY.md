# Security

The source and versioned releases are distributed on GitHub. `private: true` prevents accidental npm publishing; it does not make the GitHub repository private. No public license has been selected (`UNLICENSED`); do not add a license or publish to npm without the owner's approval.

## Boundaries

- OpenCode owns credentials, sign-in and refresh. The plugin never reads auth files/Keychain or exports tokens.
- Only allowlisted quota fields and account references/labels are cached in OpenCode's global plugin storage. That data is outside this repository.
- Claude observation reads known response headers only: no prompts, request authorization headers or response bodies.
- Codex uses a private usage endpoint. Compatibility can change; this is not a supported public REST contract.
- Tests use mocked credentials and responses; CI needs no provider credentials or authenticated quota calls.
- Never attach raw logs, credential stores, provider response bodies, emails or device codes to an issue. Redact account details from screenshots.

Report problems privately to the repository owner. Do not include live secrets in a report.

## Dependency advisories

Checked December 22, 2026 against `@opencode/plugin@2.6.7`. All findings are inherited through the SDK's `@opencode/util` (npm/arborist tooling). When OpenCode loads the server plugin it resolves `@opencode/plugin` imports to the host's own runtime modules, and the desktop GUI bundle externalizes `@opencode/*`, so the plugin never executes this installed copy. That is not a claim that the SDK is unaffected.

| Dependency                    | Severity | Status                                                                                                                                                             |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ws` 8.22                     | high     | Fixed: a same-major `overrides` entry (`^8.23.0`) stays inside `@effect/platform-node-shared`'s `^8.22.0` range.                                                   |
| `tar` 7.x                     | high     | Open: 22 advisories (for example https://github.com/advisories/GHSA-343g-5v7x-x325); every fix is in major 8, outside `node-gyp`'s and `pacote`'s `^7` ranges.     |
| `glob`, `minimatch`, `semver` | moderate | Open: for example https://github.com/advisories/GHSA-3g3m-2fjr-6pw4 and https://github.com/advisories/GHSA-g3hv-75wg-m249; patched releases fall outside SDK pins. |

Avoid untested major overrides; recheck when adopting a compatible SDK update. `bun audit` reports all findings. CI gates high/critical findings without suppressing them, so the audit step fails until upstream moves `tar` to major 8.
