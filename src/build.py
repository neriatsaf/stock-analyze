#!/usr/bin/env python3
"""Builds the single-file stock analyzer from the source parts.

Usage: python3 build.py VERSION [OUT_DIR]
Writes OUT_DIR/stock-analyzer-vVERSION.html (default OUT_DIR is the folder above src),
and OUT_DIR/web-vVERSION/ with the installable version of the GitHub site.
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
# רשימת המניות המובילות של יום הבנייה: לדף בקלוד, שאין לו גישה לרשת, ולאתר כשאין רשת
import json
tdir = os.path.join(os.path.dirname(here), 'data', 'top')
if os.path.exists(os.path.join(tdir, 'list.json')) and not os.environ.get('NO_TOP'):
    J = lambda n: json.load(open(os.path.join(tdir, n), encoding='utf8'))
    H = J('history.json')
    snap = json.dumps({'list': J('list.json'), 'history': {'start': H['start'], 'cohorts': H.get('cohorts', [])[-24:]}}, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    assert app.count('const TOP_SNAP = null;') == 1
    app = app.replace('const TOP_SNAP = null;', f'const TOP_SNAP = {snap};')
out = (top.rstrip('\n') + '\n<script>{\n' + app.rstrip('\n') + '\n}</script>\n<script>\n' + personal.rstrip('\n') + '\n</script>\n'
       + "<script>SAP.init(window.claude ? { storage: 'claude', links: false, deepLink: false } : {});</script>\n" + bottom)
assert 'קורס' not in out
path = os.path.join(out_dir, f'stock-analyzer-v{version}.html')
open(path, 'w', encoding='utf8').write(out)
print(path, len(out))

# גרסת האתר בגיטהאב: אותו דף, עם קובץ אפליקציה, סמלים ושכבת שמירה, כדי שאפשר יהיה להתקין אותו.
# הגרסה בקלוד לא משתנה.
import shutil
web = os.path.join(here, 'web')
wout = os.path.join(out_dir, f'web-v{version}')
if os.path.isdir(wout): shutil.rmtree(wout)
os.makedirs(os.path.join(wout, 'icons'))
head = read('web/head.html').rstrip('\n')
btn = '<button type="button" id="installBtn" class="sm" hidden>התקנה כאפליקציה</button>\n  <p class="small" id="iosHint" hidden>להתקנה כאפליקציה: כפתור השיתוף בספארי, ואז ״הוספה למסך הבית״.</p>'
wpage = out.replace('</head>', head + '\n</head>', 1)
assert wpage != out
assert wpage.count('<!--install-->') == 1
wpage = wpage.replace('<!--install-->', btn, 1)
wpage = wpage.replace('</body>', read('web/install.js').rstrip('\n') + '\n</body>', 1)
assert 'id="installBtn"' in wpage and "register('sw.js'" in wpage
open(os.path.join(wout, 'index.html'), 'w', encoding='utf8').write(wpage)
open(os.path.join(wout, 'sw.js'), 'w', encoding='utf8').write(read('web/sw.js').replace('__VERSION__', version))
shutil.copy(os.path.join(web, 'manifest.webmanifest'), wout)
for f in os.listdir(os.path.join(web, 'icons')): shutil.copy(os.path.join(web, 'icons', f), os.path.join(wout, 'icons'))
print(wout)

# הדף בקלוד: אותו דף, ולידו הדוחות והמדידות של כל החברות, קובץ לכל אות ראשונה (לדף בקלוד אין גישה לרשת). 12 השנים האחרונות
co = os.path.join(out_dir, f'claude-v{version}')
if os.path.isdir(co): shutil.rmtree(co)
os.makedirs(os.path.join(co, 'data', 'co'))
shutil.copy(path, os.path.join(co, 'index.html'))
root, by = os.path.dirname(here), {}
for d, k in (('edgar', 'ed'), ('filings', 'fl')):
    p = os.path.join(root, 'data', d)
    for f in sorted(os.listdir(p)) if os.path.isdir(p) else []:
        if not re.fullmatch(r'[A-Z][A-Z.]*\.json', f): continue
        j = json.load(open(os.path.join(p, f), encoding='utf8'))
        if k == 'ed': j['years'] = (j.get('years') or [])[-12:]; j.pop('q', None)
        by.setdefault(f[0], {}).setdefault(f[:-5], {})[k] = j
for L, m in by.items():
    with open(os.path.join(co, 'data', 'co', L + '.json'), 'w', encoding='utf8') as h:
        h.write('{\n' + ',\n'.join(json.dumps(t) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for t, v in sorted(m.items())) + '\n}\n')
for f in ('fresh.json',):
    if os.path.exists(os.path.join(root, 'data', 'top', f)): os.makedirs(os.path.join(co, 'data', 'top'), exist_ok=True); shutil.copy(os.path.join(root, 'data', 'top', f), os.path.join(co, 'data', 'top', f))
print(co)
