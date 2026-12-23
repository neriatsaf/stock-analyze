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
# גרסת האתר שאפשר להתקין: רק כשקובץ האפליקציה נמצא ליד הדף
[ -f "$(dirname "$H")/manifest.webmanifest" ] && node "$D/web.test.js"
node "$D/personal-unit.js" "$D/../src/personal.js" | tail -1
node "$D/personal-integ.js" "$H" | tail -1
for m in prov avgo2 avgoed p402 p402ovprem p402incprem migrate fail none; do node "$D/j26b.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL provider $m"; exit 1; }; done
for m in claude deepfail nf denied mismatch; do node "$D/j27b.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL claude $m"; exit 1; }; done
for m in stopclaude stopdeep stopprov; do node "$D/j28.js" $m | grep -q "ERRORS \[\]" || { echo "FAIL stop $m"; exit 1; }; done
node "$D/j29.js" claude | grep -q "ERRORS \[\]" || { echo "FAIL text"; exit 1; }
node "$D/pretest.js" | grep -q "PRETEST PASSED" || { echo "FAIL pretest"; exit 1; }
echo "all test groups passed"
