#!/bin/sh
# הרצת כל הבדיקות על קובץ בנוי. שימוש: sh tests/run-all.sh stock-analyzer-vX.html   (צריך jsdom: npm i jsdom@24)
set -e
H=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); D=$(dirname "$0"); export SA_HTML="$H"
node "$D/core.test.js"
node "$D/fx.test.js"
node "$D/v08.test.js"
node "$D/v09.test.js"
node "$D/v091.test.js"
node "$D/v092.test.js"
node "$D/v095.test.js"
node "$D/v096.test.js"
node "$D/v097.test.js"
node "$D/v098.test.js"
node "$D/v099.test.js"
node "$D/v0910.test.js"
node "$D/v0911.test.js"
node "$D/v0912.test.js"
node "$D/v0913.test.js"
node "$D/v0914.test.js"
node "$D/v0914ui.test.js"
node "$D/v0915.test.js"
node "$D/v0916.test.js"
node "$D/v0917.test.js"
node "$D/v0918.test.js"
node "$D/v0919.test.js"
node "$D/v0920.test.js"
node "$D/v0924.test.js"
node "$D/v0925.test.js"
node "$D/v0926.test.js"
node "$D/v0927.test.js"
node "$D/v0928.test.js"
node "$D/v0929.test.js"
node "$D/v0930.test.js"
node "$D/v0931.test.js"
node "$D/v0931c.test.js"
node "$D/v0932.test.js"
node "$D/v0933.test.js"
node "$D/v0934.test.js"
# הבדיקה הזו צריכה נתוני ספק שמורים, שלא נשמרים במאגר הציבורי. בלעדיהם כתוב במפורש שהיא לא רצה
if [ -f "${FX:-/mnt/project-files/stock-app/accuracy/fixtures}/CAT.json" ] && [ -d "$D/../data/edgar" ]; then REPO="$D/.." node "$D/v0935.test.js"; else echo "SKIP v0935.test.js: אין כאן את נתוני הספק השמורים"; fi
node "$D/v0936.test.js"
node "$D/v0937.test.js"
node "$D/v0938.test.js"
node "$D/v0940.test.js"
node "$D/v1100.test.js"
node "$D/v1200.test.js"
node "$D/v1201.test.js"
# גרסת האתר שאפשר להתקין: רק כשקובץ האפליקציה נמצא ליד הדף
# ב־"a && b" set -e לא עוצר כשהבדיקה נכשלת, לכן if
if [ -f "$(dirname "$H")/manifest.webmanifest" ]; then node "$D/web.test.js"; fi
# כל קבוצה צריכה לצאת בהצלחה וגם לכתוב ALL PASSED. צינור עם tail היה מסתיר קריסה
grp() { n=$1; shift; c=0; out=$("$@" 2>&1) || c=$?; echo "$out" | tail -1; [ $c -eq 0 ] && echo "$out" | grep -q "ALL PASSED" && ! echo "$out" | grep -q "^FAIL" || { echo "$out" | grep -E "^FAIL|ERROR" | head -5; echo "FAIL group $n (exit $c)"; exit 1; }; }
grp personal-unit node "$D/personal-unit.js" "$D/../src/personal.js"
grp personal-integ node "$D/personal-integ.js" "$H"
for m in prov avgo2 avgoed p402 p402ovprem p402incprem migrate fail none; do node "$D/j26b.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL provider $m"; exit 1; }; done
for m in claude deepfail nf denied mismatch; do node "$D/j27b.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL claude $m"; exit 1; }; done
for m in stopclaude stopdeep stopprov; do node "$D/j28.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL stop $m"; exit 1; }; done
node "$D/j29.js" claude | grep -q "ERRORS \[\]" || { echo "FAIL text"; exit 1; }
node "$D/pretest.js" | grep -q "PRETEST PASSED" || { echo "FAIL pretest"; exit 1; }
# בדיקות של סקריפטי הנתונים: רק כשהסקריפטים נמצאים ליד הבדיקות (במאגר בגיטהאב). בלעדיהם כתוב במפורש שהן לא רצו
if [ -f "$D/../scripts/edgar.mjs" ]; then EDGAR_NO_RUN=1 node "$D/edgar-debt-splits.test.mjs"; else echo "SKIP edgar-debt-splits.test.mjs: אין כאן את סקריפטי הנתונים (הוא רץ בבדיקות במאגר)"; fi
if [ -f "$D/../scripts/edgar.mjs" ]; then node "$D/edgar-refresh.test.mjs"; else echo "SKIP edgar-refresh.test.mjs: אין כאן את סקריפטי הנתונים (הוא רץ בבדיקות במאגר)"; fi
if [ -f "$D/../scripts/edgar.mjs" ]; then node "$D/edgar-prevcik.test.mjs"; else echo "SKIP edgar-prevcik.test.mjs: אין כאן את סקריפטי הנתונים (הוא רץ בבדיקות במאגר)"; fi
if [ -f "$D/../scripts/edgar.mjs" ]; then node "$D/edgar-1200.test.mjs"; else echo "SKIP edgar-1200.test.mjs: אין כאן את סקריפטי הנתונים (הוא רץ בבדיקות במאגר)"; fi
if [ -f "$D/../scripts/oneoff.mjs" ]; then node "$D/oneoff.test.mjs"; else echo "SKIP oneoff.test.mjs: אין כאן את סקריפטי הנתונים"; fi
if [ -f "$D/../scripts/top-lib.mjs" ]; then node "$D/top.test.mjs"; else echo "SKIP top.test.mjs: אין כאן את סקריפטי הנתונים (הוא רץ בבדיקות במאגר)"; fi
# כל קובץ בדיקה בתיקייה חייב להיות מוזכר בקובץ הזה, כדי שבדיקה חדשה לא תישאר בלי הרצה
for f in "$D"/*.test.js "$D"/*.test.mjs; do [ -e "$f" ] || continue; b=$(basename "$f"); grep -q "$b" "$0" || { echo "FAIL: $b לא מורץ ב־run-all.sh"; exit 1; }; done
echo "all test groups passed"
