#!/usr/bin/env python3
"""Builds the single-file stock analyzer from the source parts.

Usage: python3 build.py VERSION [OUT_DIR]
Writes OUT_DIR/stock-analyzer-vVERSION.html (default OUT_DIR is the folder above src).
"""
import os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
version = sys.argv[1]
out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(here)
read = lambda n: open(os.path.join(here, n), encoding='utf8').read()

top, app, bottom = read('page-top.html'), read('app.js'), read('page-bottom.html')
personal = read('personal.js')  # השכבה האישית: רשימת מעקב והיסטוריה
app, n = re.subn(r"meta: \{ version: '[^']*'", f"meta: {{ version: '{version}'", app)
assert n == 1, n
out = (top.rstrip('\n') + '\n<script>{\n' + app.rstrip('\n') + '\n}</script>\n<script>\n' + personal.rstrip('\n') + '\n</script>\n'
       + "<script>SAP.init(window.claude ? { storage: 'claude', links: false, deepLink: false } : {});</script>\n" + bottom)
assert 'קורס' not in out
path = os.path.join(out_dir, f'stock-analyzer-v{version}.html')
open(path, 'w', encoding='utf8').write(out)
print(path, len(out))
