#!/usr/bin/env bash
# install.sh — install the quota-panel plugin into Hermes Agent Desktop.
# Copies the frontend + backend into ~/.hermes and enables the backend in
# config.yaml, then reminds you to restart the app once.
set -euo pipefail

HERMES_HOME="${HERMES_HOME:-$HOME/.hermes}"
SRC="$(cd "$(dirname "$0")" && pwd)"

echo "→ Installing frontend (desktop plugin)…"
mkdir -p "$HERMES_HOME/desktop-plugins/quota-panel"
cp "$SRC/desktop-plugins/quota-panel/plugin.js" \
   "$HERMES_HOME/desktop-plugins/quota-panel/plugin.js"

echo "→ Installing backend (gateway API)…"
mkdir -p "$HERMES_HOME/plugins/quota-panel/dashboard"
cp "$SRC/plugins/quota-panel/dashboard/manifest.json" \
   "$SRC/plugins/quota-panel/dashboard/plugin_api.py" \
   "$HERMES_HOME/plugins/quota-panel/dashboard/"

echo "→ Enabling backend in $HERMES_HOME/config.yaml…"
HERMES_HOME="$HERMES_HOME" python3 - <<'PY'
import os
from pathlib import Path

p = Path(os.environ["HERMES_HOME"]) / "config.yaml"
t = p.read_text(encoding="utf-8") if p.exists() else ""
if "quota-panel" in t:
    print("  already enabled")
elif "plugins:\n  enabled: []" in t:
    p.write_text(t.replace(
        "plugins:\n  enabled: []",
        "plugins:\n  enabled:\n    - quota-panel",
    ), encoding="utf-8")
    print("  enabled (replaced empty list)")
elif "plugins:" in t and "enabled:" in t.split("plugins:", 1)[1]:
    # append under an existing enabled: list
    lines = t.splitlines(keepends=True)
    out, in_plugins, done = [], False, False
    for line in lines:
        out.append(line)
        s = line.strip()
        if s == "plugins:":
            in_plugins = True
        elif in_plugins and s.startswith("enabled:") and not done:
            if s in ("enabled:", "enabled: []"):
                if s == "enabled: []":
                    out[-1] = line.replace("enabled: []", "enabled:")
                out.append("    - quota-panel\n")
                done = True
            in_plugins = False
    if done:
        p.write_text("".join(out), encoding="utf-8")
        print("  enabled (appended)")
    else:
        print("  NOTE: add `- quota-panel` to plugins.enabled in config.yaml manually")
else:
    with p.open("a", encoding="utf-8") as f:
        f.write("\nplugins:\n  enabled:\n    - quota-panel\n")
    print("  enabled (created section)")
PY

cat <<'EOF'

✓ quota-panel installed.

Next (one time only):
  1. Fully restart the Hermes desktop app (⌘Q / Quit, then reopen) —
     plugin backends mount at app startup.
  2. Click the 「余量 / Quota」chip in the window's top-right title bar.

Uninstall: see README.md.
EOF
