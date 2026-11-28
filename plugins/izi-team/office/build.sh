#!/usr/bin/env bash
# Nối office/src/* thành office/index.html (một file, không phụ thuộc mạng). Không dùng bundler ngoài.
set -euo pipefail
cd "$(dirname "$0")"
ORDER=(map.js events.js sprites.js world.js behaviors.js render.js audio.js gif.js ui.js main.js)
python3 - "${ORDER[@]}" <<'PY'
import sys, io
order = sys.argv[1:]
tpl = open("src/index.tpl.html", encoding="utf-8").read()
css = open("src/style.css", encoding="utf-8").read()
js = "\n".join("// ==== src/%s ====\n%s" % (f, open("src/" + f, encoding="utf-8").read()) for f in order)
if "</script" in js: raise SystemExit("mã nguồn chứa </script>")
import json as _j
pv = _j.load(open("../.claude-plugin/plugin.json", encoding="utf-8")).get("version", "")
out = tpl.replace("/*STYLE*/", css).replace("/*SCRIPT*/", js).replace("__IZI_PV__", pv)
open("index.html", "w", encoding="utf-8").write(out)
print("index.html: %d KB" % (len(out.encode()) // 1024))
import shutil; shutil.copyfile("src/hub.html", "hub.html"); print("hub.html")
PY
