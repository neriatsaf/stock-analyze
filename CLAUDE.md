# מנתח מניות: כללי עבודה

## כללי עיצוב

1. הממשק בעברית ומימין לשמאל: להשתמש במאפיינים לוגיים (margin-inline, padding-inline) ולא ב־left/right. מספרים וטיקרים במחלקה num.
2. להשתמש רק במשתני העיצוב הקיימים ב־src/page-top.html, בלי ספריות או גופנים חדשים. אזור לחיצה 44px לפחות, טקסט 12px לפחות.
3. אחרי כל שינוי עיצוב: לבנות, להריץ tests/run-all.sh ולצלם מסך ברוחב 390 ו־1280, בבהיר ובכהה, לפני שמראים לנריה.

התיקייה .claude/skills/ui-ux-pro-max היא רשימת בדיקה בלבד. היא לא סיבה לעיצוב מחדש, וכשהיא סותרת את הכללים כאן, הכללים כאן קובעים.

## פקודות

```sh
python3 src/build.py 0.9.40 /tmp/build
NODE_PATH=tests/node_modules sh tests/run-all.sh index.html
NODE_PATH=tests/node_modules node scripts/screens.mjs index.html /tmp/screens
```
