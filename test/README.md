# Verification scripts

These run the plugin's real code paths in plain Node, without a browser and
without resuming any DSH session:

| Script | What it proves |
|---|---|
| `verify-schemas.mjs` | Every registered tool schema compiles through the real `defineTool` pipeline and emits valid JSON Schema (`required` is a name array, no schema-style flags). |
| `verify-authz.mjs` | The grant model end to end, through the plugin's own management route and tool executor: default-closed, least-privilege inheritance in both directions, title/id resolution, transcript projection, and refusal messages. Writes to a throwaway `.verify-store` and removes it. |
| `verify-client.mjs` | The browser half renders: the title-bar trigger, the fixed-position overlay, the dialog, the localized copy, and the per-conversation sections — with a minimal React stub. |

## Run

The scripts import `@deepseek-ai/dsh-tools` from the running installation, so
point them at a DSH install. Helpers are resolved through `DSH_INSTALL_DIR`,
and the scripts must run on the Electron runtime (ASAR-aware) when DSH lives
inside `app.asar`:

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
$env:DSH_INSTALL_DIR = '<...>/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh'
& '<...>/DeepSeek Harness.exe' test/verify-schemas.mjs
& '<...>/DeepSeek Harness.exe' test/verify-authz.mjs
& '<...>/DeepSeek Harness.exe' test/verify-client.mjs
```

Each script prints `ok:` lines and exits non-zero on a failure; the assertion
count is the line count of `ok:`.
