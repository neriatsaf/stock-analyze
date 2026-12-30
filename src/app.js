const Y = new Date().getFullYear();
// שנות הכספים של החברה: שנת תחזית i מסומנת FISC.base + i ומסתיימת בסוף החודש FISC.m.
// שנת התחזית הראשונה היא הראשונה שמסתיימת יותר משלושה חודשים מהיום, כך שהחישוב לא קופץ ב־1 בינואר.
const DAY = 864e5, FISC = { m: 12, base: Y };
const lastDay = (y, m) => new Date(y, m, 0, 12);
const fyEnd = (L, m) => m <= 5 ? lastDay(L + 1, m) : lastDay(L, m);
// תאריך סוף שנת כספים: שנה שמסתיימת בשבוע הראשון של חודש נחשבת כמסתיימת בחודש הקודם
function fyDate(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (!m) return null;
  let y = +m[1], mo = +m[2];
  if (m[3] && +m[3] <= 7) { mo--; if (!mo) { mo = 12; y--; } }
  return { y, m: mo, L: mo <= 5 ? y - 1 : y };
}
function setFiscal(m) {
  m = m >= 1 && m <= 12 ? Math.round(m) : 12;
  const lim = Date.now() + 91 * DAY;
  let L = Y - 2; while (fyEnd(L, m) <= lim) L++;
  FISC.m = m; FISC.base = L - 1; return FISC;
}
setFiscal(12);
const fyL = i => FISC.base + i;
// שם השנה בטקסט: שנת כספים שמסתיימת בינואר עד מאי נקראת לפי שתי השנים, למשל 2027/28, כדי שלא תתבלבל עם השם שהחברה נותנת לה
const fyLab = i => FISC.m <= 5 ? `${fyL(i)}/${String(fyL(i) + 1).slice(2)}` : String(fyL(i));
const yrsTo = i => Math.max(0.25, Math.round((fyEnd(fyL(i), FISC.m) - Date.now()) / (365.25 * DAY) * 100) / 100);
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

/* =====================================================================
   הגדרות (CONFIG). כל סף אפשר לשנות בממשק, בהגדרות המתקדמות.
   ===================================================================== */
const DEF = {
  rfDef: 4.84, erpLow: 4, erpMed: 5, erpHigh: 8,
  watch: 15, haircut: 20,
  capX: 1.8, country: 20, earlyMult: 20, cycCut: 30, wInd: 40, wHist: 35, wGro: 25, mktPE: 16.6, reitMult: 15,
  ctryPrem: 1.5, termG: 2.5, relGap: 15, bull: 10, dcfGap: 35,
  minMcap: 300, priceMin: 5, insiderHigh: 75,
  growthClass: 15, growthPass: 20, growthHist: 10, reboundGap: 15,
  stableTol: 5, pyPass: 8, pyBorder: 3,
  levPass: 2, levBorder: 4,
  runPass: 1.5, fpPass: 2, fpBorder: 3,
  floorPass: 30, floorBorder: 70
};
const SETS = [
  { g: 'תשואה נדרשת', items: [
    ['rfDef', 'תשואת אג״ח ארה״ב ל־10 שנים, % (כשלא נמצאה)', 'האלטרנטיבה הבטוחה. התשואה הנדרשת היא התשואה הזו ועוד פרמיה לפי רמת הסיכון. ברירת המחדל: 4.84% ב־18.12.2026.'],
    ['erpLow', 'פרמיה לסיכון נמוך, %', 'חברה יציבה עם יתרון תחרותי.'],
    ['erpMed', 'פרמיה לסיכון בינוני, %', 'חברת צמיחה, או חברה יציבה בלי יתרון ברור.'],
    ['erpHigh', 'פרמיה לסיכון גבוה, %', 'חברה בשלב מוקדם. רבות מהן לא מצליחות, ולכן ההצלחות צריכות לפצות.'],
    ['watch', 'טווח מעקב, %', 'אם המחיר גבוה מהשווי ההוגן בפחות מזה, הבדיקה של מחיר מול שווי גבולית ולא נכשלת. היא לא משפיעה על המסקנה.'],
    ['haircut', 'תרחיש רע, % הורדה מהתחזיות', 'אנליסטים נוטים להיות אופטימיים. התרחיש הרע הוא הקצה הנמוך של טווח השווי.'],
    ['bull', 'תרחיש טוב, % תוספת לתחזיות', ''],
    ['relGap', 'פער צמיחה מהעבר שמעליו התחזית נלקחת רק בחלקה, נקודות אחוז', 'כשהתחזית מניחה צמיחה גבוהה בהרבה מהעבר, לוקחים רק חצי מהעודף.']] },
  { g: 'מכפיל', items: [
    ['cycCut', 'הורדה מקסימלית ברווח בשיא מחזורי, %', 'בענף מחזורי, כששולי הרווח הצפויים גבוהים מהממוצע בעבר, מורידים חצי מהפער, עד התקרה הזו.'],
    ['wInd', 'משקל מכפיל הענף, %', ''], ['wHist', 'משקל המכפיל ההיסטורי של החברה, %', ''], ['wGro', 'משקל ההתאמה לצמיחה, %', ''],
    ['mktPE', 'מכפיל הרווח הצפוי של המדד היום', 'פקטסט, 11.12.2026. המכפיל ההיסטורי של חברה נמדד ביחס למדד, ומוכפל במכפיל הזה.'],
    ['reitMult', 'מכפיל תזרים לקרן נדל״ן', ''], ['termG', 'צמיחה ארוכת טווח בשווי לפי תזרים, %', ''], ['ctryPrem', 'תוספת לתשואה הנדרשת לחברה משוק מתפתח בשווי לפי תזרים, %', 'חברות ממדינות מפותחות, כמו מערב אירופה, יפן וישראל, לא מקבלות הנחה ולא תוספת.'], ['dcfGap', 'פער בין שתי שיטות השווי שמסומן לבדיקה, %', ''],
    ['capX', 'מכפיל מקסימלי, פי כמה ממכפיל הענף', 'מונע שילוב של יתרונות, היסטוריה וצמיחה שמנפח את השווי.'],
    ['country', 'הנחה במכפיל לחברה משוק מתפתח, %', 'סיכון מדינה, מטבע ופיקוח חלש יותר.'],
    ['earlyMult', 'מכפיל ברירת מחדל לחברה בשלב מוקדם', 'משמש אם לא נבחר סקטור.']] },
  { g: 'בדיקות', items: [
    ['minMcap', 'שווי שוק מינימלי, מיליוני $', 'חברות קטנות מאוד נסחרות בדלילות, ויש עליהן פחות מידע אמין.'],
    ['priceMin', 'מחיר מניה מינימלי, $', 'מניות במחיר נמוך מאוד הן לרוב חברות קטנות או במצוקה.'],
    ['growthClass', 'צמיחה שמגדירה חברת צמיחה, %', 'מתחת לזה החברה נבחנת כחברה יציבה.'],
    ['growthPass', 'צמיחה מלאה לחברת צמיחה, %', 'בין הסף הקודם לזה הצמיחה נחשבת גבולית.'],
    ['growthHist', 'צמיחה בשלוש השנים האחרונות לחברת צמיחה, %', 'גם העבר צריך להראות צמיחה, לא רק התחזית.'],
    ['reboundGap', 'מרחק מהשיא שנחשב התאוששות, %', 'אם ההכנסות עדיין נמוכות כך מהשיא, צמיחה צפויה היא חזרה לשיא ולא צמיחה.'],
    ['levPass', 'חוב נטו תקין, פי כמה מהרווח השנתי', 'כמה שנים של רווח צריך כדי להחזיר את החוב.'],
    ['levBorder', 'חוב נטו גבולי, פי כמה מהרווח', 'מעל זה החוב מסוכן.'],
    ['pyPass', 'שנים רווחיות ברציפות', 'רווחיות לאורך זמן מראה שהעסק עמיד גם בשנים קשות.'],
    ['runPass', 'מזומן מול ההפסדים עד הרווח, פי כמה', 'כרית ביטחון למקרה שהדרך לרווח תתארך.'],
    ['fpPass', 'רווח ראשון תוך שנים', 'ככל שהרווח רחוק יותר, התחזית פחות אמינה.']] }
];
const T = { ...DEF };

const CONFIG = {
  meta: { version: '0.6.13', currency: '$' },
  sectors: [
    { n: 'מדד אס אנד פי 500, אם אין סקטור מתאים', m: 16.6, src: 'פקטסט, מכפיל רווח צפוי ל־12 חודשים, 11.12.2026' },
    { n: 'פיננסים', m: 14.6, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'אנרגיה', m: 11.5, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'צרכנות בסיסית', m: 23.6, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'צרכנות מחזורית', m: 25.1, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'תעשייה', m: 22.1, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'טכנולוגיית מידע', m: 16.2, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'שירותי תקשורת', m: 17.0, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'בריאות', m: 19.2, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'תשתיות', m: 16.8, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'נדל״ן', m: 34.9, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' },
    { n: 'חומרי גלם', m: 16.9, src: 'סיבליס ריסרץ׳, מכפיל רווח צפוי ל־12 חודשים, 30.11.2026' }
  ],
  caps: { 'נמוך': 7, 'בינוני': 5, 'גבוה': 2 },
  fields: [
    { k: 'name', l: 'שם החברה', t: 'text' },
    { k: 'country', l: 'מדינה', t: 'sel', opts: [['us', 'ארה״ב או קנדה'], ['dev', 'מדינה מפותחת אחרת, כולל ישראל'], ['em', 'שוק מתפתח']] },
    { k: 'productRevenue', l: 'יש הכנסות ממוצר משלה', t: 'yn' },
    { k: 'biotech', l: 'חברת ביוטק', t: 'yn' },
    { k: 'price', l: 'מחיר מניה', u: '$' },
    { k: 'shares', l: 'מספר מניות', u: 'מיליונים' },
    { k: 'marketCap', l: 'שווי שוק', u: 'מיליונים' },
    { k: 'insiderPct', l: 'אחזקת בעלי עניין', u: '%' },
    { k: 'revGrowth', l: 'צמיחת הכנסות בשנה האחרונה', u: '%' },
    { k: 'revGrowth3y', l: 'צמיחת הכנסות צפויה', u: '% לשנה' },
    { k: 'profitYears', l: 'שנים רווחיות ברציפות' },
    { k: 'revTTM', l: 'הכנסות ב־12 החודשים האחרונים', u: 'מיליונים' },
    { k: 'revPeak', l: 'הכנסות בשיא', u: 'מיליונים' },
    { k: 'niTTM', l: 'רווח נקי ב־12 החודשים האחרונים', u: 'מיליונים' },
    { k: 'niPeak', l: 'רווח נקי בשיא', u: 'מיליונים' },
    { k: 'niRest', l: 'הפסד צפוי ליתרת שנת הכספים הנוכחית', u: 'מיליונים' },
    ...[1, 2, 3, 4, 5].map(i => ({ k: 'ni' + i, l: `רווח נקי צפוי ב־${fyL(i)}`, fy: i, u: 'מיליונים' })),
    { k: 'rev2', l: `הכנסות צפויות ב־${fyL(2)}`, fy: 2, u: 'מיליונים' },
    { k: 'dilution', l: 'גידול שנתי במספר המניות', u: '%' },
    ...[1, 2, 3, 4, 5].map(i => ({ k: 'eps' + i, l: `רווח למניה צפוי ב־${fyL(i)}`, fy: i, u: '$' })),
    { k: 'cash', l: 'מזומן', u: 'מיליונים' },
    { k: 'debt', l: 'חוב', u: 'מיליונים' },
    { k: 'debtDue', l: 'חוב שנפרע ב־12 החודשים הקרובים', u: 'מיליונים' },
    { k: 'sectorMult', l: 'מכפיל רווח של הענף' },
    { k: 'industry', l: 'ענף', t: 'text' },
    { k: 'method', l: 'שיטת הערכה', t: 'sel', opts: [['pe', 'רווח כפול מכפיל'], ['bank', 'בנק, ברוקר או ביטוח: הון עצמי ותשואה עליו'], ['reit', 'קרן נדל״ן: תזרים מהנכסים']] },
    { k: 'cyc', l: 'ענף מחזורי', t: 'yn' },
    { k: 'indGrowth', l: 'צמיחה צפויה ברווחי הענף', u: '% לשנה' },
    { k: 'histRel', l: 'מכפיל החברה בעבר ביחס למדד', u: 'פי' },
    { k: 'rf', l: 'תשואת אג״ח ארה״ב ל־10 שנים', u: '%' },
    { k: 'fcfTTM', l: 'תזרים חופשי בשנה האחרונה', u: 'מיליונים' },
    { k: 'ocfTTM', l: 'תזרים מפעילות, אותה שנה', u: 'מיליונים' },
    { k: 'dnaTTM', l: 'פחת והפחתות, אותה שנה', u: 'מיליונים' },
    { k: 'sbcTTM', l: 'תגמול במניות בשנה האחרונה', u: 'מיליונים' },
    { k: 'fcfConv', l: 'תזרים חופשי מול רווח, לאורך השנים', u: '%' },
    { k: 'ocfConv', l: 'תזרים מפעילות מול רווח, לאורך השנים', u: '%' },
    { k: 'riskChg', l: 'שינוי בגורמי הסיכון מהדוח השנתי הקודם', u: '%' },
    { k: 'marginAvg', l: 'שולי רווח ממוצעים בעבר', u: '%' },
    { k: 'histG', l: 'צמיחה בעבר ברווח למניה', u: '% לשנה' },
    { k: 'roic', l: 'תשואה על ההון המושקע, חציון שנים', u: '%' },
    { k: 'roe', l: 'תשואה על ההון העצמי, חציון שנים', u: '%' },
    { k: 'bvps', l: 'הון עצמי למניה', u: '$' },
    { k: 'ffoPS', l: 'תזרים מהנכסים למניה', u: '$' },
    { k: 'intCov', l: 'כיסוי ריבית', u: 'פי' },
    { k: 'curRatio', l: 'יחס שוטף', u: 'פי' }
  ],
  // types: v ערך, g צמיחה, s שלב מוקדם. must = חובה. red = "לא" הוא דגל אדום. bonus = נספר רק אם "כן". prem = מעלה את המכפיל
  questions: [
    { id: 'competence', text: 'אני מבין את העסק ואיך הוא מרוויח', types: 'vgs', red: 1, why: 'בלי להבין את העסק קשה לזהות מתי התחזיות שגויות.' },
    { id: 'oneTime', text: 'הרווחים שהוכנסו לא כוללים אירועים חד־פעמיים', types: 'vgs', red: 1, why: 'רווח או הפסד חד־פעמי מעוות את המכפיל ואת התחזית.' },
    { id: 'noDependence', text: 'אין תלות בלקוח אחד או בחוזה אחד', types: 'vgs', red: 1, why: 'אובדן לקוח מרכזי יכול למחוק חלק גדול מההכנסות בבת אחת.' },
    { id: 'aiSafe', text: 'אין טכנולוגיה חדשה שמאיימת להחליף את המוצר', types: 'vgs', red: 1, why: 'עסק שהמוצר שלו מתיישן מאבד את הרווחים מהר יותר מכל תחזית.' },
    { id: 'founderStays', text: 'אין עזיבה של מנהל מרכזי שהוביל את ההצלחה', types: 'vgs', red: 1, why: 'חילופי הנהלה בלתי צפויים מגדילים את אי־הוודאות.' },
    { id: 'cyclical', text: 'החברה לא מחזורית, או שהרווחים שהוכנסו לא בשיא המחזור', types: 'vgs', red: 1, why: 'בשיא המחזור הרווחים גבוהים זמנית, והמכפיל נראה זול באופן מטעה.' },
    { id: 'fcNotWorse', text: 'תחזיות האנליסטים לא ירדו בחודשים האחרונים', types: 'vg', must: 1, why: 'הורדת תחזיות מקדימה לרוב ירידה ברווחים ובמחיר.' },
    { id: 'predictable', text: 'ההכנסות והרווחים צפויים, בלי הפתעות גדולות בדוחות', types: 'v', why: 'בחברה יציבה התחזית אמינה יותר, וכך גם הערכת השווי.' },
    { id: 'noJump', text: 'הצמיחה ברווח לא נובעת בעיקר מרכישת חברות', types: 'v', red: 1, why: 'צמיחה מרכישות לא אומרת שהעסק עצמו גדל, ולעתים נקנית בחוב.' },
    { id: 'noDivTrap', text: 'הדיבידנד לא גבוה מהרווח שהחברה מייצרת', types: 'v', red: 1, why: 'דיבידנד שלא מכוסה ברווח צפוי להיחתך.' },
    { id: 'leader', text: 'לחברה יש יתרון תחרותי ברור (מותג, טכנולוגיה, עלויות, רשת לקוחות)', types: 'v', why: 'יתרון תחרותי שומר על הרווחים לאורך זמן, ולכן מוריד את רמת הסיכון.' },
    { id: 'momentum', text: 'קצב הצמיחה בהכנסות לא נעצר ברבעונים האחרונים', types: 'vg', red: 1, why: 'האטה חדה בהכנסות קודמת בדרך כלל להאטה ברווחים.' },
    { id: 'noInsiderSale', text: 'אין מכירות גדולות של מנהלים ובעלי עניין', types: 'gs', red: 1, why: 'מי שמכיר את החברה מבפנים ומוכר הרבה, אולי יודע משהו.' },
    { id: 'insiderBuy', text: 'מנהלים ובעלי עניין קנו מניות לאחרונה', types: 'gs', bonus: 1, why: 'קנייה בכסף פרטי היא סימן לאמון.' },
    { id: 'product', text: 'המוצר צפוי להגיע לשוק ולהכניס כסף בתוך שנתיים', types: 's', must: 1, why: 'בלי מוצר בשוק, כל התחזית היא השערה.' },
    { id: 'noDilution', text: 'יש מימון עד הרווח, בלי צורך בהנפקה גדולה', types: 's', must: 1, why: 'הנפקה גדולה מקטינה את החלק של כל מניה ברווח העתידי.' },
    { id: 'mgmt', text: 'להנהלה יש ניסיון מוכח בתחום', types: 's', must: 1, why: 'בחברה צעירה ההנהלה היא חלק גדול מהסיכוי להצליח.' }
  ],
  weights: { must: 3, heavy: 3, normal: 2, bonus: 1 }
};

/* חברות מומצאות להדגמה */
const DEMO_HIST = {
  'DEMO-V': [{ y: Y - 3, rev: 13200, ni: 1850 }, { y: Y - 2, rev: 13900, ni: 1980 }, { y: Y - 1, rev: 14300, ni: 2100 }, { y: Y, rev: 15000, ni: 2200 }],
  'DEMO-G': [{ y: Y - 3, rev: 820, ni: -520 }, { y: Y - 2, rev: 1100, ni: -440 }, { y: Y - 1, rev: 1440, ni: -360 }, { y: Y, rev: 1900, ni: -300 }],
  'DEMO-S': [{ y: Y - 2, rev: 0, ni: -70 }, { y: Y - 1, rev: 0, ni: -95 }, { y: Y, rev: 0, ni: -120 }]
};
const DEMOS = {
  'DEMO-V': { d: { name: 'הדגמה: חברת ערך', country: 'us', productRevenue: 'yes', biotech: 'no', price: 60, shares: 400, insiderPct: 8, revGrowth: 5, revGrowth3y: 6, profitYears: 12, revTTM: 15000, revPeak: 14800, niTTM: 2200, niPeak: 2250, ni1: 2400, ni2: 2600, ni3: 2750, rev2: 16500, cash: 1500, debt: 3500, sectorMult: 14.1 },
    q: { competence: 'yes', oneTime: 'yes', noDependence: 'yes', aiSafe: 'yes', founderStays: 'yes', cyclical: 'yes', fcNotWorse: 'yes', predictable: 'yes', noJump: 'yes', noDivTrap: 'yes', leader: 'yes', momentum: 'yes' } },
  'DEMO-G': { d: { name: 'הדגמה: חברת צמיחה', country: 'us', productRevenue: 'yes', biotech: 'no', price: 46, shares: 250, insiderPct: 12, revGrowth: 32, revGrowth3y: 28, revTTM: 1900, niTTM: -300, niRest: -80, ni1: -120, ni2: 450, ni3: 800, ni4: 1150, ni5: 1500, rev2: 3000, dilution: 3, cash: 1500, debt: 500, sectorMult: 25 },
    q: { competence: 'yes', oneTime: 'yes', noDependence: 'yes', aiSafe: 'yes', founderStays: 'yes', cyclical: 'yes', fcNotWorse: 'yes', momentum: 'yes', noInsiderSale: 'yes', insiderBuy: 'no' } },
  'DEMO-S': { d: { name: 'הדגמה: חברה בשלב מוקדם', country: 'us', productRevenue: 'no', biotech: 'yes', price: 6, shares: 150, insiderPct: 15, revGrowth: 0, niTTM: -120, niRest: -40, ni1: -140, ni2: -90, ni3: 60, ni4: 220, ni5: 400, cash: 400, debt: 50 },
    q: { competence: 'yes', oneTime: 'yes', noDependence: 'yes', aiSafe: 'yes', founderStays: 'yes', cyclical: 'yes', noInsiderSale: 'yes', insiderBuy: 'yes', product: 'yes', noDilution: 'yes', mgmt: 'no' } }
};

/* ---------- עזרים ---------- */
const TYPES = { value: 'חברה יציבה', growth: 'חברת צמיחה', startup: 'חברה בשלב מוקדם' };
const TCODE = { value: 'v', growth: 'g', startup: 's' };
function pos(x) { return typeof x === 'number' && isFinite(x) && x > 0; }
const has = x => typeof x === 'number' && isFinite(x);
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = s => B(s);
const pct = (x, d = 1) => x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%';
const money = v => v == null || !isFinite(v) ? '—' : (v < 0 ? '-' : '') + CONFIG.meta.currency + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CUR_WORD = () => CONFIG.meta.currency === '$' ? 'דולר' : CONFIG.meta.currency;
const mil = v => v == null || !isFinite(v) ? '—' : Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' טריליון ' + CUR_WORD() : Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' מיליארד ' + CUR_WORD() : v.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' מיליון ' + CUR_WORD();
const r1 = v => Math.round(v * 10) / 10;
function num(s) {
  if (s == null) return null;
  if (typeof s === 'number') return isFinite(s) ? s : null;
  let t = String(s).trim();
  if (!t || /^(none|null|n\/a|-|—)$/i.test(t)) return null;
  const neg = /^\(.*\)$/.test(t);
  t = t.replace(/[()\s,$₪€%]/g, '').replace(/[−–]/g, '-');
  const v = parseFloat(t);
  return isFinite(v) ? (neg ? -Math.abs(v) : v) : null;
}
function yn(v) { const s = String(v ?? '').trim(); return /^(yes|כן|true|1|y)$/i.test(s) ? 'yes' : /^(no|לא|false|0|n)$/i.test(s) ? 'no' : ''; }
const AUTO = { on: false };
// CFOLD: שנת התזרים האחרונה אצל הספק, כשהיא ישנה משנת הרווח ואין תזרים חדש יותר
let CFWARN = [];
let HIST = null, ANALYST = null, REVF = null, NIF = null, TTMY = null, DEEP = null, SANITY = [], CFOLD = null, DIL1 = null, QTR = null, REP = null;
// מכפיל הסקטור לפני ההחלפה במכפיל הענף, ויחס ההתאמה בין התחזית לרווח בדוחות ('off' כשהפער גדול מדי)
let SECM = null, BASISK = null, FCFNI = null;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };

/* ---------- הסברים לשדות ---------- */
const HELP = {
  name: 'לתצוגה בלבד.',
  country: 'לחברה משוק מתפתח המכפיל יורד בגלל סיכון מדינה ומטבע. חברה ממדינה מפותחת נמדדת כמו חברה אמריקאית.',
  productRevenue: 'אם אין עדיין הכנסות ממוצר משלה, החברה נבחנת כחברה בשלב מוקדם.',
  biotech: 'בביוטק בודקים כמה מהמחיר מגובה במזומן שבקופה, כי זה מה שנשאר אם הניסוי נכשל.',
  price: 'מחיר המניה היום, בדולרים.',
  shares: 'מספר המניות של החברה, במיליונים. מופיע בכל אתר נתונים.',
  marketCap: 'מחיר כפול מספר מניות. אפשר להשאיר ריק.',
  insiderPct: 'איזה אחוז מהמניות מוחזק בידי מנהלים ובעלי עניין.',
  revGrowth: 'בכמה אחוז גדלו ההכנסות בשנה האחרונה.',
  revGrowth3y: 'תחזית הצמיחה הממוצעת לשלוש השנים הבאות. אם מולאה, היא קובעת את סוג החברה.',
  profitYears: 'כמה שנים ברציפות החברה מרוויחה.',
  revTTM: 'הכנסות בארבעת הרבעונים האחרונים.',
  revPeak: 'ההכנסות השנתיות הגבוהות ביותר שהיו לחברה.',
  niTTM: 'רווח נקי בארבעת הרבעונים האחרונים. הפסד כותבים במינוס.',
  niPeak: 'הרווח הנקי השנתי הגבוה ביותר שהיה לחברה.',
  niRest: 'רק לחברה מפסידה: ההפסד הצפוי עד סוף השנה הנוכחית.',
  ni: 'תחזית האנליסטים לרווח הנקי בשנה הזו. הפסד כותבים במינוס.',
  rev2: 'משמש רק לבדיקת שולי הרווח.',
  dilution: 'בכמה אחוז מספר המניות צפוי לגדול כל שנה בגלל הנפקות ואופציות לעובדים. משפיע על הרווח למניה.',
  eps: 'תחזית לרווח למניה, אם יש. אם ריק, מחושבת מהרווח הנקי ומספר המניות.',
  cash: 'מזומן ושווי מזומן, מהדוח האחרון.',
  debt: 'סך החוב, מהדוח האחרון.',
  debtDue: 'חוב שנפרע בשנה הקרובה: החלק השוטף של החוב הארוך והלוואות קצרות. נספר בבדיקת המזומן עד הרווח.',
  sectorMult: 'בחרו סקטור מהרשימה למעלה, או כתבו מכפיל רווח צפוי של הסקטור בעצמכם.'
};
const helpFor = k => HELP[k] || (/^ni\d$/.test(k) ? HELP.ni : /^eps\d$/.test(k) ? HELP.eps : '');
const LAYOUT = [
  { t: 'הנתונים העיקריים', open: true, sector: true, keys: ['name', 'price', 'shares', 'sectorMult', 'revGrowth', 'niTTM', 'ni1', 'ni2', 'ni3', 'cash', 'debt', 'debtDue'] },
  { t: 'פרטי החברה', keys: ['country', 'productRevenue', 'biotech', 'insiderPct', 'marketCap'] },
  { t: 'הכנסות ורווח בעבר', keys: ['revGrowth3y', 'profitYears', 'revTTM', 'revPeak', 'niPeak'] },
  { t: 'תחזית לשנים רחוקות', keys: ['niRest', 'ni4', 'ni5', 'rev2', 'dilution', 'eps1', 'eps2', 'eps3', 'eps4', 'eps5'] },
  { t: 'ענף, מכפיל וריבית', keys: ['industry', 'method', 'cyc', 'indGrowth', 'histRel', 'rf'] },
  { t: 'תזרים, תשואה על ההון ומאזן', keys: ['fcfTTM', 'ocfTTM', 'dnaTTM', 'sbcTTM', 'fcfConv', 'ocfConv', 'riskChg', 'marginAvg', 'histG', 'roic', 'roe', 'bvps', 'ffoPS', 'intCov', 'curRatio'] }
];

/* ---------- בניית הטופס ---------- */
$('ver').textContent = 'גרסה ' + CONFIG.meta.version;
// חלון שנפתח מעל הדף: הקשה מחוץ לו, Esc וכפתור החזור של הטלפון (באפליקציה המותקנת) סוגרים אותו, בלי לצאת מהאפליקציה
function overlay(dlg, key, onClosed) {
  const useHist = !window.claude && typeof history !== 'undefined' && history.pushState;
  let pushed = false;
  const closed = () => { onClosed(); if (pushed) { pushed = false; try { if (history.state && history.state[key]) history.back(); } catch (e) {} } };
  const close = () => { if (dlg.close) { if (dlg.open) dlg.close(); } else { dlg.removeAttribute('open'); closed(); } };
  dlg.addEventListener('close', closed);
  if (useHist) window.addEventListener('popstate', () => { if (pushed) { pushed = false; if (dlg.open) close(); } });
  dlg.addEventListener('click', e => { if (e.target !== dlg) return; const r = dlg.getBoundingClientRect(); if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); });
  return { close, open() {
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    if (useHist && !pushed) { try { history.pushState({ [key]: 1 }, ''); pushed = true; } catch (e) {} }
  } };
}
// תפריט צד: כל ההגדרות והמידע מאחורי כפתור אחד, כדי שהמסך הראשי יישאר נקי
{
  const btn = $('infoBtn'), { open, close } = overlay($('infoDlg'), 'saMenu', () => btn.setAttribute('aria-expanded', 'false'));
  btn.addEventListener('click', () => { open(); btn.setAttribute('aria-expanded', 'true'); });
  $('infoClose').addEventListener('click', close);
  // החלפה או מחיקה של מפתח פותחות את תיבת המפתח במסך הראשי
  for (const id of ['keyEdit', 'keyDel']) $(id).addEventListener('click', close);
}
// מצב תצוגה: לפי המכשיר, בהיר או כהה. נשמר בדפדפן הזה, ושורת המצב באפליקציה המותקנת בצבע הרקע
const THEME_BG = { light: '#f5f5f7', dark: '#000000' };
function applyTheme(t) {
  t = t === 'light' || t === 'dark' ? t : '';
  document.documentElement.style.colorScheme = t;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    const md = m.dataset.media ?? m.getAttribute('media') ?? '';
    if (!m.dataset.media) m.dataset.media = md;
    if (t) { m.setAttribute('content', THEME_BG[t]); m.removeAttribute('media'); }
    else { m.setAttribute('content', /dark/.test(md) ? THEME_BG.dark : THEME_BG.light); if (md) m.setAttribute('media', md); }
  }
  for (const r of document.querySelectorAll('input[name="theme"]')) r.checked = r.value === t;
}
applyTheme(store.get('sa.theme'));
for (const r of document.querySelectorAll('input[name="theme"]')) r.addEventListener('change', () => { if (!r.checked) return; store.set('sa.theme', r.value || null); applyTheme(r.value); });
const FMAP = Object.fromEntries(CONFIG.fields.map(f => [f.k, f]));
const NEG = /^(revGrowth|revGrowth3y|niTTM|niRest|ni\d|eps\d|dilution|fcfTTM|histG|roic|roe|marginAvg|fcfConv|ocfConv|bvps|ffoPS)$/;
function fieldHTML(f) {
  const h = helpFor(f.k), unit = f.u ? ` <span class="small">(${esc(f.u.split('.')[0])})</span>` : '';
  const lab = `<div class="lab"><label for="f-${f.k}">${esc(f.l)}${unit}</label>${h ? `<button type="button" class="link" data-help="${f.k}" aria-expanded="false" aria-controls="h-${f.k}" aria-label="הסבר על ${esc(f.l)}">ⓘ</button>` : ''}</div>`;
  const hp = h ? `<p class="help" id="h-${f.k}" hidden>${esc(h)}</p>` : '';
  let ctl;
  if (f.t === 'yn') ctl = `<select id="f-${f.k}"><option value="">לא ידוע</option><option value="yes">כן</option><option value="no">לא</option></select>`;
  else if (f.t === 'sel') ctl = `<select id="f-${f.k}">${f.opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>`;
  else if (NEG.test(f.k)) ctl = `<div class="inp-sign"><input id="f-${f.k}" inputmode="decimal" class="n" autocomplete="off" enterkeyhint="next"><button type="button" class="sign" data-sign="${f.k}" aria-label="הפוך סימן: חיובי או שלילי">±</button></div>`;
  else ctl = `<input id="f-${f.k}" ${f.t === 'text' ? 'enterkeyhint="next"' : 'inputmode="decimal" class="n" enterkeyhint="next"'} autocomplete="off">`;
  return `<div class="f">${lab}${ctl}${hp}</div>`;
}
$('fields').innerHTML = LAYOUT.map((g, gi) => `<details class="grp" ${g.open ? 'open' : ''} data-g="${gi}"><summary>${esc(g.t)} <span class="small" data-cnt="${gi}"></span></summary><div class="in">${g.sector ? `<div class="f" style="margin-bottom:12px"><div class="lab"><label for="sectSel">סקטור</label></div><select id="sectSel"></select></div>` : ''}<div class="grid">${g.keys.map(k => fieldHTML(FMAP[k])).join('')}</div></div></details>`).join('');
$('fields').addEventListener('click', e => { const sg = e.target.closest('[data-sign]'); if (sg) { const el = $('f-' + sg.dataset.sign), v = num(el.value); el.value = v == null ? '-' : String(-v); el.dispatchEvent(new Event('input', { bubbles: true })); if (v == null) el.focus(); return; } const b = e.target.closest('[data-help]'); if (!b) return; const p = $('h-' + b.dataset.help); p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); });
function countFilled() {
  LAYOUT.forEach((g, gi) => { const n = g.keys.filter(k => { const el = $('f-' + k); return el.value !== '' && !(FMAP[k].t === 'sel'); }).length; const tot = g.keys.filter(k => FMAP[k].t !== 'sel').length; document.querySelector(`[data-cnt="${gi}"]`).textContent = `${n} מתוך ${tot}`; });
}

const qHTML = q => `<div class="q" data-q="${q.id}" data-types="${q.types}"><span>${esc(q.text)}<small>${esc(q.why)}${q.must ? ' · חובה' : q.red ? ' · "לא" הוא סימן אזהרה' : q.bonus ? ' · נקודת זכות' : q.prem ? ' · מעלה את המכפיל' : ''}</small></span><div class="seg" role="radiogroup" aria-label="${esc(q.text)}">${[['yes', 'כן'], ['no', 'לא'], ['unk', 'לא ידוע']].map(([v, t]) => `<label><input type="radio" name="q-${q.id}" value="${v}" ${v === 'unk' ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
$('quals').innerHTML = CONFIG.questions.filter(q => !q.prem).map(qHTML).join('');
$('settings').innerHTML = SETS.map(g => `<h3 class="setg">${esc(g.g)}</h3><div class="grid">${g.items.map(([k, l, w]) => `<div class="f"><label for="t-${k}">${esc(l)}</label><input id="t-${k}" class="n" inputmode="decimal" value="${DEF[k]}"><p class="small" style="margin:4px 0 0">${esc(w)}</p></div>`).join('')}</div>`).join('');
$('demos').innerHTML = Object.keys(DEMOS).map(k => `<button type="button" data-demo="${k}">${esc(DEMOS[k].d.name.replace('הדגמה: ', ''))}</button>`).join('');

// טבלת סקטורים
let SECT = CONFIG.sectors.map(s => ({ ...s }));
// שורה שמורה מחליפה את ברירת המחדל באותו שם. שורה שמקורה בגרסה ישנה (פקטסט, סיבליס) ושונה מהמקור היום נשארת עם ברירת המחדל
try { const s = JSON.parse(store.get('sa4.sectors') || 'null'); if (Array.isArray(s) && s.length) { for (const r of s) { const x = { n: String(r.n || ''), m: num(r.m), src: String(r.src || '') }; if (!x.n) continue; const o = SECT.find(y => y.n === x.n); if (!o) SECT.push(x); else if (!(/^(פקטסט|סיבליס)/.test(x.src) && x.src !== o.src)) { o.m = x.m; o.src = x.src; } } } } catch (e) {}
// טבלת המכפילים נשמרת רק עם השורות ששיניתם, כדי שעדכון של מכפיל בגרסה חדשה יגיע לשאר השורות
function saveSect() { const ch = SECT.filter(x => { const c = CONFIG.sectors.find(y => y.n === x.n); return !c || c.m !== x.m || c.src !== x.src; }); store.set('sa4.sectors', ch.length ? JSON.stringify(ch) : null); }
function drawSect() {
  $('sectBody').innerHTML = SECT.map((s, i) => `<tr><td>${esc(s.n)}</td><td><input data-si="${i}" data-sf="m" class="n" inputmode="decimal" value="${s.m ?? ''}" style="width:5.5em" aria-label="מכפיל ${esc(s.n)}"></td><td><input data-si="${i}" data-sf="src" value="${esc(s.src)}" aria-label="מקור ${esc(s.n)}"></td></tr>`).join('');
  const cur = $('sectSel').value;
  $('sectSel').innerHTML = `<option value="">בחרו סקטור…</option>` + SECT.map((s, i) => `<option value="${i}">${esc(s.n)}: ${s.m ?? '—'}</option>`).join('') + `<option value="manual">אחר, אכתוב מכפיל בעצמי</option>`;
  $('sectSel').value = cur;
}
drawSect();
function syncSectSel() { const m = num($('f-sectorMult').value); const i = SECT.findIndex(s => s.m === m); $('sectSel').value = m == null ? '' : i >= 0 ? String(i) : 'manual'; }
$('sectSel').addEventListener('change', e => { const v = e.target.value; if (v === '' || v === 'manual') { if (v === 'manual') $('f-sectorMult').focus(); return; } const s = SECT[+v]; if (s && s.m != null) { $('f-sectorMult').value = s.m; run(); } });
$('sectBody').addEventListener('input', e => { const el = e.target; if (el.dataset.si == null) return; const s = SECT[+el.dataset.si]; s[el.dataset.sf] = el.dataset.sf === 'm' ? num(el.value) : el.value; saveSect(); drawSect(); syncSectSel(); });
$('sectReset').addEventListener('click', () => { SECT = CONFIG.sectors.map(s => ({ ...s })); store.set('sa4.sectors', null); drawSect(); syncSectSel(); });

/* ---------- קריאה וכתיבה ---------- */
function readData() {
  const d = {};
  for (const f of CONFIG.fields) { const v = $('f-' + f.k).value; d[f.k] = f.t === 'text' ? v.trim() : (f.t === 'yn' || f.t === 'sel') ? v : num(v); }
  d.ticker = $('ticker').value.trim().toUpperCase();
  return d;
}
function readQual() { const a = {}; for (const q of CONFIG.questions) a[q.id] = (document.querySelector(`input[name="q-${q.id}"]:checked`) || {}).value || 'unk'; return a; }
function readSet() {
  for (const k of Object.keys(DEF)) { const el = $('t-' + k); const n = el ? num(el.value) : null; T[k] = n == null ? DEF[k] : n; }
  return { typeSel: $('typeSel').value, ignoreUnk: AUTO.on, light: AUTO.on ? (AUTO.light || []) : [], low: AUTO.on ? (AUTO.low || []) : [], qwhy: AUTO.on ? (AUTO.qwhy || {}) : {}, hand: AUTO.on ? (AUTO.hand || {}) : {}, qsrc: AUTO.on ? AUTO.qsrc || '' : '', clq: AUTO.on ? AUTO.clq || null : null };
}
const fieldByKey = {};
for (const f of CONFIG.fields) { fieldByKey[f.k.toLowerCase()] = f; fieldByKey[f.l] = f; }
function setData(obj, clear) {
  if (clear) { for (const f of CONFIG.fields) { const el = $('f-' + f.k); el.value = f.t === 'sel' ? f.opts[0][0] : ''; el.classList.remove('fetched'); } }
  let n = 0;
  for (const [k0, v] of Object.entries(obj || {})) {
    const k = String(k0).trim();
    if (k.toLowerCase() === 'ticker') { $('ticker').value = String(v); continue; }
    const f = fieldByKey[k.toLowerCase()] || fieldByKey[k];
    if (!f || v == null || v === '') continue;
    const el = $('f-' + f.k);
    if (f.t === 'yn') el.value = yn(v);
    else if (f.t === 'sel') { const o = f.opts.find(([a, b]) => a === String(v) || b === String(v)); if (o) el.value = o[0]; }
    else el.value = f.t === 'text' ? String(v) : (num(v) == null ? '' : String(num(v)));
    n++;
  }
  return n;
}
function setQual(q, clear) {
  if (clear) for (const x of CONFIG.questions) document.querySelector(`input[name="q-${x.id}"][value="unk"]`).checked = true;
  for (const [id, v] of Object.entries(q || {})) {
    if (!CONFIG.questions.some(x => x.id === id)) continue;
    const val = yn(v) || 'unk';
    document.querySelector(`input[name="q-${id}"][value="${val}"]`).checked = true;
  }
}

/* ---------- פענוח הדבקה וקבצים ---------- */
function parseText(text) {
  const t = text.trim();
  if (!t) throw new Error('התיבה ריקה');
  if (t[0] === '{') { const o = JSON.parse(t); return { data: o.data || o.fields || o, qual: o.qualitative || o.qual || null }; }
  const lines = t.split(/\r?\n/).filter(x => x.trim());
  const split = l => l.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(c => c.trim().replace(/^"|"$/g, ''));
  const head = split(lines[0]);
  const known = head.filter(h => fieldByKey[h.toLowerCase()] || fieldByKey[h] || h.toLowerCase() === 'ticker').length;
  if (head.length > 2 && known >= 2 && lines.length >= 2) { const vals = split(lines[1]), o = {}; head.forEach((h, i) => { o[h] = vals[i]; }); return { data: o, qual: null }; }
  const o = {}, q = {};
  for (const l of lines) {
    const m = l.match(/^\s*([^=:\t,]+?)\s*[=:\t,]\s*(.+)$/);
    if (!m) continue;
    if (CONFIG.questions.some(x => x.id === m[1])) q[m[1]] = m[2].trim(); else o[m[1]] = m[2].trim();
  }
  return { data: o, qual: q };
}
const template = () => ['ticker=', ...CONFIG.fields.map(f => `${f.k}=`), ...CONFIG.questions.map(q => `${q.id}=`)].join('\n');

/* ---------- ספקי נתונים ---------- */
const M = v => { const x = num(v); return x == null ? null : x / 1e6; };
// מסתיר מפתחות גישה בכל טקסט שמגיע מהספק, כדי שלא יוצגו בדף
const redactKeys = t => String(t || '').replace(/(api ?key( as| is|:|=)?\s*)[A-Za-z0-9_-]{8,}/gi, '$1***').replace(/\b[A-Za-z0-9]{16,40}\b/g, '***');
// שמירה בדפדפן של תשובות הספקים ל־24 שעות, כדי שחיפוש חוזר לא יגזול בקשות מהמכסה היומית
const CACHE_P = 'sa.c.', CACHE_TTL = 24 * 3600e3, CACHE_MAX = 60;
// מחיר עדכני נשמר רק לרבע שעה, ודוחות ותחזיות ליום
const cacheTtl = url => /GLOBAL_QUOTE|CURRENCY_EXCHANGE|\/quote|\/profile|search/i.test(url) ? 15 * 60e3 : CACHE_TTL;
const cacheKey = url => CACHE_P + String(url).replace(/([?&](apikey|key|token)=)[^&]*/gi, '$1');
function cacheGet(url) {
  try { const raw = localStorage.getItem(cacheKey(url)); if (!raw) return null; const o = JSON.parse(raw); if (!o || Date.now() - o.at > cacheTtl(url)) { localStorage.removeItem(cacheKey(url)); return null; } return o.j; } catch (e) { return null; }
}
function cachePut(url, j) {
  try {
    const k = cacheKey(url), all = [];
    for (let i = 0; i < localStorage.length; i++) { const kk = localStorage.key(i); if (kk && kk.startsWith(CACHE_P)) all.push(kk); }
    if (all.length >= CACHE_MAX) all.map(kk => { let at = 0; try { at = JSON.parse(localStorage.getItem(kk)).at || 0; } catch (e) {} return [kk, at]; }).sort((a, b) => a[1] - b[1]).slice(0, all.length - CACHE_MAX + 1).forEach(([kk]) => localStorage.removeItem(kk));
    localStorage.setItem(k, JSON.stringify({ at: Date.now(), j }));
  } catch (e) { /* הדפדפן מלא או חוסם שמירה: ממשיכים בלי */ }
}
async function getJSON(url) {
  const hit = cacheGet(url); if (hit != null) return hit;
  const r = await fetch(url, CTRL ? { signal: CTRL.signal } : undefined);
  if (!r.ok) { const e = new Error('הספק החזיר שגיאה ' + r.status); e.status = r.status; throw e; }
  const j = await r.json();
  if (j && !Array.isArray(j) && (j['Error Message'] || j.Note || j.Information)) {
    const t = redactKeys(j['Error Message'] || j.Note || j.Information), e = new Error(t);
    // מכסה יומית או בקשות מהירות מדי, ואחר כך נתון שזמין רק בתשלום
    if (/rate limit|requests per day|per second|per minute|burst|call frequency|limit reach|daily limit|sparingly|spreading out|quota|too many/i.test(t)) e.status = 429;
    else if (/premium endpoint|this is a premium|premium feature|not available under your current|special endpoint|exclusive endpoint/i.test(t)) e.status = 402;
    else e.status = 400;
    throw e;
  }
  if (j && (Array.isArray(j) ? j.length : Object.keys(j).length)) cachePut(url, j);
  return j;
}
function fromAnnual(rows, revKey, niKey) {
  const o = {};
  if (!rows.length) return o;
  o.revTTM = M(rows[0][revKey]); o.niTTM = M(rows[0][niKey]);
  if (rows[1] && has(num(rows[0][revKey])) && pos(num(rows[1][revKey]))) o.revGrowth = r1((num(rows[0][revKey]) / num(rows[1][revKey]) - 1) * 100);
  o.revPeak = Math.max(...rows.map(r => M(r[revKey]) ?? -Infinity));
  o.niPeak = Math.max(...rows.map(r => M(r[niKey]) ?? -Infinity));
  let n = 0; for (const r of rows) { if (num(r[niKey]) > 0) n++; else break; } o.profitYears = n; o._pyAvail = rows.length;
  return o;
}
// שנה קלנדרית של שנת כספים: שנה שנגמרת בינואר עד מאי שייכת בעיקר לשנה הקודמת (למשל אנבידיה)
function effY(dateStr, fallback) {
  const f = fyDate(dateStr);
  return f ? f.L : fallback;
}
const fy = r => effY(r.date || r.fiscalDateEnding, parseInt(r.fiscalYear, 10));
// רווח והכנסות של ארבעת הרבעונים האחרונים, ושל ארבעת הקודמים להם
function ttmFrom(q, revKey, niKey, o) {
  if (!Array.isArray(q) || q.length < 4) return;
  const sum = (a, k) => a.reduce((t, r) => t + (num(r[k]) ?? NaN), 0) / 1e6;
  const r4 = sum(q.slice(0, 4), revKey), n4 = sum(q.slice(0, 4), niKey);
  if (isFinite(r4)) o.revTTM = r4;
  if (isFinite(n4)) o.niTTM = n4;
  if (q.length >= 8) { const p4 = sum(q.slice(4, 8), revKey); if (isFinite(r4) && pos(p4)) o.revGrowth = r1((r4 / p4 - 1) * 100); }
  o._ttm = true; o._ttmEnd = String(q[0].date || q[0].fiscalDateEnding || '').slice(0, 10);
  // ארבעת הרבעונים האחרונים, לגרף של השנה הנוכחית (מה שכבר דווח)
  o._qtr = q.slice(0, 4).map(r => ({ end: String(r.date || r.fiscalDateEnding || '').slice(0, 10), rev: num(r[revKey]) == null ? null : num(r[revKey]) / 1e6, ni: num(r[niKey]) == null ? null : num(r[niKey]) / 1e6 }));
}
// המלצות אנליסטים במבנה אחיד
const AN_CODES = ['sbuy', 'buy', 'hold', 'sell', 'ssell'];
function normAnalyst(a) {
  if (!a) return null;
  const c = [a.sb, a.b, a.h, a.s, a.ss].map(v => { const n = num(v); return n != null && n >= 0 ? Math.round(n) : 0; });
  const n = c.reduce((t, v) => t + v, 0);
  let cons = null;
  const k = String(a.cons || '').toLowerCase().replace(/[^a-z]/g, '');
  if (k) cons = { strongbuy: 'sbuy', buy: 'buy', outperform: 'buy', overweight: 'buy', hold: 'hold', neutral: 'hold', sell: 'sell', underperform: 'sell', underweight: 'sell', strongsell: 'ssell' }[k] || null;
  if (!cons && n) { const sc = (5 * c[0] + 4 * c[1] + 3 * c[2] + 2 * c[3] + c[4]) / n; cons = sc >= 4.5 ? 'sbuy' : sc >= 3.5 ? 'buy' : sc >= 2.5 ? 'hold' : sc >= 1.5 ? 'sell' : 'ssell'; }
  const t = num(a.target), lo = num(a.low), hi = num(a.high);
  const out = { counts: c, n: n || (num(a.n) > 0 ? Math.round(num(a.n)) : null), cons, target: pos(t) ? t : null, low: pos(lo) ? lo : null, high: pos(hi) ? hi : null,
    src: typeof a.src === 'string' ? a.src : '', srcName: typeof a.srcName === 'string' ? a.srcName : '', date: typeof a.date === 'string' ? a.date.slice(0, 40) : '' };
  return out.cons || out.target ? out : null;
}
// צמיחה שנתית ממוצעת בין שני ערכים
const cagrPct = (a, b, n) => pos(a) && pos(b) && n > 0 ? r1((Math.pow(b / a, 1 / n) - 1) * 100) : null;
// הערכות: שדה שחושב ולא נמסר ישירות, עם הבסיס שלו
function noteEst(o, k, basis) { (o._est = o._est || []).push([k, basis]); }
// תחזיות שנתיות לפי שנה: {year, rev, ni, eps}
// תחזיות רווח של אנליסטים הן לרוב רווח מתואם (בלי הוצאות כמו הפחתות ותגמול במניות), גבוה מהרווח בדוחות.
// משווים את התחזית לשנה שכבר דווחה מול הרווח בפועל, ומתאימים את התחזיות קדימה לאותו בסיס.
// החוב של הספק כולל חכירות. החוב באפליקציה הוא בלי חכירות, ולכן מורידים אותן כשהספק מפרט אותן.
// חריג: חכירות מימוניות שהחברה מדווחת באותה שורה עם החוב (טארגט, UPS, לאם ריסרץ׳, סמפרה) נשארות בחוב, כי אי אפשר להפריד אותן
const provDebt = b => { const t = num(b && b.totalDebt), l = num(b && b.capitalLeaseObligations); return has(t) && pos(l) && l <= t ? t - l : t; };
const dayDiff = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) ? Math.abs(x - y) / 864e5 : Infinity; };
function basisAdjust(o, ests, actuals, fromAdj) {
  // מהשנה האחרונה שדווחה: הספקים לא תמיד מחזירים את התחזיות מהחדשה לישנה
  for (const e of [...ests].sort((p, q) => String(q.date || '').localeCompare(String(p.date || '')))) {
    if (!pos(e.ni) || !e.date) continue;
    const a = actuals.find(r => pos(r.ni) && r.date && dayDiff(r.date, e.date) <= 20);
    if (!a) continue;
    const k = a.ni / e.ni;
    if (k < 0.4 || k > 1.6) return 'off';
    // התחזית כבר לפי הרווח שבדוחות (למשל כשהאנליסטים לא מנכים תגמול במניות): לא משנים אותה, ולא מנכים תגמול במניות שוב
    if (Math.abs(1 - k) < 0.03) return 'same';
    let n = 0;
    for (let i = 1; i <= 5; i++) if (pos(o['ni' + i])) { o['ni' + i] = o['ni' + i] * k; n++; }
    // גם תחזית השנה הנוכחית, שמשמשת בשווי לפי תזרים. הרווח למניה נשאר מתואם, כמו מכפילי הענף, ובמקום זה מנוכה תגמול במניות
    if (o._niF) for (const y of Object.keys(o._niF)) if (pos(o._niF[y])) o._niF[y] *= k;
    if (pos(o.rev2) && has(o.ni2)) { /* השוליים חושבו על הבסיס המותאם */ }
    if (n) noteEst(o, 'ni1', fromAdj
      ? `תחזית הרווח הותאמה לרווח שבדוחות: ב־${String(a.date).slice(0, 4)} הרווח המתואם, כפי שהאנליסטים מודדים אותו, היה ${mil(e.ni)} והרווח בדוחות ${mil(a.ni)}, ולכן התחזיות קדימה הוכפלו ב־${k.toFixed(2)}`
      : `תחזית הרווח הותאמה לרווח שבדוחות: ב־${String(a.date).slice(0, 4)} התחזית הייתה ${mil(e.ni)} והרווח בפועל ${mil(a.ni)}, ולכן התחזיות קדימה הוכפלו ב־${k.toFixed(2)}`);
    return k;
  }
  return null;
}
function applyEstimates(o, ests, lastRev, lastY, actuals, annRev) {
  let best = null;
  const fm = ests.map(e => fyDate(e.date)).find(Boolean) || fyDate(o._fyEndDate);
  if (fm) { setFiscal(fm.m); o._fyM = fm.m; }
  for (const e of ests) {
    const i = e.year - FISC.base;
    if (i >= 1 && i <= 5) {
      if (has(e.ni) && !has(o['ni' + i])) o['ni' + i] = e.ni;
      if (has(e.eps) && !has(o['eps' + i])) o['eps' + i] = e.eps;
      if (i === 2 && has(e.rev) && !has(o.rev2)) o.rev2 = e.rev;
    }
    // תחזיות לגרף, כולל השנה הנוכחית שעוד לא דווחה
    if (i >= 0 && i <= 5) {
      if (pos(e.rev)) { o._revF = o._revF || {}; if (!has(o._revF[e.year])) o._revF[e.year] = e.rev; }
      if (has(e.ni)) { o._niF = o._niF || {}; if (!has(o._niF[e.year])) o._niF[e.year] = e.ni; }
    }
    // כשההכנסות הן של ארבעת הרבעונים האחרונים, מספר השנים נמדד מסוף הרבעון האחרון עד סוף שנת התחזית
    const n = o._ttm && o._ttmEnd && e.date && pos(lastRev) && lastRev === o.revTTM ? Math.round((Date.parse(e.date) - Date.parse(o._ttmEnd)) / 864e5 / 365.25 * 4) / 4 : e.year - lastY;
    if (pos(e.rev) && n >= 0.75 && n <= 3.25 && (!best || n > best.n)) best = { n, rev: e.rev, y: e.year };
  }
  // תחזית ההכנסות לשנה שכבר דווחה רחוקה מאוד מההכנסות שדווחו (למשל בבנק: הכנסות ברוטו בדוח, ונטו בתחזית). אז לא משווים ביניהן
  // משווים להכנסות השנתיות של אותה שנת כספים (לא לארבעת הרבעונים האחרונים). בדוחות במטבע אחר התחזית יכולה להיות בדולר או במטבע הדוחות, ולכן ההשוואה נעשית בהמרה לדולר (toUsd)
  const pastE = ests.find(e => e.year === lastY && pos(e.rev)), usd = !o._cur || o._cur === 'USD';
  if (pastE && usd && pos(annRev) && (annRev > 1.25 * pastE.rev || annRev < 0.8 * pastE.rev)) {
    best = null; delete o._revF; o._revBasis = true;
    noteEst(o, 'revTTM', `תחזיות ההכנסות של האנליסטים לא מושוות להכנסות שדווחו, כי הן נמדדות אחרת (לשנת ${lastY}: ${Math.round(pastE.rev).toLocaleString('en-US')} מיליון בתחזית מול ${Math.round(annRev).toLocaleString('en-US')} בדוח)`);
  }
  if (best && pos(lastRev)) { o.revGrowth3y = cagrPct(lastRev, best.rev, best.n); noteEst(o, 'revGrowth3y', `לפי תחזית ההכנסות של האנליסטים ל־${best.y} מול ${o._ttm && lastRev === o.revTTM ? 'ארבעת הרבעונים האחרונים' : lastY}`); }
  // חברה שמדווחת במטבע אחר: ההתאמה רצה רק אחרי ההמרה לדולר, אחרת היא משווה רווח במטבע מקומי לתחזית בדולר
  if (o._cur && o._cur !== 'USD') { o._past = ests.filter(e => e.year <= FISC.base).map(e => ({ year: e.year, rev: e.rev })); if (actuals) o._basisArgs = { ests, actuals }; }
  else if (actuals) o._basisK = basisAdjust(o, ests, actuals);
}
const actualsOf = (o, rows, niKey) => [{ date: o._ttmEnd, ni: o.niTTM }].concat((rows || []).map(r => ({ date: String(r.date || r.fiscalDateEnding || '').slice(0, 10), ni: M(r[niKey]) })));
function dilutionFrom(rows) {
  // rows: מהחדש לישן, עם מספר מניות
  const s = rows.filter(r => pos(r.sh));
  if (s.length < 2) return null;
  const a = s[Math.min(3, s.length - 1)], b = s[0], n = fy(b.r) - fy(a.r);
  return n > 0 ? r1((Math.pow(b.sh / a.sh, 1 / n) - 1) * 100) : null;
}
// השינוי במספר המניות בשנה האחרונה בלבד, להצגה ליד הממוצע (הבדיקה עצמה נשארת לפי הממוצע)
function dilution1(rows) {
  const s = rows.filter(r => pos(r.sh));
  return s.length >= 2 && fy(s[0].r) - fy(s[1].r) === 1 ? r1((s[0].sh / s[1].sh - 1) * 100) : null;
}
/* ---------- חברות שמדווחות במטבע אחר ---------- */
// כמה מניות רגילות שווה כל יחידה שנסחרת בארה״ב (לפי תשקיפי היחידות). חברה שלא ברשימה נבדקת לפי שווי השוק
const ADR_RATIO = { TSM: 5, ASML: 1, NVO: 1, SAP: 1, SONY: 1, TM: 10, BABA: 8, BIDU: 8, JD: 2, PDD: 4, NTES: 5, INFY: 1, HDB: 3, IBN: 2, UL: 1, SNY: 0.5, AZN: 0.5, GSK: 2, NVS: 1, BTI: 1, SHEL: 2, BP: 6, HSBC: 5, TTE: 1, RIO: 1, BHP: 2, MUFG: 1, SPOT: 1, DEO: 4 };
const NICE_RATIOS = [0.5, 1, 2, 3, 4, 5, 6, 8, 10, 20];
// שער משוער בדולרים ליחידת מטבע, רק כדי לזהות שער שגוי לגמרי (סטייה של יותר מפי 1.6 נפסלת)
const FX_REF = { TWD: 0.031, EUR: 1.15, DKK: 0.155, JPY: 0.0066, CNY: 0.14, GBP: 1.33, INR: 0.0113, CHF: 1.25, KRW: 0.00068, HKD: 0.128, SEK: 0.105, NOK: 0.098, CAD: 0.72, AUD: 0.66, BRL: 0.18, MXN: 0.055, ILS: 0.30, SGD: 0.77, ZAR: 0.056 };
const fxOk = (cur, r) => pos(r) && (!FX_REF[cur] || (r / FX_REF[cur] < 1.6 && FX_REF[cur] / r < 1.6));
// שער שהגיע הפוך (יחידות מטבע לדולר במקום דולרים ליחידה): הופכים רק כשההיפוך סביר והמקור לא, ורק במטבע רחוק מספיק מ־1 כדי שאי אפשר לטעות
function fxInvertible(cur, r) { return pos(r) && !!FX_REF[cur] && Math.abs(Math.log(FX_REF[cur])) > Math.log(2.5) && !fxOk(cur, r) && fxOk(cur, 1 / r); }
// מדינות מפותחות (לפי MSCI, ועוד ברמודה ואיי התעלה, שבהן רשומות חברות מערביות רבות). בהן אין הנחה על סיכון מדינה
const DM_CODES = new Set(['GB', 'IE', 'DE', 'FR', 'NL', 'CH', 'SE', 'DK', 'NO', 'FI', 'BE', 'AT', 'LU', 'ES', 'PT', 'IT', 'AU', 'NZ', 'JP', 'SG', 'HK', 'IL', 'BM', 'JE', 'GG', 'IM']);
const DM_NAMES = /^(united kingdom|uk|great britain|england|ireland|germany|france|netherlands|switzerland|sweden|denmark|norway|finland|belgium|austria|luxembourg|spain|portugal|italy|australia|new zealand|japan|singapore|hong kong|israel|bermuda|jersey|guernsey|isle of man)$/i;
const ctryOf = (code, name) => { const c = String(code || '').toUpperCase(), n = String(name || '').trim(); if (['US', 'CA'].includes(c) || /^(usa|united states|canada)$/i.test(n)) return 'us'; if (DM_CODES.has(c) || DM_NAMES.test(n)) return 'dev'; return c || n ? 'em' : 'us'; };
// שוק מתפתח: גם הערך הישן ״אחרת״
const emerging = d => d.country === 'em' || d.country === 'other';
const fxFmt = r => r >= 0.1 ? r.toFixed(4) : r.toPrecision(3);
async function getFx(cur, keys) {
  if (!/^[A-Z]{3}$/.test(cur)) return null;
  const tries = [];
  if (keys.fmp) {
    const one = async (sym, inv) => {
      const j = await getJSON(`https://financialmodelingprep.com/stable/quote?symbol=${sym}&apikey=${encodeURIComponent(keys.fmp)}`).catch(() => null);
      const x = Array.isArray(j) ? j[0] : j, p = x && num(x.price);
      if (!pos(p)) return null;
      return { rate: inv ? 1 / p : p, date: num(x.timestamp) ? new Date(num(x.timestamp) * 1000).toISOString().slice(0, 10) : today(), src: 'Financial Modeling Prep' };
    };
    tries.push(async () => (await one(cur + 'USD', false)) || (await one('USD' + cur, true)));
  }
  if (keys.av) tries.push(async () => {
    const j = await avGet(`https://www.alphavantage.co/query?function=CURRENCY_EXCHANGE_RATE&from_currency=${cur}&to_currency=USD&apikey=${encodeURIComponent(keys.av)}`).catch(() => null);
    const x = j && j['Realtime Currency Exchange Rate'];
    return x && pos(num(x['5. Exchange Rate'])) ? { rate: num(x['5. Exchange Rate']), date: String(x['6. Last Refreshed'] || '').slice(0, 10) || today(), src: 'Alpha Vantage' } : null;
  });
  // מקור ציבורי בלי מפתח, כשהספקים לא נתנו שער
  tries.push(async () => {
    const j = await getJSON('https://open.er-api.com/v6/latest/USD').catch(() => null);
    const per = j && j.rates && num(j.rates[cur]);
    const t = j && Date.parse(j.time_last_update_utc);
    return pos(per) ? { rate: 1 / per, date: isFinite(t) ? new Date(t).toISOString().slice(0, 10) : today(), src: 'ExchangeRate-API' } : null;
  });
  for (const t of tries) {
    let r = null; try { r = await t(); } catch (e) { if (e && e.name === 'AbortError') throw e; }
    if (r && fxOk(cur, r.rate)) return r;
  }
  return null;
}
// באיזה מטבע התחזית: כמו הדוחות, בדולר, או לא ברור (ואז היא לא נכנסת לחישוב)
// exp: מה היה צפוי במטבע הדוחות (בפועל לשנה שכבר דווחה, או ההכנסות האחרונות כפול הצמיחה בעבר). בוחרים את ההסבר הקרוב יותר,
// כי בשער קרוב ל־1 (אירו, פאונד, פרנק, דולר קנדי) גם תחזית בדולר נראית סבירה במטבע הדוחות
function estCur(est, exp, rate) {
  if (!has(est) || est === 0 || !pos(exp) || !pos(rate)) return null;
  const a = Math.abs(Math.log(Math.abs(est) / exp)), b = Math.abs(Math.log(Math.abs(est) / (exp * rate)));
  if (Math.min(a, b) > Math.log(3)) return 'bad';
  return b < a ? 'usd' : 'rep';
}
const curStop = (name, cur, why) => `${name} מדווחת על הרווחים שלה במטבע אחר (${cur}). ${why} לכן עצרתי, כדי לא לתת שווי שגוי.`;
// ממיר את כל הסכומים לדולר ומתאים את מספר המניות ליחידה שנסחרת בארה״ב. o משתנה במקום
function toUsd(o, fx, ticker, hint) {
  const cur = o._cur, name = o.name || ticker, T0 = String(ticker || '').toUpperCase().split('.')[0];
  if (!fx || !fxOk(cur, fx.rate)) return { ok: false, msg: curStop(name, cur, 'לא מצאתי עכשיו שער המרה אמין לדולר. אפשר לנסות שוב מאוחר יותר.') };
  const r = fx.rate, x = v => has(v) ? v * r : v;
  // מספר המניות: שווי שוק בדולר חלקי מחיר בדולר, ובדיקה מול מספר המניות הרגילות בדוחות
  let ratio = ADR_RATIO[T0] ?? (pos(num(hint)) ? num(hint) : null), shares = null, mcapFix = false, how;
  const mc = o.marketCap, pr = o.price, ord = o._ordSh;
  if (pos(mc) && pos(pr) && pos(ord)) {
    const k = ord * pr / mc;
    // היחס בטבלה מתאים: מספר המניות הרגילות חלקי היחס הוא המדויק (שווי שוק של הבורסה המקומית יכול לסטות בכמה אחוזים)
    if (ratio != null && Math.abs(k / ratio - 1) < 0.15) { shares = ord / ratio; mcapFix = true; how = 'checked'; }
    else if (ratio != null && ratio !== 1 && Math.abs(k - 1) < 0.15) {
      // הספק אולי כבר נותן את מספר המניות ביחידות שנסחרות בארה״ב: אז הרווח חלקי מספר המניות שווה לרווח למניה בדוח
      const eh = (o._epsH || []).filter(e => pos(e.eps)).sort((p, q) => q.y - p.y)[0], hn = eh && Array.isArray(o._hist) ? (o._hist.find(h => h.y === eh.y) || {}).ni : null;
      const e0 = eh ? eh.eps : null, n0 = pos(hn) ? hn : o.niTTM;
      if (pos(e0) && pos(n0) && Math.abs(n0 / ord / e0 - 1) < 0.1) { shares = mc / pr; how = 'checked'; }
      else return { ok: false, msg: curStop(name, cur, 'לא הצלחתי לוודא כמה מניות רגילות שווה כל יחידה שנסחרת בארה״ב, ובלי זה הרווח למניה עלול לצאת שגוי פי כמה.') };
    }
    else if (ratio != null) { shares = ord / ratio; mcapFix = true; how = 'table'; }
    else { const n = NICE_RATIOS.find(v => Math.abs(k / v - 1) < 0.08); if (n == null) return { ok: false, msg: curStop(name, cur, 'לא הצלחתי לוודא כמה מניות רגילות שווה כל יחידה שנסחרת בארה״ב, ובלי זה הרווח למניה עלול לצאת שגוי פי כמה.') }; ratio = n; shares = mc / pr; how = 'checked'; }
  } else if (pos(mc) && pos(pr)) { shares = mc / pr; how = 'mcap'; }
  else if (pos(ord) && ratio != null) { shares = ord / ratio; mcapFix = true; how = 'table'; }
  else return { ok: false, msg: curStop(name, cur, 'חסר שווי השוק או מספר המניות, ולכן אי אפשר לחשב רווח ליחידה שנסחרת בארה״ב.') };
  o.shares = shares; if (mcapFix && pos(pr)) o.marketCap = shares * pr;
  // תחזיות: לפעמים בדולר ולפעמים במטבע הדוחות
  const ni0 = [1, 2, 3, 4, 5].map(i => o['ni' + i]).find(v => has(v) && v !== 0);
  // תחזית ההכנסות הקרובה ביותר אחרי השנה האחרונה שדווחה, כי ככל שהשנה רחוקה יותר, הצמיחה מטשטשת את ההבדל בין המטבעות
  const ly0 = Array.isArray(o._hist) && o._hist.length ? o._hist[o._hist.length - 1].y : fyL(0) - 1;
  const ryN = o._revF ? Object.keys(o._revF).map(Number).filter(y => y > ly0 && pos(o._revF[y])).sort((p, q) => p - q)[0] : null;
  const rv0 = ryN != null ? o._revF[ryN] : has(o.rev2) ? o.rev2 : null;
  // ההכנסות קובעות, כי הן חיוביות ויציבות. קודם לפי שנה שכבר דווחה ויש לה תחזית, אחר כך לפי ההכנסות האחרונות כפול הצמיחה בעבר
  const hy = Array.isArray(o._hist) ? o._hist.filter(h => pos(h.rev)) : [];
  const pair = (o._past || []).map(e => ({ e, h: hy.find(h => h.y === e.year) })).find(p => p.h && pos(p.e.rev));
  let rvC = null;
  if (pair) rvC = estCur(pair.e.rev, pair.h.rev, r);
  if (!rvC && pos(rv0) && pos(o.revTTM)) {
    const ry = ryN != null ? ryN : fyL(2);
    const ly = hy.length ? hy[hy.length - 1].y : fyL(0) - 1, n = Math.max(0.5, ry - ly);
    const gh = hy.length >= 3 ? clamp(Math.pow(hy[hy.length - 1].rev / hy[Math.max(0, hy.length - 4)].rev, 1 / (hy[hy.length - 1].y - hy[Math.max(0, hy.length - 4)].y)) - 1, -0.2, 0.4) : 0.05;
    rvC = estCur(rv0, o.revTTM * Math.pow(1 + gh, n), r);
  }
  // הרווח הצפוי באותו מטבע כמו ההכנסות, חוץ מרווח שחושב מתחזית רווח למניה (Alpha Vantage), שנבדק לבד
  const kPS = o._niPerSh && pos(o._niPerSh) && pos(shares) ? shares / o._niPerSh : 1;
  // בשער רחוק מ־1 (למשל דולר טייוואני) הרווח מכריע לבד, כי ההבדל בין המטבעות גדול בהרבה מהצמיחה
  const niOwn = pos(o.niTTM) && Math.abs(Math.log(r)) > Math.log(3) ? estCur(ni0, o.niTTM, r) : null;
  let niC = o._niPerSh ? null : niOwn && niOwn !== 'bad' ? niOwn : rvC && rvC !== 'bad' ? rvC : null;
  // רווח למניה בדולר ליחידה בארה״ב, או במטבע הדוחות למניה רגילה: בוחרים לפי הקרוב לרווח בפועל
  if (!niC && o._niPerSh && has(ni0) && pos(o.niTTM)) { const a = Math.abs(Math.log(Math.abs(ni0) / o.niTTM)), b = Math.abs(Math.log(Math.abs(ni0) * kPS / (o.niTTM * r))); niC = Math.min(a, b) > Math.log(3) ? 'bad' : b < a - 0.03 ? 'usd' : 'rep'; }
  if (!niC) niC = (pos(o.niTTM) ? estCur(ni0, o.niTTM, r) : null) || (rvC && rvC !== 'bad' ? rvC : 'rep');
  const dropped = [];
  if (!rvC) rvC = 'rep';
  // תחזית ההכנסות לשנה שכבר דווחה מול ההכנסות השנתיות של אותה שנה, באותו מטבע (למשל בנק: נטו בתחזית, ברוטו בדוח).
  // תחזית בדולר מול דוח שהומר בשער של היום: הטווח רחב יותר, כי השער זז במשך השנה
  let revBasis = null;
  if (rvC !== 'bad') {
    const pp = (o._past || []).map(e => ({ e, h: hy.find(h => h.y === e.year) })).filter(p => p.h && pos(p.e.rev)).sort((a, b) => b.e.year - a.e.year)[0];
    // המטבע של התחזית לשנה הזו נקבע לפי התחזית עצמה (בחלק מהנתונים השנה שדווחה בדולר והשנים הבאות במטבע הדוחות)
    const c = pp ? estCur(pp.e.rev, pp.h.rev, r) : null;
    if (c === 'usd' || c === 'rep') { const act = c === 'usd' ? pp.h.rev * r : pp.h.rev, k = pp.e.rev / act, lo = c === 'usd' ? 0.7 : 0.8;
      if (k < lo || k > 1 / lo) revBasis = { y: pp.e.year, est: c === 'usd' ? pp.e.rev : pp.e.rev * r, act: pp.h.rev * r }; }
  }
  // רווח שחושב מרווח למניה כפול מספר המניות לפני ההתאמה ליחידות בארה״ב: מתאימים למספר היחידות
  if (o._niPerSh && niC === 'usd') {
    const k = kPS;
    if (Math.abs(k - 1) > 0.03) { for (const i of [1, 2, 3, 4, 5]) if (has(o['ni' + i])) o['ni' + i] *= k; if (o._niF) for (const y of Object.keys(o._niF)) o._niF[y] *= k; if (o._basisArgs) o._basisArgs.ests = o._basisArgs.ests.map(e => ({ ...e, ni: has(e.ni) ? e.ni * k : e.ni })); }
  }
  delete o._niPerSh;
  for (const k of ['revTTM', 'niTTM', 'revPeak', 'niPeak', 'cash', 'debt', 'debtDue', 'fcfTTM', 'sbcTTM', '_eq', '_dna', '_fcfNi', '_ocf', 'ocfTTM', '_fcfDropOcf']) o[k] = x(o[k]);
  if (niC === 'bad') { for (const i of [1, 2, 3, 4, 5]) delete o['ni' + i]; delete o.niRest; delete o._niF; dropped.push('תחזיות הרווח'); }
  else if (niC === 'rep') { for (const i of [1, 2, 3, 4, 5]) o['ni' + i] = x(o['ni' + i]); o.niRest = x(o.niRest); if (o._niF) for (const y of Object.keys(o._niF)) o._niF[y] = x(o._niF[y]); }
  if (rvC === 'bad') { delete o.rev2; delete o._revF; delete o.revGrowth3y; dropped.push('תחזיות ההכנסות'); }
  else if (rvC === 'rep') { o.rev2 = x(o.rev2); if (o._revF) for (const y of Object.keys(o._revF)) o._revF[y] = x(o._revF[y]); }
  else if (pos(o.revTTM) && o._revF) {
    // צמיחה שחושבה מול הכנסות במטבע אחר: מחשבים מחדש בדולר, מול ההכנסות האחרונות אחרי ההמרה
    delete o.revGrowth3y;
    const ly = ly0;
    const ys = Object.keys(o._revF).map(Number).filter(y => y - ly >= 1 && y - ly <= 3 && pos(o._revF[y])).sort((p, q) => q - p);
    // מספר השנים מסוף הרבעון האחרון כשההכנסות הן של ארבעת הרבעונים האחרונים, כמו בחברה שמדווחת בדולר
    const span = y => o._ttm && o._ttmEnd ? Math.round((fyEnd(y, FISC.m) - Date.parse(o._ttmEnd)) / (365.25 * DAY) * 4) / 4 : y - ly;
    if (ys.length && span(ys[0]) > 0.5) o.revGrowth3y = cagrPct(o.revTTM, o._revF[ys[0]], span(ys[0]));
  } else delete o.revGrowth3y;
  if (revBasis) { delete o._revF; delete o.revGrowth3y; o._revBasis = true; noteEst(o, 'revTTM', `תחזיות ההכנסות של האנליסטים לא מושוות להכנסות שדווחו, כי הן נמדדות אחרת (לשנת ${revBasis.y}, בדולר: ${Math.round(revBasis.est).toLocaleString('en-US')} מיליון בתחזית מול ${Math.round(revBasis.act).toLocaleString('en-US')} בדוח)`); }
  for (const i of [1, 2, 3, 4, 5]) delete o['eps' + i]; // הרווח למניה מחושב מהרווח חלקי מספר היחידות
  if (Array.isArray(o._hist)) o._hist = o._hist.map(h => ({ ...h, rev: x(h.rev), ni: x(h.ni) }));
  const f = o._facts;
  if (f) {
    for (const k of ['opInc', 'niA', 'gw0', 'gw2', 'assets', 'equity']) f[k] = x(f[k]);
    for (const k of ['revs', 'nis', 'qRev']) if (Array.isArray(f[k])) f[k] = f[k].map(x);
    // הדיבידנד מהספק הוא כבר בדולר ליחידה בארה״ב. תשואת דיבידנד מעל 25% היא כנראה מטבע מקומי, ואז הוא לא נלקח
    if (!(f.divPS === 0 || (pos(f.divPS) && pos(o.price) && f.divPS / o.price <= 0.25))) f.divPS = null;
  }
  delete o._ordSh;
  if (o._basisArgs) {
    const A = o._basisArgs; delete o._basisArgs;
    if (niC !== 'bad') o._basisK = basisAdjust(o, A.ests.map(e => ({ ...e, ni: has(e.ni) ? (niC === 'rep' ? e.ni * r : e.ni) : e.ni })), A.actuals.map(a => ({ ...a, ni: has(a.ni) ? a.ni * r : a.ni })));
  }
  delete o._past;
  const rt = ratio == null ? ' מספר היחידות חושב משווי השוק בדולר חלקי המחיר.' : ratio === 1 ? ' כל מניה שנסחרת בארה״ב שווה מניה רגילה אחת.' : ` כל יחידה שנסחרת בארה״ב שווה ${ratio} מניות רגילות, והרווח למניה חושב ליחידה כזו.`;
  const note = `הדוחות של ${name} במטבע ${cur}, וכל הסכומים הומרו לדולר לפי 1 ${cur} = ${fxFmt(r)} דולר (${fx.src}, ${fx.date}).${rt}${mcapFix ? ' שווי השוק חושב מחדש לפי מספר המניות.' : ''}${dropped.length ? ` ${dropped.join(' ו')} לא נכנסו לחישוב, כי לא היה ברור באיזה מטבע הן.` : ''}`;
  return { ok: true, note, ratio, how, rate: r };
}
/* ---------- נתונים נוספים: תזרים, תשואה על ההון, מכפיל היסטורי, ריבית ---------- */
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
// תשואת אג״ח ממשלת ארה״ב ל־10 שנים: מהספק, ואם אין, ברירת המחדל באתר
async function getRf(keys) {
  if (keys.fmp) {
    const j = await getJSON(`https://financialmodelingprep.com/stable/treasury-rates?apikey=${encodeURIComponent(keys.fmp)}`).catch(() => null);
    const x = Array.isArray(j) ? j[0] : null, v = x && num(x.year10);
    if (v > 0.5 && v < 15) return { v, src: `Financial Modeling Prep, ${String(x.date || '').slice(0, 10)}` };
  }
  if (keys.av) {
    const j = await avGet(`https://www.alphavantage.co/query?function=TREASURY_YIELD&interval=daily&maturity=10year&apikey=${encodeURIComponent(keys.av)}`).catch(() => null);
    const x = j && Array.isArray(j.data) ? j.data.find(r => num(r.value) > 0) : null, v = x && num(x.value);
    if (v > 0.5 && v < 15) return { v, src: `Alpha Vantage, ${x.date}` };
  }
  return null;
}
// דוחות שנתיים מהמאגר של רשות ניירות הערך האמריקאית, שתהליך יומי בגיטהאב שומר באתר
const EDGAR_URLS = t => [`https://raw.githubusercontent.com/neriatsaf/stock-analyze/main/data/edgar/${t}.json`, `data/edgar/${t}.json`];
// בדף בקלוד אין גישה לרשת, אבל יש גישה לקבצים שפורסמו יחד עם הדף: הדוחות והמדידות של כל החברות, קובץ לכל אות ראשונה (src/build.py)
const CO = {};
async function coFor(T0) {
  const k = T0[0]; if (!/[A-Z]/.test(k)) return null;
  if (!CO[k]) { CO[k] = fetch(`data/co/${k}.json`).then(r => r.ok ? r.json() : null).catch(() => null); CO[k].then(j => { if (!j) delete CO[k]; }); }
  const j = await CO[k]; return j && Object.prototype.hasOwnProperty.call(j, T0) ? j[T0] : null;
}
// הדוחות שהוגשו: [סוף התקופה, K לשנתי או Q לרבעוני, יום ההגשה]. מאחד שני מקורות לפי סוף התקופה, והראשון קובע
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(String(s || '')), dayGap = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
function repJoin(a, b) {
  const g = r => Array.isArray(r) && isDay(r[0]) && isDay(r[2]) && dayGap(r[0], r[2]) > 5 && dayGap(r[0], r[2]) < 200, o = (a || []).filter(g);
  for (const r of (b || []).filter(g)) if (!o.some(x => Math.abs(dayGap(x[0], r[0])) < 15)) o.push(r);
  return o.sort((x, y) => x[0] < y[0] ? -1 : 1);
}
// הדוח הבא: לפי היום שבו הוגש הדוח המקביל בשנה שעברה. בלי דוח כזה: 40 יום אחרי סוף הרבעון, או 60 אחרי סוף השנה. תמיד הערכה, ולכן רק תחילת, אמצע או סוף החודש
function repTxt(rep, now = new Date()) {
  const R = repJoin(rep), L = R[R.length - 1]; if (!L) return '';
  const D = s => { const [y, m, d] = s.split('-'); return `${+d}.${+m}.${y.slice(2)}`; }, plus = (s, n) => new Date(Date.parse(s) + n * 864e5), P = R.find(r => Math.abs(dayGap(r[0], L[0]) - 274) < 25);
  const K = R.filter(r => r[1] === 'K').pop(), yr = K && Math.abs(dayGap(K[0], L[0]) - 274) < 25, est = P ? plus(P[2], 365) : plus(L[0], 91 + (yr ? 60 : 40));
  const day = est.getUTCDate(), when = `${day <= 10 ? 'בתחילת' : day <= 20 ? 'באמצע' : 'בסוף'} ${MONTHS[est.getUTCMonth()]} ${est.getUTCFullYear()}`;
  return `הדוח האחרון: ${L[1] === 'K' ? 'השנה' : 'הרבעון'} שנגמר${L[1] === 'K' ? 'ה' : ''} ב־${D(L[0])}, הוגש ב־${D(L[2])}. ${now - est > 10 * 864e5 ? `הבא היה צפוי ${when}, וייתכן שכבר הוגש` : `הבא צפוי בערך ${when}`}.`;
}
// איזו תקופה נכנסה לחישוב, כשיש רבעונים חדשים מהדוח השנתי
function perTxt() {
  const e = AUTO.on && AUTO.per && AUTO.per.ed; if (!e) return ''; const D = s => { const [y, m, d] = s.split('-'); return `${+d}.${+m}.${y.slice(2)}`; };
  const why = w => w.every(x => Object.values(TTM_HE).includes(x)) ? `כי ברבעונים חסר: ${w.join(', ')}` : `כי ${w[0]}`;
  if (!e.ok) return `המספרים הם של השנה שנגמרה ב־${D(e.from)}, ${why(e.why)}.`;
  return `ההכנסות${e.cf ? ', הרווח והתזרים' : ' והרווח'} הם של 12 החודשים עד ${D(e.end)}${e.bal ? ', והמזומן והחוב מאותו יום' : ''}.${e.cf ? '' : ` התזרים הוא של השנה שנגמרה ב־${D(e.from)}, ${why(e.cfWhy)}.`}`;
}
async function edgarFor(t) {
  const T0 = String(t || '').toUpperCase().replace(/-/g, '.');
  if (!/^[A-Z.]{1,6}$/.test(T0)) return null;
  if (window.claude) { const c = await coFor(T0); return c && c.ed && Array.isArray(c.ed.years) && c.ed.years.length ? c.ed : null; }
  for (const u of EDGAR_URLS(T0)) {
    try { const r = await fetch(u, CTRL ? { signal: CTRL.signal } : undefined); if (!r.ok) continue; const j = await r.json(); if (j && Array.isArray(j.years) && j.years.length) return j; }
    catch (e) { if (e && e.name === 'AbortError') throw e; }
  }
  return null;
}
// מדידות מהדוחות השנתיים ומהדיווחים המיידיים, שתהליך חודשי בגיטהאב שומר באתר
const FILINGS_URLS = t => [`https://raw.githubusercontent.com/neriatsaf/stock-analyze/main/data/filings/${t}.json`, `data/filings/${t}.json`];
async function filingsFor(t) {
  const T0 = String(t || '').toUpperCase().replace(/-/g, '.');
  if (!/^[A-Z.]{1,6}$/.test(T0)) return null;
  if (window.claude) { const c = await coFor(T0); return c && c.fl && c.fl.years && typeof c.fl.years === 'object' ? c.fl : null; }
  for (const u of FILINGS_URLS(T0)) {
    try { const r = await fetch(u, CTRL ? { signal: CTRL.signal } : undefined); if (!r.ok) continue; const j = await r.json(); if (j && j.years && typeof j.years === 'object') return j; }
    catch (e) { if (e && e.name === 'AbortError') throw e; }
  }
  return null;
}
function mergeFilings(o, fl) {
  const ys = Object.keys(fl.years || {}).map(Number).filter(y => y > 2000).sort((a, b) => a - b);
  // גורמי הסיכון: הדוח השנתי האחרון מול הקודם לו
  // רק כשהדוח של השנה הקודמת נקרא: אחרי דוח שלא נקרא, ההשוואה היא מול דוח ישן יותר
  // ורק מהדוחות של השנתיים האחרונות שיש במאגר: דוח ישן יותר לא אומר כלום על הסיכונים היום
  const yMax = ys.length ? ys[ys.length - 1] : null;
  const rY = ys.filter(y => y >= yMax - 1 && has(fl.years[y].riskSim) && fl.years[y - 1] && fl.years[y - 1].riskLen > 2000).pop();
  if (rY != null && !has(o.riskChg)) { o.riskChg = Math.round((1 - fl.years[rY].riskSim) * 1000) / 10; noteEst(o, 'riskChg', `לפי הדוח השנתי שהוגש ב־${rY} מול הדוח הקודם, מהמאגר של רשות ניירות הערך`); }
}
// פיצולי מניות: כל דוח שנתי שומר את המספרים כפי שהוגשו, ולכן שנים שלפני פיצול מופיעות ברווח למניה של לפני הפיצול.
// היחס נלקח מהחברה עצמה: בדוח של השנה הבאה מספר המניות של השנה הקודמת מתוקן לפיצול, אבל לא למיזוג או להנפקה (shR מול shF).
// כך מיזוג לא נספר כפיצול, ודיבידנד על מניות בכורה לא יוצר פיצול מדומה. בלי מספר מתוקן: אם מספר המניות לא קפץ אין פיצול,
// ואם קפץ לא מנחשים, והשנים שלפני הקפיצה לא נכנסות
// ref: מספר המניות (במיליונים) בשנה הסמוכה, כשהרווח חלקי הרווח למניה לא עוזר: חסר, או רחוק מכל קנה מידה (למשל אחרי מיזוג)
// יש חברות שמדווחות את מספר המניות מוגדל פי אלף או פי מיליון בטעות, ולכן גם חלוקה במיליארד ובטריליון
const shOfY = (y, ref) => {
  const imp = has(y.ni) && has(y.eps) && y.ni !== 0 && Math.abs(y.eps) >= 0.1 && Math.sign(y.ni) === Math.sign(y.eps) ? y.ni / y.eps : null;
  if (pos(y.sh)) {
    const c = [y.sh / 1e6, y.sh / 1e3, y.sh, ...(y.sh >= 1e10 ? [y.sh / 1e9] : []), ...(y.sh >= 1e13 ? [y.sh / 1e12] : [])];
    const near = t => c.reduce((b, v) => Math.abs(Math.log(v / t)) < Math.abs(Math.log(b / t)) ? v : b);
    if (imp) { const b = near(imp); if (Math.abs(Math.log(b / imp)) < Math.log(3) || !pos(ref)) return b; }
    // השנה הסמוכה קובעת רק כשאחד מקני המידה קרוב אליה ממש, כי בין השנים יכול להיות פיצול
    if (pos(ref)) { const r = near(ref); if (Math.abs(Math.log(r / ref)) < Math.log(1.5)) return r; }
    return imp ? near(imp) : c[0];
  }
  return imp;
};
// יחס פיצול מקובל: שלם (2, 3, 10...) או 3:2, 5:2, 4:3 וההפכים שלהם
const SPLIT = (() => { const r = [1.5, 2.5, 4 / 3, 5 / 4]; for (let i = 2; i <= 200; i++) r.push(i); return [...r, ...r.map(x => 1 / x)]; })();
const splitLike = k => SPLIT.some(r => Math.abs(Math.log(k / r)) < 0.03);
// ys: מהישן לחדש. מחזיר עותק עם shA (במיליונים) ו־epsA, ו־_bad לשנים שאי אפשר להתאים.
// יחס של כמעט פי אלף (או מיליון) בין המספר המתוקן למקורי הוא החלפת יחידה בדוחות ולא פיצול: מורידים אותו
function splitAdjust(ys) {
  const out = ys.map(y => ({ ...y, shA: null, epsA: null }));
  const n = ys.length; if (!n) return out;
  const s0 = y => pos(y.shF) ? y.shF : pos(y.sh) ? y.sh : null, e0 = y => has(y.epsF) ? y.epsF : has(y.eps) ? y.eps : null;
  // מספר המניות של כל שנה בקנה המידה הנכון, מהחדשה לישנה, כשהשנה החדשה יותר היא נקודת ההשוואה
  const raw = new Array(n).fill(null); { let ref = null; for (let i = n - 1; i >= 0; i--) { const v = s0(ys[i]); raw[i] = pos(v) ? shOfY({ ...ys[i], sh: v, eps: e0(ys[i]) }, ref) : null; if (pos(raw[i])) ref = raw[i]; } }
  const shM = y => raw[ys.indexOf(y)];
  let F = 1, bad = false;
  for (let i = n - 1; i >= 0; i--) {
    const y = ys[i], o = out[i];
    if (i < n - 1 && !bad) {
      let k = null;
      const kEps = has(y.epsR) && has(e0(y)) && Math.abs(y.epsR) >= 0.05 && Math.abs(e0(y)) >= 0.05 && Math.sign(y.epsR) === Math.sign(e0(y)) ? e0(y) / y.epsR : null;
      if (pos(y.shR) && pos(s0(y))) {
        k = y.shR / s0(y);
        const p = Math.round(Math.log10(k) / 3);
        // החלפת יחידה (פי אלף) יחד עם פיצול באותה שנה: מקבלים גם פיצול של 2:1 ומעלה כשהרווח למניה מאשר אותו
        if (p !== 0) { const kn = k / Math.pow(10, 3 * p); if (((kn > 0.5 && kn < 2) || (kEps != null && Math.abs(Math.log(kn / kEps)) < 0.05)) && (kEps == null || Math.abs(Math.log(kn / kEps)) < Math.abs(Math.log(k / kEps)))) k = kn; }
        // מיזוג או שינוי חשבונאי ולא פיצול: הרווח למניה זז בכיוון ההפוך, או ביחס שונה מאוד ממספר המניות
        if (kEps != null && Math.abs(k - 1) >= 0.03 && Math.abs(kEps - 1) >= 0.03 && ((k > 1) !== (kEps > 1) || Math.abs(Math.log(k / kEps)) > Math.log(1.5))) k = 1;
      } else if (kEps != null && (kEps > 1.4 || kEps < 0.7) && splitLike(kEps)) {
        // בלי מספר מניות מתוקן: רק יחס פיצול מקובל, ורק אם מספר המניות לא סותר אותו
        const a = shM(ys[i + 1]), b = shM(y);
        if (!(pos(a) && pos(b)) || Math.abs(Math.log(a / b / kEps)) < Math.log(1.25)) k = kEps;
      }
      if (k != null && k > 1e-4 && k < 1e4) { if (Math.abs(k - 1) < 0.03) k = 1; F *= k; }
      else if (k == null) { const a = shM(ys[i + 1]), b = shM(y), r = pos(a) && pos(b) ? a / b : null; if (r != null && (r > 1.4 || r < 0.7)) bad = true; }
      else bad = true;
    }
    if (bad) { o._bad = true; continue; }
    const sv = shM(y);
    o.shA = pos(sv) ? sv * F : null;
    o.epsA = has(e0(y)) ? e0(y) / F : null;
  }
  return out;
}
// חוב מהמאגר: הסעיף הכולל, אבל לא פחות מסכום החלקים, ובלי לספור חוב קצר פעמיים.
// debtTot: סך החוב כשהחברה מדווחת אותו כסכום אחד שכולל גם חוב קצר (לא מוסיפים לו את החוב הקצר שוב)
// חוב מתויג נמוך בהרבה מטבלת הפירעון: לא בבנק, והטבלה לא גדולה מכל ההתחייבויות (נכסים פחות הון)
// בנק לעניין החוב: לפי קוד הענף של הרשות (בנקים 6000 עד 6099 תמיד, אשראי ומשכנתאות 6100 עד 6199 וקרן נדל״ן רק כשהם מדווחים הכנסות ריבית נטו: אפירם וקוינבייס לא). חברות ביטוח נשארות כמו כל חברה, כמו קודם,
// כמו שהדף מזהה בנקים. תג של הכנסות ריבית לבד לא הופך חברה לבנק (מדטרוניק, ווטסקו, קייסיז, שוואב). בלי קוד ענף: לפי התג, כמו קודם
const bankSic = s => s >= 6000 && s <= 6099;
const finY = y => typeof y._sic === 'number' ? (bankSic(y._sic) || (((y._sic >= 6100 && y._sic <= 6199) || y._sic === 6798) && pos(y.nii))) : pos(y.nii);
const matPart = (y, d) => !finY(y) && pos(y.debtMat) && !(pos(y.assets) && has(y.eq) && y.debtMat > (y.assets - y.eq) * 1.02) && y.debtMat - d > 30 && d < 0.85 * y.debtMat;
const edDebtRaw = y => {
  // בלי סעיף חוב מתויג: החוב כפי שהוא מופיע בטבלת המאזן בדוח עצמו (bsDebt), אם נקרא
  if (!edDebtTag(y) && has(y.bsDebt)) return y.bsDebt;
  const parts = (y.ltdNc || 0) + (y.ltdCur || 0), std = y.std || 0, lt = Math.max(has(y.ltd) ? y.ltd : 0, parts);
  // חוב קצר שווה לחלק השוטף (בתוך חצי אחוז): זה אותו סעיף בשני תגים, ולא נספר פעמיים. פער גדול יותר נבדק מול המקורות האחרים (בבחירת החוב)
  const dup = std > 0 && (((y.ltdCur || 0) > 0 && (Math.abs(std - y.ltdCur) <= 0.005 * Math.max(std, y.ltdCur) || (std >= y.ltdCur && std - y.ltdCur <= 0.03 * std))) || (pos(y.ltd) && Math.abs(std - y.ltd) <= 0.005 * y.ltd)); // גם חוב קצר ששווה לכל החוב לטווח ארוך: אותן אגרות חוב שנפרעות השנה (ניו יורק טיימס 2018)
  let d = lt + (dup ? 0 : std);
  if (has(y.ltd) && y.ltd >= parts && std > 0 && parts > 0 && Math.abs(y.ltd - parts - std) <= (pos(y.ltdCur) ? Math.min(0.03 * y.ltd, 0.1 * std) : 0.03 * y.ltd)) d = y.ltd; // (התג הכולל גדול מהחלקים בערך בחוב הקצר. אחרת החוב הקצר נוסף: אנטרג׳י)
  else if (!has(y.ltd) && (y.ltdCur || 0) > 0 && std > 0 && Math.abs(y.ltdCur - std) <= 0.03 * Math.max(y.ltdCur, std)) d = lt;
  if (pos(y.debtTot)) d = Math.max(d, y.debtTot);
  // החוב המתויג הוא לפעמים רק חלק (למשל רק אגרות החוב). כשהריבית גבוהה מדי בשביל החוב המתויג, ובטבלת המאזן החוב גדול ממנו ביותר מפי 1.5 ומתאים לריבית, לוקחים את החוב מהמאזן. לא בבנק, שבו הריבית היא בעיקר על פיקדונות
  if (pos(y.bsDebt) && !finY(y) && y.bsDebt > d * 1.5 && ((pos(y.intExp) && y.intExp > 0.15 * d && y.intExp <= 0.15 * y.bsDebt) || (pos(y.debtEvI) && y.debtEvI > 2 * d && y.bsDebt >= 0.5 * y.debtEvI))) d = y.bsDebt;
  // חוב מתויג נמוך בהרבה מטבלת הפירעון בביאורים (קרן בלבד): כנראה רק חלק מהחוב (למשל רק החוב המובטח). פער קטן לא נחשב, כי בטבלה יש לפעמים חכירות או ניכיון
  // אז לוקחים את החוב מטבלת המאזן כשהוא מתאים לטבלת הפירעון, ואחרת החוב לא ידוע (בכלל של החוב הלא ידוע)
  // טבלה גדולה מכל ההתחייבויות היא טעות בנתונים, ולא נכנסת להשוואה
  if (pos(y.bsDebt) && matPart(y, d) && y.bsDebt >= 0.85 * y.debtMat) d = y.bsDebt;
  // חוב לא יכול להיות גדול מכל ההתחייבויות (נכסים פחות הון). כשהסכום גדול מהן, חלק נספר פעמיים
  // (למשל חוב קצר שמופיע גם כחלק שוטף, או פירעונות של השנה הבאה שכבר כלולים בסך החוב): לוקחים את הסכום הגדול שעדיין אפשרי
  if (pos(y.assets) && has(y.eq) && y.assets - y.eq > 0) {
    const liab = (y.assets - y.eq) * 1.02;
    if (d > liab) {
      const big = Math.max(has(y.ltd) ? y.ltd : 0, y.ltdNc || 0, pos(y.debtTot) ? y.debtTot : 0);
      const c = [lt, big + std, big, parts].filter(v => v > 0).sort((p, q) => q - p);
      d = c.find(v => v <= liab) ?? (c.length ? c[c.length - 1] : d);
    }
  }
  return d;
};
const edDebtTag = y => has(y.ltd) || has(y.ltdNc) || has(y.std) || has(y.debtTot);
// בדיקה של החוב המתויג מול שאר המקורות באותו דוח: טבלת המאזן כשההתחייבויות בה מסתכמות (bsOk), סך החוב המתויג, וטבלת הפירעון בביאורים.
// לכל מקור מחפשים את החוב המתויג או צירוף של אותם סעיפים שמתאים לו (חלק שוטף שנספר פעמיים, או חלק שנשאר בחוץ). שני מקורות שמסכימים הם התשובה.
// כמה זוגות מסכימים: המאזן גובר כשיש בו שורת חוב שוטף (הוא שלם); בלי שורה כזו החלק השוטף כנראה בתוך שורה אחרת במאזן, ולוקחים את הגבוה.
// מאזן מסתכם וגבוה מכל צירוף: בתגים חסר חלק, ולוקחים את המאזן. נמוך מכל צירוף ושום מקור לא תומך בתגים: החוב לא ידוע
const dNear = (a, b, t) => Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b));
const debtSup = y => {
  const s = [];
  if (pos(y.bsDebt) && y.bsOk) s.push(['bs', y.bsDebt]);
  if (pos(y.debtTot)) s.push(['tot', y.debtTot]);
  if (pos(y.debtMat) && !(pos(y.assets) && has(y.eq) && y.debtMat > (y.assets - y.eq) * 1.02)) s.push(['mat', y.debtMat]);
  return s;
};
// withT: סך החוב המתויג עצמו כצירוף (לא כשבודקים מול סך החוב, כי הוא לא מאשר את עצמו)
const debtCands = (y, withT = true) => {
  // ערך שלילי בתג נחשב חסר
  const nn = v => pos(v) ? v : 0, L = nn(y.ltd), N = nn(y.ltdNc), C = nn(y.ltdCur), S = nn(y.std), P = nn(y.ltdPart), M = nn(y.curM), T = nn(y.debtTot);
  const out = new Set();
  for (const base of [L, N]) { if (!(base > 0)) continue; for (const add of [0, C, S, C + S, P, C + P, M, withT ? T : 0]) out.add(Math.round((base + add) * 10) / 10); }
  if (C > 0 && S > 0) out.add(C + S);
  if (T > 0 && withT) out.add(T);
  return [...out].filter(v => v > 0);
};
function debtPick(y, d0) {
  if (finY(y) || !edDebtTag(y)) return { d: d0 };
  // מאזן שלם שהחוב בו פחות מחצי מהחוב המתויג, ובלי הוצאות ריבית בדוח: התגים הם בעיקר חכירות, והחוב הוא מה שבמאזן (ווטסקו: מסגרת אשראי או אפס)
  if (y.bsOk && has(y.bsDebt) && y.bsDebt >= 0 && !has(y.intExp) && y.bsDebt < 0.5 * d0) return { d: y.bsDebt, sup: true, how: 'bs' };
  const sup = debtSup(y);
  if (!sup.length) return { d: d0 };
  const bs = sup.find(s => s[0] === 'bs');
  const pairs = [];
  for (const [k, v] of sup) {
    // הצירוף הקרוב ביותר למקור, והחוב המתויג עצמו כשאין צירוף קרוב ממנו
    // סך החוב המתויג לא מאשר את עצמו כצירוף
    // בלי מאזן, הורדה לפי סך החוב או טבלת הפירעון רק כשמה שיורד הוא החלק השוטף או הפירעון של השנה הקרובה (אותו סעיף פעמיים).
    // מקור קטן יותר לא מוכיח שחוב קצר נספר פעמיים: סך החוב המתויג או הטבלה לא כוללים לפעמים חוב קצר או מסגרות אשראי (פינקל וסט, בי־ג׳יי)
    // בטבלת הפירעון רק הפירעון של השנה הקרובה מוכיח כפילות, כי לפעמים היא מכסה רק את החלק שאינו שוטף (אמטק)
    // (והצירוף שמוריד צריך להתאים למקור: עד 1.5% כשמה שיורד הוא הפירעון של השנה הקרובה, ורק כשהחלק השוטף נוסף בנפרד לחוב, ועד אחוז בסך החוב המתויג)
    const okRed = x => !!bs || !(x < d0) || dNear(x, d0, 0.01) || (dNear(x, v, 0.015) && pos(y.curM) && dNear(d0 - x, y.curM, 0.02) && !(pos(y.ltd) && y.ltd >= ((y.ltdNc > 0 ? y.ltdNc : 0) + (y.ltdCur > 0 ? y.ltdCur : 0)) * 0.995)) || (dNear(x, v, 0.01) && k === 'tot' && pos(y.ltdCur) && dNear(d0 - x, y.ltdCur, 0.02) && !dNear(v, has(y.ltd) ? y.ltd : 0, 0.005) && !dNear(v, y.ltdNc || 0, 0.005))
      // טבלת הפירעון שווה בדיוק לחוב לטווח ארוך המתויג, והחלקים (שאינו שוטף ושוטף) כוללים חכירות לפי המאזן: החוב בלי החכירות (קייסיז)
      // סך החוב המתויג שווה בדיוק לחלק שאינו שוטף ועוד החלק השוטף, והחלק השוטף פחות החוב הקצר הוא הפירעון של השנה הקרובה: החוב הקצר כבר בתוך החלק השוטף (IFF 2021)
      || (k === 'tot' && dNear(x, v, 0.002) && pos(y.ltdNc) && pos(y.ltdCur) && pos(y.std) && pos(y.curM) && y.std < y.ltdCur && dNear(v, y.ltdNc + y.ltdCur, 0.002) && dNear(y.ltdCur - y.std, y.curM, 0.03) && dNear(d0 - x, y.std, 0.02))
      || (k === 'mat' && !!y.bsLease && pos(y.ltd) && dNear(x, y.ltd, 0.002) && dNear(x, v, 0.002));
    // הצירוף הקרוב ביותר מבין המותרים
    let c = debtCands(y, k !== 'tot').filter(x => dNear(x, v, k === 'bs' ? 0.015 : 0.02) && okRed(x)).sort((p, q) => Math.abs(p - v) - Math.abs(q - v))[0];
    // (סך חוב מתויג ששווה בדיוק לחוב לטווח ארוך הוא בעצם רק החוב לטווח ארוך, ולא מוכיח כפילות: קוואלקום ודובר 2018)
    // מאזן שהחוב השוטף בו קטן בהרבה מהחלק השוטף בתגים, ושווה לחוב לטווח ארוך בלבד: החלק השוטף כנראה בתוך שורה אחרת, ואז המאזן ועוד החלק השוטף מאשרים את החוב המתויג (אל־3 הריס)
    if (k === 'bs' && pos(y.ltdCur) && (y.bsCurAmt || 0) < 0.5 * y.ltdCur && dNear(v + y.ltdCur, d0, 0.01) && [y.ltdNc, y.ltd].some(z => pos(z) && dNear(z, v, 0.005))) c = d0;
    // מאזן בלי שום שורת חוב שוטף: החוב השוטף שבתגים (חלק שוטף וחוב קצר) נמצא בשורה אחרת, ואז המאזן ועוד הוא מאשרים את החוב המתויג (FIS 2023)
    // (רק כשאין סך חוב מתויג או טבלת פירעון שיכריעו: אצל אלפבית הטבלה מראה שהחוב הקצר בתגים לא שייך)
    if (k === 'bs' && sup.length === 1 && !(y.bsCurAmt > 0) && (y.ltdCur || 0) + (y.std || 0) > 0 && dNear(v + (y.ltdCur || 0) + (y.std || 0), d0, 0.01)) c = d0;
    if (dNear(d0, v, k === 'bs' ? 0.03 : 0.05) && (c === undefined || Math.abs(d0 - v) <= Math.abs(c - v) || dNear(c, d0, 0.01))) c = d0;
    if (c === undefined) continue;
    pairs.push({ k, d: c });
  }
  if (bs && sup.some(s => s[0] !== 'bs' && dNear(s[1], bs[1], 0.015))) pairs.push({ k: 'bs', d: bs[1] });
  if (pairs.length) {
    const b = pairs.find(p => p.k === 'bs');
    // המאזן גובר כשיש בו שורת חוב שוטף שמכסה את החלק השוטף שבתגים
    // (מאזן שכולל חכירות לא גובר, כי החוב באתר הוא בלי חכירות)
    let d = b && y.bsCur && !y.bsLease && (!pos(y.ltdCur) || (y.bsCurAmt || 0) >= 0.9 * y.ltdCur) ? bs[1] : Math.max(...pairs.map(p => p.d));
    // מאזן מסתכם, בלי חכירות, שגבוה מהזוג שנבחר: במאזן יש שורות חוב שהתגים וטבלת הפירעון לא מכסים (למשל מסגרת אשראי)
    if (bs && !b && !y.bsLease && bs[1] > d * 1.03) d = bs[1];
    return { d, sup: true, how: d === d0 ? undefined : 'pick' };
  }
  if (bs && bs[1] > d0 && !y.bsLease) return { d: bs[1], sup: true, how: 'bs' };
  if (bs && bs[1] < d0) return { d: d0, unk: true };
  return { d: d0 };
}
const edDebtOf = y => debtPick(y, edDebtRaw(y)).d;
// החוב לא ידוע כשאין מושג חוב (או רק החלק השוטף) ויש הוצאות ריבית, או כשהריבית גבוהה מ־15% מהחוב שנמצא: כנראה נמצא רק חלק ממנו.
// ריבית זניחה (עד 0.2% מההכנסות) לא מעידה על חוב חסר: חברה בלי חוב משלמת לפעמים ריבית קטנה על חכירות או מסגרות.
// רק החלק השוטף של החוב בלי שום הוצאת ריבית בדוח: גם כן לא ידוע, כי כנראה חסר החלק לטווח ארוך
// prev: השנה הקודמת. כשהחוב ירד במהלך השנה (החזר), הריבית משקפת את החוב הממוצע, ולכן משווים אותה לממוצע של שתי השנים ולא לחוב בסוף השנה
const edDebtBase = (y, prev) => { const d = edDebtOf(y); return prev && edDebtTag(prev) ? Math.max(d, (d + edDebtOf(prev)) / 2) : d; };
// גם בלי ריבית: אין סעיף חוב במאזן אבל יש סימן לחוב (גיוס או פירעון בתזרים, או סכום נקוב בביאורים), או שהסכום הנקוב גדול פי 2 מהחוב שנמצא
const edDebtEv = y => (!edDebtTag(y) && (pos(y.debtEvF) || pos(y.debtEvI))) || (edDebtTag(y) && pos(y.debtEvI) && y.debtEvI > 2 * edDebtOf(y) && y.debtEvI - edDebtOf(y) > 50);
// בלי סעיף חוב מתויג, החוב ידוע רק כשטבלת המאזן בדוח נקראה (bsDebt, גם אפס). אחרת הוא לא ידוע, ולא אפס
// חוב שמתויג רק כחלק השוטף (למשל אגרות חוב להמרה שנפרעות השנה) ידוע כשהריבית מתאימה לו
// שנה חדשה שעוד לא נקראה מטבלת המאזן, בחברה שהמאזן שלה נקרא בשנה הקודמת: החוב לא ידוע עד שהמאזן של השנה החדשה ייקרא בעדכון היומי.
// התגים לבד טועים לפעמים גם כשטבלת הפירעון מסכימה איתם (וויליס טאוורס ווטסון, AT&T), ולכן לא מוצג חוב שנשען רק עליהם
const edBsNeeded = (y, prev) => !has(y.bsDebt) && !!prev && has(prev.bsDebt) && edDebtTag(y);
const edDebtUnk = (y, prev) => !edDebtTag(y) ? !(has(y.bsDebt) || (pos(y.ltdCur) && has(y.intExp) && y.intExp <= 0.15 * y.ltdCur)) : (edDebtEv(y) || (pos(y.intExp) && (!pos(y.rev) || y.intExp > 0.002 * y.rev) && y.intExp > 0.15 * edDebtBase(y, prev)) || (matPart(y, edDebtOf(y)) && !has(y.bsDebt)) || !!debtPick(y, edDebtRaw(y)).unk || edBsNeeded(y, prev));
// הרווח ששייך לבעלי המניות הרגילות. אצל חלק מהחברות סעיף הרווח בדוח כולל גם את החלק של בעלי מיעוט בחברות בנות, או דיבידנד למניות בכורה
// (למשל סי־אף: 1,798 מול 1,455). נלקח ישירות מהדוחות (niA, ראו ownProfit ב־scripts/edgar.mjs), רק כשהפער גדול מ־5%.
// הרווח של כל הקבוצה (niF, כולל חלק המיעוט) נשאר ב־niC, להשוואה מול תזרים המזומנים, שגם הוא של כל הקבוצה
function niOwn(y) { return has(y.ni) && has(y.niA) && Math.abs(y.niA - y.ni) > 0.05 * Math.abs(y.ni) ? y.niA : y.ni; }
// שנים מהמאגר, מהישנה לחדשה, בלי הכנסות שלא יכולות להיות נכונות: רווח נקי גדול פי 3 מההכנסות בשתי שנים ומעלה
// (כנראה נלקח מושג הכנסות חלקי, למשל בבנקים ובקרנות ריט), או שנה שההכנסות בה קופצות פי 30 מול שתי השנים הסמוכות
function edYears(ed) {
  const ys = (ed && Array.isArray(ed.years) ? ed.years : []).filter(y => y && y.end).sort((a, b) => a.end < b.end ? -1 : 1).map(y => ({ ...y, ...(typeof ed.sic === 'number' ? { _sic: ed.sic } : {}) }));
  for (const y of ys) { y.niR = y.ni; y.niC = has(y.niF) ? y.niF : y.ni; y.ni = niOwn(y); }
  // בנק: ההכנסות הן הכנסות ריבית נטו ועוד הכנסות שאינן מריבית, כשמושג ההכנסות חסר או קטן מהן בהרבה
  for (const y of ys) { const b = (pos(y.nii) ? y.nii : 0) + (pos(y.nonii) ? y.nonii : 0); if (pos(y.nii) && has(y.nonii) && (!pos(y.rev) || y.rev < 0.5 * b)) { y.rev = Math.round(b * 10) / 10; y._revBank = true; } }
  const tooSmall = ys.slice(-10).filter(y => pos(y.rev) && pos(y.ni) && y.ni > 3 * y.rev && y.ni > 20).length >= 2;
  if (tooSmall) ys.forEach(y => { delete y.rev; y._revBad = true; });
  for (let i = 1; i < ys.length - 1; i++) { const a = ys[i - 1].rev, b = ys[i].rev, c = ys[i + 1].rev; if (pos(a) && pos(b) && pos(c) && ((b > 30 * a && b > 30 * c) || (b < a / 30 && b < c / 30))) { delete ys[i].rev; ys[i]._revBad = true; } }
  return ys;
}
// ממיר את הדוחות מהמאגר לסדרות שנתיות, ומשלים את מה שהספק לא נתן
// חברות שבמאזן שלהן חלק נפרד לגופים מאוחדים, ושורות החוב בו נכנסות לסכום (נבדק בדוח השנתי של 2025)
const CIE_DEBT = {
  AMP: 'הסכום כולל כנראה גם חוב של ישויות השקעה מאוחדות (כ־2.6 מיליארד בדוח של 2025), שהוא לא חוב של החברה עצמה',
  KKR: 'הסכום כולל כנראה גם חוב של קרנות וגופים מאוחדים ושל חברת הביטוח, ולא רק חוב של החברה עצמה'
};
// אילו שנים נכנסו לתשואה על ההון מהספק, כשחלק מהשנים לא נכנסו (למשל השנה האחרונה בלי חוב ידוע)
function roicNote(o, src) {
  const Y = o._roicY || [], used = Y.filter(r => has(r.v)).map(r => r.y), nU = Y.length - used.length;
  // הערה אחת בלבד לתשואה על ההון, ו״מהספק״ או ״מהדוחות״ בלי מקף (מקף רק לפני שם באנגלית)
  if (o._est) o._est = o._est.filter(e => e[0] !== 'roic');
  if (used.length && nU) noteEst(o, 'roic', `מ${/^[A-Za-z]/.test(src) ? '־' : ''}${src}, לפי השנים ${used.join(', ')}. ${nU === 1 ? 'שנה אחת לא נכנסה, כי חסר בה' : `${nU} שנים לא נכנסו, כי חסרים בהן`} חוב ידוע או רווח תפעולי`);
}
// חוב שנפרע בשנה הקרובה, מהדוח השנתי. כשטבלת המאזן מראה חלק שוטף שהוא רק חלק מהחוב, הוא כולל כבר את הכול: גם את החלק השוטף של החוב הארוך וגם הלוואות קצרות.
// בלעדיה: הגדול מבין טבלת הפירעון והחלק השוטף, ועוד הלוואות קצרות, אלא אם זה אותו סכום שדווח בשני סעיפים (לומנטום 2026). בלי אף נתון: לא ידוע, ולא אפס
function edDueOf(y) {
  const M = has(y.curM) ? y.curM : null, C = has(y.ltdCur) ? y.ltdCur : null, S = pos(y.std) ? y.std : 0, B = y.bsCurAmt, r = v => Math.round(v * 10) / 10;
  if (pos(C) && pos(B) && !y.bsLease && B >= 0.97 * C && B < 0.95 * y.bsDebt) return r(B);
  if (M == null && C == null) return S ? r(S) : null;
  const L = Math.max(M || 0, C || 0);
  return r(S && [L, M, C].some(v => pos(v) && Math.abs(v - S) <= 0.03 * Math.max(v, S)) ? Math.max(L, S) : L + S);
}
// רווח 12 החודשים אצל הספק (או מהחיפוש) כולל לפעמים את חלק המיעוט או את הדיבידנד למניות הבכורה. בודקים לפי השנה האחרונה שיש גם אצלו וגם במאגר:
// כשהרווח שלו שם שווה לרווח שלפני התיקון, מתקנים את כל השנים, ומהרווח של 12 החודשים יורד הפער של אותה שנה
function ownTTM(o, ys, yOf) {
  const H = o._histRef || [], F = o._factsRef, eq = (a, b) => has(a) && has(b) && Math.abs(a - b) <= 0.02 * Math.max(Math.abs(a), Math.abs(b)), last = ys[ys.length - 1];
  const h = H.find(x => x.y === yOf(last)); if (last.ni === last.niR || !h || !eq(h.ni, last.niR)) return;
  const was = H.map(x => x.ni).filter(has), top = Math.max(...was);
  for (const x of H) { const y = ys.find(q => yOf(q) === x.y); if (y && y.ni !== y.niR && eq(x.ni, y.niR)) x.ni = y.ni; }
  if (F && eq(F.niA, last.niR)) F.niA = last.ni;
  if (F && Array.isArray(F.nis)) F.nis = F.nis.map(v => { const y = ys.find(q => q.ni !== q.niR && eq(v, q.niR)); return y ? y.ni : v; });
  if (has(o.niTTM) && !(o._edT && o._edT.ok && !o._ttmProv)) {
    const old = o.niTTM; o.niTTM = r1(eq(old, last.niR) ? last.ni : old - (last.niR - last.ni));
    if (has(o.niPeak) && (eq(o.niPeak, top) || eq(o.niPeak, old))) o.niPeak = Math.max(o.niTTM, ...H.map(x => x.ni).filter(has));
    noteEst(o, 'niTTM', `בלי ${Math.round(last.niR - last.ni).toLocaleString('en-US')} מיליון ששייכים לבעלי מיעוט או למניות בכורה, לפי הדוח השנתי (${last.end})`);
  }
  // שנה שהייתה רווחית רק לפני התיקון לא נספרת כרווחית
  const run = k => { let n = 0; for (let i = ys.length - 1; i >= 0 && pos(ys[i][k]); i--) n++; return n; };
  if (has(o.profitYears) && run('ni') < o.profitYears && run('niR') >= o.profitYears) o.profitYears = run('ni');
}
// ארבעת הרבעונים האחרונים מהדוחות (1.2.0). כשהרבעונים במאגר חדשים מהדוח השנתי, המספרים של השנה האחרונה (הכנסות, רווח, תזרים, השקעות, תגמול במניות ופחת)
// נלקחים מהם בשתי קבוצות: הכנסות ורווח, ותזרים (תזרים מפעילות, השקעות, תגמול במניות ופחת). כשחסר נתון בקבוצה כולה נשארת מהדוח השנתי, כדי שאף חישוב
// לא יערבב שתי תקופות: התזרים צומח מול הרווח של אותה תקופה (FCFNI). ממוצעים, שנים רצופות והיסטוריה נשארים על שנים מלאות.
// תנאי: הדוח השנתי של הספק זהה לדוח שבמאגר (אותו תאריך ואותם מספרים). כשהספק נתן רבעונים בעצמו, ההכנסות והרווח שלו נשארים, ומהמאגר בא רק התזרים של אותם רבעונים
const TTM_HE = { rev: 'הכנסות', ni: 'רווח', ocf: 'תזרים מפעילות', capex: 'הוצאות השקעה', sbc: 'תגמול במניות', dna: 'פחת' };
function ttmEd(o, ed, ref) {
  const q = ed && ed.q, ys = q && has(Date.parse(q.end)) ? edYears(ed) : [], last = ys[ys.length - 1];
  if (!last || !(q.end > last.end) || o._edT) return;
  const near = (a, b, t) => has(a) && has(b) && Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b)), T1 = o._edT = { end: q.end, from: last.end, ok: false, why: [] };
  if (!ref || (ref.end && Math.abs(Date.parse(ref.end) - Date.parse(last.end)) > 10 * DAY)) { T1.why.push('השנה האחרונה אצל הספק שונה'); return; }
  const own = last.ni !== last.niR, ni = own ? q.niA : q.ni, sp = !!(o._ttm && o._ttmEnd), k = (a, b) => near(a, b, 0.25) || !pos(a) || !pos(b) ? 1 : a / b;
  if (sp && Math.abs(Date.parse(o._ttmEnd) - Date.parse(q.end)) > 10 * DAY) { T1.why.push('הרבעונים אצל הספק מתאריך אחר'); return; }
  if (!near(ref.rev, last.rev, 0.02) || !(near(ref.ni, last.niR, 0.02) || near(ref.ni, last.ni, 0.02))) { T1.why.push('ההכנסות או הרווח אצל הספק נמדדים אחרת'); return; }
  const need = { rev: has(last.rev), ni: true, ocf: has(ref.fcf), capex: has(ref.fcf), sbc: pos(ref.sbc), dna: pos(ref.dna) }, val = { ...q, ni }, reit = finSic(o._sic ?? ed.sic) && (o._sic ?? ed.sic) === 6798;
  // q.mix: אחרי הדוח השנתי חלק מהחברה הופרד או סווג מחדש, ולכן השנה המלאה והרבעונים מודדים חברות שונות (האניוול 2026)
  const mixed = ks => (Array.isArray(q.mix) ? q.mix : []).some(x => ks.includes(x) && need[x]) ? ['אחרי הדוח השנתי חלק מהפעילות סווג מחדש, והרבעונים לא ניתנים לחיבור עם השנה'] : null;
  const miss = ks => mixed(ks) || ks.filter(x => need[x] && (!has(val[x]) || (x === 'rev' && !pos(q.rev)) || ((x === 'sbc' || x === 'dna') && !pos(last[x])))).map(x => TTM_HE[x]);
  // בקרן נדל״ן הרווח מחובר לפחת, ולכן שניהם מאותה תקופה
  T1.why = miss(reit ? ['rev', 'ni', 'dna'] : ['rev', 'ni']); if (T1.why.length) return;
  T1.ok = true; if (o._est) o._est = o._est.filter(e => e[0] !== 'revTTM');
  if (!sp) { o.revTTM = q.rev; o.niTTM = ni; if (pos(q.revP)) o.revGrowth = r1((q.rev / q.revP - 1) * 100); o._ttm = true; o._ttmEnd = q.end; }
  T1.cfWhy = has(ref.fcf) && has(last.ocf) && has(last.capex) && Math.abs(ref.fcf - (last.ocf - last.capex)) > 0.02 * Math.abs(last.ocf) ? ['התזרים אצל הספק נמדד אחרת'] : miss(['ocf', 'capex', 'sbc', 'dna']);
  T1.cf = !T1.cfWhy.length;
  if (T1.cf) {
    if (has(ref.fcf)) { o.fcfTTM = r1(q.ocf - q.capex); o._ocf = q.ocf; o._fcfNi = has(q.niF) ? q.niF : q.ni; }
    // תגמול במניות ופחת שהספק מודד אחרת מהסעיף שבדוחות: השינוי מהשנה לרבעונים, על המספר שלו
    if (need.sbc) o.sbcTTM = r1(q.sbc * k(ref.sbc, last.sbc)); if (need.dna) o._dna = r1(q.dna * k(ref.dna, last.dna));
  } else if (has(ref.fcf) && !has(o._fcfNi)) o._fcfNi = last.niC;
  if (has(o.intCov) && pos(q.intExp) && has(q.opInc) && pos(last.intExp) && has(last.opInc) && near(o.intCov, last.opInc / last.intExp, 0.1)) o.intCov = r1(q.opInc / q.intExp);
}
// המאזן מסוף הרבעון: מזומן וחוב רק יחד, ורק כשהחוב בדוח השנתי ידוע, שווה לסעיפים המתויגים ולספק, וכל אותם סעיפים דווחו גם ברבעון. אחרת נשאר המאזן השנתי
function balEd(o, ed, last, prev) {
  const T1 = o._edT, q = ed.q; if (!T1 || !T1.ok || !has(o.cash) || !has(o.debt)) return;
  // כשהמזומן והחוב נשארים מהדוח השנתי, בדיקת החוב מודדת אותם מול הרווח של אותה שנה (levNi)
  if (Math.abs(o.cash - (last.cash || 0) - (last.sti || 0)) <= 0.02 * Math.max(o.cash, 1)) T1.lev = { ni: last.ni, q: o.niTTM, cash: o.cash };
  if (isFin(o, o._sic ?? null) || finY(last)) return;
  const near = (a, b, t) => Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b), 1), c0 = (last.cash || 0) + (last.sti || 0), d0 = edDebtOf(last), raw = edDebtRaw({ ...last, bsDebt: null, debtMat: null, debtEvI: null }); // רק מהסעיפים, כי ברבעון אין מקור אחר
  if (edDebtUnk(last, prev) || !edDebtTag(last) || !near(d0, raw, 0.01) || !near(o.debt, d0, 0.05) || !near(o.cash, c0, 0.02)) return;
  if (!has(q.cash) || (pos(last.sti) && !has(q.sti)) || ['ltd', 'ltdNc', 'ltdCur', 'std', 'debtTot'].some(k => pos(last[k]) && !has(q[k]))) return;
  // ירידה בחוב שלא מוסברת בפירעון של החוב הקצר ולא נראית בסך ההתחייבויות: ברבעון תויג כנראה רק חלק מהחוב (נייט־סוויפט 2026)
  const drop = d0 - edDebtRaw(q); if (drop > 0.15 * d0 && drop > 1.1 * ((last.ltdCur || 0) + (last.std || 0)) && !(has(last.assets) && has(last.eq) && has(q.assets) && has(q.eq) && (last.assets - last.eq) - (q.assets - q.eq) >= 0.5 * drop)) return;
  const due0 = edDueOf(last), due = has(q.ltdCur) || has(q.std) ? edDueOf({ ltdCur: q.ltdCur, std: q.std }) : null;
  // בחברה מפסידה המזומן נמדד גם מול החוב שנפרע בשנה הקרובה, ולכן שניהם מאותו מאזן
  if (o.niTTM < 0 && pos(due0) && !has(due)) return;
  o.cash = r1((q.cash || 0) + (q.sti || 0)); o.debt = r1(edDebtRaw(q)); if (has(due) && has(o.debtDue)) o.debtDue = due;
  if (pos(q.curL) && has(q.curA)) o.curRatio = Math.round(q.curA / q.curL * 100) / 100;
  if (has(q.eq)) o._eq = q.eq - (pos(q.pref) ? q.pref : pos(last.pref) ? last.pref : 0);
  T1.bal = true; T1.lev = null; for (const k of ['cash', 'debt', 'debtDue']) if (o._est) o._est = o._est.filter(e => e[0] !== k);
}
// בנק השקעות או ברוקר (קוד ענף 6211) נבדק כמו בנק: החוב מממן ניירות ערך ולקוחות, ולכן נמדדים ההון והתשואה עליו.
// לא מנהלי נכסים שרשומים באותו קוד. אל־פי־אל רשומה בקוד אחר ונשארת עם בדיקת החוב: החוב שלה מימן רכישות, ואת הלקוחות מממנים כספי הלקוחות
const NOT_BROKER = ['BLK', 'SEIC'], brokerCo = (sic, t) => sic === 6211 && !NOT_BROKER.includes(t);
function mergeEdgar(o, ed) {
  if (Array.isArray(ed.rep) && ed.rep.length) o._rep = repJoin(ed.rep, o._rep);
  const ys = splitAdjust(edYears(ed)).slice(-10);
  if (!ys.length) return false;
  const yOf = y => effY(y.end, parseInt(y.end, 10));
  if (o.method === 'pe' && brokerCo(ed.sic, ed.t)) o.method = 'bank';
  // בלי הוצאות השקעה בדוח התזרים החופשי לא ידוע, ולא שווה לתזרים מפעילות
  const fcfOf = y => has(y.ocf) && has(y.capex) ? y.ocf - y.capex : null;
  // חוב לטווח ארוך כולל החלק השוטף כשהוא מדווח כסכום אחד, ואחרת שני החלקים
  // כמו בבדיקה לאחור: הסעיף הכולל, אבל לא פחות מסכום החלקים, ובלי לספור חוב קצר פעמיים
  const debtOf = edDebtOf;
  const cashOf = y => (has(y.cash) ? y.cash : 0) + (has(y.sti) ? y.sti : 0);
  o._mH = ys.filter(y => pos(y.rev) && has(y.ni)).map(y => [y.ni, y.rev]);
  const fh = ys.slice(-5).map(y => ({ y: yOf(y), fcf: fcfOf(y), ocf: has(y.ocf) ? y.ocf : null, ni: has(y.niC) ? y.niC : y.ni })).filter(r => has(r.fcf) && has(r.ni));
  if (fh.length >= 2 || !o._fcfH) o._fcfH = fh;
  const last = ys[ys.length - 1];
  { const q = ed.q, L = [q && has(q.ni) && { ni: last.ni !== last.niR ? q.niA : q.ni, oo: q.oo }, { ni: last.ni, oo: last.oo }].filter(x => x && has(x.ni)); if (L.some(x => x.oo)) o._oo = L; if (ys.some(y => y.oo)) o._ooY = ys.filter(y => has(y.ni)).map(y => ({ y: yOf(y), ni: y.ni, ...(y.oo ? { oo: y.oo } : {}) })); }
  // תזרים, תגמול ומאזן מהדוחות רק מאותה שנת כספים כמו הרווח וההכנסות, כדי לא לערבב שנים
  // בדף בקלוד התאריך מגיע מהשנה האחרונה שהחיפוש מצא (_fyHint)
  const fyD = o._fyEndDate || o._fyHint, sameFy = fyD ? Math.abs(Date.parse(fyD) - Date.parse(last.end)) <= 10 * 864e5 : !has(o._fyHintY) || o._fyHintY <= yOf(last);
  // בחיפוש של Claude אין ספק: משווים את השנה האחרונה שנמצאה לדוח השנתי במאגר
  if (!o._edT && o._histRef && !o._fyEndDate) { const h = o._histRef.find(x => x.y === yOf(last)); if (h && sameFy) ttmEd(o, ed, { rev: h.rev, ni: h.ni, fcf: o.fcfTTM, sbc: o.sbcTTM, dna: o._dna }); }
  ownTTM(o, ys, yOf);
  if (typeof ed.sic === 'number') o._sic = ed.sic;
  const badProvFcf = fcfGeOcf(o.fcfTTM, o._ocf, isFin(o, o._sic ?? null));
  if ((!has(o.fcfTTM) || badProvFcf) && has(fcfOf(last)) && !fcfGeOcf(fcfOf(last), last.ocf, isFin(o, o._sic ?? null)) && sameFy) { o.fcfTTM = fcfOf(last); o._ocf = last.ocf; if (has(last.dna)) o._dna = last.dna; if (badProvFcf) noteEst(o, 'fcfTTM', `מהדוח השנתי (${last.end}) במאגר של רשות ניירות הערך, כי אצל הספק התזרים החופשי היה שווה או גדול מהתזרים מפעילות`); else if (o._cfOld) noteEst(o, 'fcfTTM', `מהדוח השנתי (${last.end}) במאגר של רשות ניירות הערך, כי אצל הספק התזרים עוד של ${o._cfOld}`); }
  if (!has(o.sbcTTM) && has(last.sbc) && sameFy) o.sbcTTM = last.sbc;
  // חוב שנפרע בשנה הקרובה: ראו edDueOf. בלי נתון כזה הוא נשאר לא ידוע ולא אפס
  if (!has(o.debtDue) && sameFy) { const v = edDueOf(last); if (has(v)) { o.debtDue = v; noteEst(o, 'debtDue', `מהדוח השנתי (${last.end}) במאגר של רשות ניירות הערך`); } else if (has(o.debt) && o.debt <= 0) o.debtDue = 0; }
  if (o._cfOld && sameFy && !has(o._dna) && has(last.dna)) o._dna = last.dna;
  if (o._balOld && sameFy) {
    if (!has(o.cash) && (has(last.cash) || has(last.sti))) { o.cash = cashOf(last); noteEst(o, 'cash', `מהדוח השנתי (${last.end}) במאגר, כי אצל הספק המאזן עוד של ${o._balOld}`); }
    if (!has(o.curRatio) && pos(last.curL) && has(last.curA)) o.curRatio = Math.round(last.curA / last.curL * 100) / 100;
  }
  // הספק מדווח לפעמים תגמול במניות אפס כשבדוח השנתי מאותו תאריך יש תגמול: לוקחים מהדוח
  else if (o.sbcTTM === 0 && pos(last.sbc) && o._fyEndDate && Math.abs(Date.parse(o._fyEndDate) - Date.parse(last.end)) <= 10 * 864e5) { o.sbcTTM = last.sbc; noteEst(o, 'sbcTTM', `מהדוח השנתי (${last.end}) במאגר של רשות ניירות הערך, כי אצל הספק התגמול במניות לאותו תאריך הוא אפס`); }
  if (!has(o._dna) && has(last.dna) && sameFy) o._dna = last.dna; // הפחת מחובר לרווח של 12 החודשים, ולכן רק מאותה שנה
  if (!has(o._eq) && has(last.eq)) o._eq = last.eq - (pos(last.pref) ? last.pref : 0);
  // בלי אף מושג חוב בדוח אבל עם הוצאות ריבית, החוב כנראה דווח במושג אחר, ואז אין תשואה על ההון לאותה שנה (ולא חוב אפס)
  // ריבית זניחה (עד 0.2% מההכנסות) לא מעידה על חוב חסר: חברה בלי חוב משלמת לפעמים ריבית קטנה על חכירות או מסגרות
  // החוב לא ידוע כשאין מושג חוב (או רק החלק השוטף) ויש הוצאות ריבית, או כשהריבית גבוהה מ־15% מהחוב שנמצא: כנראה נמצא רק חלק ממנו
  const debtUnk = edDebtUnk;
  const rhY = ys.slice(-5).map(y => { if (debtUnk(y, ys[ys.indexOf(y) - 1])) return { y: yOf(y), v: null }; const ic = (y.eq || 0) + debtOf(y) - cashOf(y); return { y: yOf(y), v: has(y.opInc) && ic > 0 ? y.opInc * 0.79 / ic : null }; });
  const rh = rhY.filter(r => has(r.v)).map(r => r.v);
  // התשואה על ההון מהדוחות מחליפה את זו של הספק רק כשהשנה האחרונה נמצאת בה. אחרת, כשלספק יש שנתיים לפחות, נשארת של הספק
  const edLast = rhY.length && has(rhY[rhY.length - 1].v);
  if ((edLast && rh.length >= 2) || !(o._roicH && o._roicH.length >= 2)) {
    o._roicH = rh; if (o._est) o._est = o._est.filter(e => e[0] !== 'roic');
    const used = rhY.filter(r => has(r.v)).map(r => r.y), nU = rhY.filter(r => !has(r.v)).length;
    if (used.length) noteEst(o, 'roic', `מהדוחות השנתיים במאגר, לפי השנים ${used.join(', ')}${nU ? `. ${nU === 1 ? 'שנה אחת לא נכנסה, כי חסר בה' : `${nU} שנים לא נכנסו, כי חסרים בהן`} חוב ידוע או רווח תפעולי` : ''}`);
  }
  const eh0 = ys.slice(-5).map(y => pos(y.eq) && has(y.ni) ? y.ni / y.eq : null).filter(has);
  if (eh0.length >= 2 || !(o._roeH && o._roeH.length >= 2)) o._roeH = eh0;
  // שנים רווחיות ברציפות: במאגר יש עד 16 שנים, יותר ממה שהספקים נותנים
  { let py = 0; for (let i = ys.length - 1; i >= 0; i--) { if (pos(ys[i].ni)) py++; else break; }
    // הספק נותן רק כמה שנים: במאגר יש יותר, ולכן ״כל השנים שיש בנתונים״ נמדד לפיו. שנה חדשה יותר אצל הספק עם הפסד לא נדרסת
    const provNewer = has(o.profitYears) && o._pyAvail != null && o.profitYears < o._pyAvail && has(o._histLastY) && o._histLastY > yOf(last);
    if (!provNewer && ys.length > (o._pyAvail || 0)) o._pyAvail = ys.length;
    if (py > (o.profitYears || 0) && !provNewer) { o.profitYears = py; noteEst(o, 'profitYears', `לפי ${ys.length} שנים בדוחות במאגר של רשות ניירות הערך`); } }
  if (!has(o.intCov) && pos(last.intExp) && has(last.opInc)) { o.intCov = r1(last.opInc / last.intExp); if (!sameFy) noteEst(o, 'intCov', `מהדוח השנתי האחרון במאגר (${last.end}), שקודם לשנה האחרונה שנמצאה`); }
  if (!has(o.curRatio) && pos(last.curL) && has(last.curA)) { o.curRatio = Math.round(last.curA / last.curL * 100) / 100; if (!sameFy) noteEst(o, 'curRatio', `מהדוח השנתי האחרון במאגר (${last.end}), שקודם לשנה האחרונה שנמצאה`); }
  // רווח למניה בעבר, מותאם לפיצולים. שנים שאי אפשר להתאים לא נכנסות
  const eh = []; for (let i = ys.length - 1; i >= 0 && has(ys[i].epsA); i--) eh.unshift({ y: yOf(ys[i]), eps: ys[i].epsA });
  if (eh.length >= 3) o._epsH = eh.slice(-6);
  // חוב ומזומן מהדוח השנתי האחרון, כשהספק או החיפוש לא נתנו
  const prevY = ys[ys.length - 2];
  // דוח שנתי בן יותר מ־470 יום (שנה ועוד ארבעה חודשים להגשה) ישן מדי בשביל חוב ומזומן של היום: אז הם לא ידועים
  const edOld = has(Date.parse(last.end)) && (Date.now() - Date.parse(last.end)) / 864e5 > 470;
  if (edOld && (!has(o.debt) || o._debtFromEd)) { if (o._debtFromEd) delete o.debt; noteEst(o, 'debtUnk', has(o.cash) ? `החוב לא ידוע: הספק לא החזיר חוב, והדוח השנתי האחרון במאגר של רשות ניירות הערך (${last.end}) ישן מדי` : `החוב והמזומן לא ידועים: הספק לא החזיר מאזן, והדוח השנתי האחרון במאגר של רשות ניירות הערך (${last.end}) ישן מדי`); }
  else if (!has(o.debt) && debtUnk(last, prevY)) noteEst(o, 'debtUnk', edBsNeeded(last, prevY) ? `החוב לא ידוע: טבלת המאזן בדוח השנתי האחרון (${last.end}) עוד לא נקראה. היא נקראת בעדכון היומי של הנתונים, שעובר על כל החברות בערך פעם בשבוע, ולכן בדרך כלל תוך שבוע מהגשת הדוח. עד אז בדיקת החוב לא חושבה` : edDebtTag(last) ? `החוב לא ידוע: בדוח השנתי האחרון (${last.end}) יש שורת חוב, אבל היא כנראה רק חלק מהחוב (הריבית גבוהה מדי בשבילה), ולכן בדיקת החוב לא חושבה, והתשואה על ההון לא חושבה עם החוב החלקי` : `החוב לא ידוע: בדוח השנתי האחרון (${last.end}) אין שורת חוב שאפשר לקרוא, ולכן בדיקת החוב לא חושבה, והתשואה על ההון לא חושבה עם חוב אפס`);
  if (!edOld && (!has(o.debt) || o._debtFromEd) && !debtUnk(last, prevY)) { o.debt = debtOf(last); noteEst(o, 'debt', edDebtTag(last) ? `מהדוח השנתי האחרון (${last.end}) במאגר של רשות ניירות הערך, ולא מהרבעון האחרון` : o.debt === 0 ? `בטבלת המאזן בדוח השנתי (${last.end}) אין שורת חוב` : `מטבלת המאזן בדוח השנתי (${last.end})${CIE_DEBT[ed.t] ? `. ${CIE_DEBT[ed.t]}` : ''}`); }
  // הספק משמיט לפעמים חלק מהחוב (למשל חוב שנפרע השנה). כשהדוח השנתי במאגר הוא מאותו תאריך כמו המאזן של הספק, ושם החוב גדול ביותר מ־10%, לוקחים את החוב מהדוח
  else if (has(o.debt) && o._fyEndDate && Math.abs(Date.parse(o._fyEndDate) - Date.parse(last.end)) <= 10 * 864e5 && edDebtTag(last) && !debtUnk(last, prevY) && debtOf(last) > o.debt * 1.1 && debtPick(last, edDebtRaw(last)).sup) {
    const was = o.debt; o.debt = debtOf(last); noteEst(o, 'debt', `מהדוח השנתי (${last.end}) במאגר של רשות ניירות הערך, כי אצל הספק החוב לאותו תאריך נמוך יותר (${Math.round(was).toLocaleString('en-US')} מיליון), כנראה בלי חלק ממנו`);
  }
  if (!edOld && !has(o.cash) && (has(last.cash) || has(last.sti))) { o.cash = cashOf(last); noteEst(o, 'cash', `מהדוח השנתי האחרון (${last.end}) במאגר של רשות ניירות הערך, ולא מהרבעון האחרון`); }
  if (!edOld) balEd(o, ed, last, prevY);
  // מכפיל בעבר: שווי הציבור (בלי בעלי עניין) חלקי הרווח בשנה של אותו תאריך. הערכה, כי אין במאגר מחירים
  if (!(o._peH && o._peH.filter(p => pos(p.pe)).length >= 3) && Array.isArray(ed.float)) {
    const ins = has(o.insiderPct) ? clamp(o.insiderPct / 100, 0, 0.6) : 0;
    o._peH = ed.float.map(f => {
      // השנה שבה נמדד השווי: שנת הכספים שמסתיימת עד שנה אחרי התאריך. שווי ישן יותר מהשנים שיש לא נכנס
      const yr = ys.find(y => y.end >= f.d && dayDiff(y.end, f.d) <= 366) || null; if (!yr || !pos(yr.ni)) return null;
      return { y: parseInt(f.d, 10), pe: f.v / (1 - ins) / yr.ni, approx: true };
    }).filter(Boolean);
  }
  o._edgar = { n: ys.length, from: yOf(ys[0]), to: yOf(last), upd: ed.upd };
  return true;
}
// שדות מחושבים מהסדרות: שולי רווח בעבר, תזרים מול רווח, תשואה על ההון, צמיחה למניה בעבר, מכפיל ביחס למדד
function extraSources(xi, rfR, indLine, viaSearch) {
  if (indLine) addSource({ label: 'ענף', shown: indLine });
  addSource({ label: 'ריבית', shown: rfR ? `תשואת אג״ח ארה״ב ל־10 שנים ${rfR.v}% (${rfR.src})` : `תשואת אג״ח ארה״ב ל־10 שנים לא ${viaSearch ? 'נמצאה בחיפוש' : 'התקבלה מהספק'}, אז נלקחה ברירת המחדל באתר: ${T.rfDef}%, 18.12.2026` });
  if (xi && xi.edgar) addSource({ label: 'היסטוריה', shown: `דוחות שנתיים מ־${xi.edgar.from} עד ${xi.edgar.to} מהמאגר של רשות ניירות הערך האמריקאית (SEC EDGAR), עודכן ${xi.edgar.upd}`, source: 'https://www.sec.gov/edgar/search/' });
  else if (viaSearch) addSource({ label: 'היסטוריה', shown: 'מהחיפוש ברשת (כ־5 שנים). לחברה הזו אין דוחות במאגר של רשות ניירות הערך האמריקאית, או שהם לא נטענו' });
  else addSource({ label: 'היסטוריה', shown: 'אין עדיין דוחות מהמאגר של רשות ניירות הערך האמריקאית לחברה הזו, אז ההיסטוריה מהספק בלבד (כ־5 שנים)' });
  if (xi && xi.hist) addSource({ label: 'מכפיל בעבר', shown: `לפי ${xi.hist.n} שנים, ${xi.hist.from} עד ${xi.hist.to}${xi.hist.approx ? '. הערכה לפי שווי המניות שבידי הציבור בדוחות, כי אין במאגר מחירים' : ''}. מכפיל המדד בכל שנה: דמודרן, לפי נתוני S&P` });
}
function finishExtra(o, hist) {
  CFWARN = [];
  // שולי הרווח בעבר: סך הרווח חלקי סך ההכנסות, כדי ששנה עם הכנסות זעירות לא תשלוט בממוצע
  const mH = o._mH && o._mH.length >= 3 ? o._mH : (hist || []).filter(h => pos(h.rev) && has(h.ni)).map(h => [h.ni, h.rev]);
  if (mH.length >= 3) o.marginAvg = r1(mH.reduce((s, v) => s + v[0], 0) / mH.reduce((s, v) => s + v[1], 0) * 100);
  // בחברה לא פיננסית, שנה שבה התזרים החופשי שווה או גדול מהתזרים מפעילות (כנראה חסרות הוצאות השקעה): לא נספרת ביחס, ונכתבת בדיקת סבירות
  const fin = isFin(o, o._sic ?? null);
  const fbad = (o._fcfH || []).filter(r => fcfGeOcf(r.fcf, r.ocf, fin));
  for (const r of fbad) { const gt = r.fcf > r.ocf * 1.005; CFWARN.push(`התזרים החופשי (${mil(r.fcf)}) ${gt ? 'גדול מהתזרים מפעילות' : 'שווה לתזרים מפעילות'} (${mil(r.ocf)})${r.y ? ` בשנת ${r.y}` : ''}. ${gt ? 'זה לא אפשרי כשיש השקעות' : 'כנראה הוצאות ההשקעה לא נקלטו'}, ולכן השנה הזו לא נספרת ביחס התזרים לרווח.`); }
  // בחברה לא פיננסית: כשהספק החזיר תזרים חופשי ששווה לתזרים מפעילות (למשל CapEx=0) וגם ב־EDGAR אין הוצאות השקעה — התזרים החופשי לא נכנס לשדה או לשווי לפי תזרים
  if (!fin && pos(o._fcfDropOcf) && !has(o.fcfTTM)) CFWARN.push(`התזרים החופשי בשנה האחרונה אצל הספק שווה לתזרים מפעילות (${mil(o._fcfDropOcf)}). כנראה הוצאות ההשקעה לא נקלטו, ולכן התזרים החופשי נשאר לא ידוע ואין חישוב צמיחה מהתזרים.`);
  else if (!fin && has(o.fcfTTM) && pos(o._ocf) && o.fcfTTM >= o._ocf * 0.999 && o.fcfTTM <= o._ocf * 1.005) { CFWARN.push(`התזרים החופשי בשנה האחרונה (${mil(o.fcfTTM)}) שווה לתזרים מפעילות (${mil(o._ocf)}). כנראה הוצאות ההשקעה לא נקלטו, ולכן התזרים החופשי נשאר לא ידוע ואין חישוב צמיחה מהתזרים.`); delete o.fcfTTM; }
  const fh = (o._fcfH || []).filter(r => has(r.fcf) && has(r.ni) && !fbad.includes(r));
  if (fh.length >= 2) { const sn = fh.reduce((s, r) => s + r.ni, 0), sf = fh.reduce((s, r) => s + r.fcf, 0); if (sn > 0) o.fcfConv = Math.round(sf / sn * 100); }
  // רווח שמגובה בתזרים מפעילות, בשלוש השנים האחרונות
  const oh = (o._fcfH || []).filter(r => has(r.ocf) && has(r.ni)).sort((x, y) => (y.y || 0) - (x.y || 0)).slice(0, 3);
  if (oh.length >= 2 && !has(o.ocfConv)) { const sn = oh.reduce((s, r) => s + r.ni, 0), so = oh.reduce((s, r) => s + r.ocf, 0); if (sn > 0) o.ocfConv = Math.round(so / sn * 100); }
  // רווח צפוי מתחזית הרווח למניה, כשנמצא רק הרווח למניה
  for (const i of [1, 2, 3]) if (!has(o['ni' + i]) && has(o['eps' + i]) && pos(o.shares)) { o['ni' + i] = Math.round(o['eps' + i] * o.shares); noteEst(o, 'ni' + i, 'רווח צפוי חושב מתחזית הרווח למניה כפול מספר המניות היום'); }
  if (o._roicH && o._roicH.length >= 2) o.roic = r1(median(o._roicH) * 100);
  if (o._roeH && o._roeH.length >= 2) o.roe = r1(median(o._roeH) * 100);
  if (pos(o._eq) && pos(o.shares)) o.bvps = Math.round(o._eq / o.shares * 100) / 100;
  if (has(o.niTTM) && pos(o._dna) && pos(o.shares)) o.ffoPS = Math.round((o.niTTM + o._dna) / o.shares * 100) / 100;
  // צמיחה בעבר ברווח למניה: מהרווח למניה בדוחות, ואם אין, מהרווח הנקי
  const ser = o._epsH && o._epsH.length >= 3 ? o._epsH.map(r => ({ y: r.y, v: r.eps })) : (hist || []).map(h => ({ y: h.y, v: h.ni }));
  const pv = ser.filter(r => pos(r.v)).sort((a, b) => a.y - b.y);
  if (pv.length >= 2 && pv[pv.length - 1].y > pv[0].y) o.histG = r1((Math.pow(pv[pv.length - 1].v / pv[0].v, 1 / (pv[pv.length - 1].y - pv[0].y)) - 1) * 100);
  // מכפיל ביחס למדד, רק בשנים רווחיות ובטווח סביר, וכשהמכפיל האחרון לא רחוק מהמכפיל היום (הגנה מפני בסיס שגוי)
  const peNow = pos(o.price) && pos(o.shares) && pos(o.niTTM) ? o.price * o.shares / o.niTTM : null;
  let pts = (o._peH || []).filter(p => pos(p.pe) && p.pe >= 4 && p.pe <= 100 && spPE(p.y));
  if (pts.length && peNow) { const lastP = pts.slice().sort((a, b) => b.y - a.y)[0].pe; if (lastP / peNow > 3 || peNow / lastP > 3) pts = []; }
  if (pts.length >= 2) { o.histRel = Math.round(clamp(median(pts.map(p => p.pe / spPE(p.y))), 0.4, 3) * 100) / 100; o._histInfo = { n: pts.length, from: Math.min(...pts.map(p => p.y)), to: Math.max(...pts.map(p => p.y)), approx: pts.some(p => p.approx) }; }
  // התזרים מפעילות נשמר גם בלי פחת, כדי שבדיקת התקינות FCF >= OCF תפעל תמיד. הפחת נשמר כששניהם קיימים לטווח תקרת ההשקעות
  { const ocf = has(o._ocf) ? o._ocf : o.ocfTTM; delete o.ocfTTM; delete o.dnaTTM;
    if (has(o.fcfTTM) && pos(ocf)) { o.ocfTTM = ocf; if (pos(o._dna)) o.dnaTTM = o._dna; } }
  delete o._ocf;
  const info = { edgar: o._edgar || null, hist: o._histInfo || null };
  for (const k of Object.keys(o)) if (['_mH', '_fcfH', '_roicH', '_roeH', '_epsH', '_peH', '_eq', '_dna', '_edgar', '_histInfo', '_fcfDropOcf'].includes(k)) delete o[k];
  return info;
}
async function fetchFMP(t, key, ed) {
  const u = (ep, extra = '') => `https://financialmodelingprep.com/stable/${ep}?symbol=${encodeURIComponent(t)}${extra}&apikey=${encodeURIComponent(key)}`;
  const q = (ep, extra) => getJSON(u(ep, extra));
  const soft = (ep, extra) => q(ep, extra).catch(() => null); // נקודה בתשלום או שגיאה לא עוצרת את הניתוח
  const core = await Promise.allSettled([q('profile'), q('income-statement'), q('balance-sheet-statement')]);
  const bad = core.find(r => r.status === 'rejected');
  // כשהדוחות חסומים, פרטי החברה מהפרופיל עדיין שימושיים לספק השני
  if (bad) { const e = bad.reason; if (core[0].status === 'fulfilled' && e) e.profile = (core[0].value || [])[0] || null; throw e; }
  const [prof, inc, bal] = core.map(r => r.value);
  const p = (prof || [])[0] || {}, b = (bal || [])[0] || {};
  const rows = Array.isArray(inc) ? inc : [];
  if (!p.price && !(rows[0] || {}).revenue) throw new Error('לא נמצאו נתונים לטיקר הזה');
  const o = {
    _cur: String((rows[0] || {}).reportedCurrency || '').toUpperCase(), _fyEndDate: String((rows[0] || {}).date || ''),
    _sector: p.sector || '', _industry: p.industry || '',
    biotech: /biotech/i.test(p.industry || '') ? 'yes' : 'no',
    _hist: rows.slice(0, 5).reverse().map(r => ({ y: fy(r), rev: M(r.revenue), ni: M(r.netIncome) })),
    name: p.companyName || t, price: num(p.price), marketCap: M(p.marketCap),
    country: ctryOf(p.country),
    cash: M(b.cashAndShortTermInvestments ?? b.cashAndCashEquivalents), debt: M(provDebt(b)),
    ...fromAnnual(rows, 'revenue', 'netIncome')
  };
  if (pos(o.marketCap) && pos(o.price)) o.shares = o.marketCap / o.price;
  o._ordSh = M((rows[0] || {}).weightedAverageShsOutDil);
  const bals = Array.isArray(bal) ? bal : [];
  // דוח שנתי של הספק שמפגר אחרי דוח הרווח (למשל רווח של 2026 ותזרים או מאזן של 2025): לא מערבבים שנים.
  // מאזן של אותה שנה מחפשים לפי התאריך, ולא לפי המקום ברשימה
  const lagOf = d2 => !!(o._fyEndDate && d2 && Date.parse(o._fyEndDate) - Date.parse(d2) > 40 * 864e5);
  // בלי תאריכים בדוחות: לפי המקום ברשימה, כמו קודם
  const balOf = (r, i) => r && isFinite(Date.parse(r.date)) && bals.some(bb => bb && isFinite(Date.parse(bb.date))) ? bals.find(bb => bb && Math.abs(Date.parse(bb.date) - Date.parse(r.date)) <= 40 * 864e5) : bals[i];
  if (lagOf(b.date)) { o._balOld = String(b.date).slice(0, 10); for (const k of ['cash', 'debt']) delete o[k]; }
  o._facts = {
    opInc: M((rows[0] || {}).operatingIncome), niA: M((rows[0] || {}).netIncome),
    revs: rows.slice(0, 5).map(r => M(r.revenue)), nis: rows.slice(0, 5).map(r => M(r.netIncome)),
    gw0: M(b.goodwill), gw2: bals[2] ? M(bals[2].goodwill) : null, gwY: bals[2] ? fy(bals[2]) : null,
    assets: M(b.totalAssets), equity: M(b.totalStockholdersEquity),
    divPS: num(p.lastDividend), industry: p.industry || ''
  };
  const dil = dilutionFrom(rows.map(r => ({ r, sh: num(r.weightedAverageShsOutDil) })));
  if (dil != null) { o.dilution = dil; o._dil1 = dilution1(rows.map(r => ({ r, sh: num(r.weightedAverageShsOutDil) }))); noteEst(o, 'dilution', 'לפי מספר המניות בדוחות השנתיים'); }
  const [est, flt, qi, gc, pt, cf, ra] = await Promise.all([soft('analyst-estimates', '&period=annual'), soft('shares-float'), soft('income-statement', '&period=quarter&limit=8'), soft('grades-consensus'), soft('price-target-consensus'), soft('cash-flow-statement'), soft('ratios')]);
  { const inc = core[1].status === 'fulfilled' && Array.isArray(core[1].value) ? core[1].value : [], f = (r, k) => [String(r.date || '').slice(0, 10), k, String(r.filingDate || r.fillingDate || '').slice(0, 10)]; o._rep = repJoin([...inc.slice(0, 2).map(r => f(r, 'K')), ...(Array.isArray(qi) ? qi : []).map(r => f(r, r.period === 'Q4' ? 'K' : 'Q'))]); }
  // תזרים, תגמול במניות, תשואה על ההון, כיסוי ריבית ונזילות מהדוחות השנתיים
  const cfs = Array.isArray(cf) ? cf : [];
  const fmpIr = indFind(o._industry), fmpFin = (fmpIr && (fmpIr.sec === 'financials' || methodOf(fmpIr) !== 'pe')) || ['financials', 'realestate'].includes(secCode(o._sector, o._industry, false));
  // בחברה לא פיננסית, כשאצל הספק הוצאות ההשקעה חסרות או אפס והתזרים החופשי שווה לתזרים מפעילות — התזרים החופשי לא ידוע
  const fcfOf = c => {
    const ocf = num(c.operatingCashFlow), cx = num(c.capitalExpenditure), f = num(c.freeCashFlow);
    const v = f ?? (has(ocf) && has(cx) ? ocf + cx : null);
    if (!fmpFin && has(v) && pos(ocf) && v >= ocf * 0.999 && v <= ocf * 1.005 && (cx == null || cx === 0)) return null;
    return v;
  };
  if (cfs.length) {
    if (lagOf(cfs[0].date)) o._cfOld = String(cfs[0].date).slice(0, 10);
    else {
      const f0 = fcfOf(cfs[0]), ocf0 = num(cfs[0].operatingCashFlow), cx0 = num(cfs[0].capitalExpenditure), raw0 = num(cfs[0].freeCashFlow) ?? (has(ocf0) && has(cx0) ? ocf0 + cx0 : null);
      if (f0 == null && has(raw0) && pos(ocf0)) o._fcfDropOcf = M(ocf0);
      o.fcfTTM = M(f0); o._ocf = M(cfs[0].operatingCashFlow); o.sbcTTM = M(cfs[0].stockBasedCompensation); o._dna = M(cfs[0].depreciationAndAmortization); o._fcfNi = M(cfs[0].netIncome);
    }
    o._fcfH = cfs.slice(0, 5).map(c => ({ y: fy(c), fcf: M(fcfOf(c)), ocf: M(c.operatingCashFlow), ni: M(c.netIncome) }));
  }
  if (Array.isArray(ra)) o._peH = ra.slice(0, 6).map(r => ({ y: fy(r), pe: num(r.priceToEarningsRatio ?? r.peRatio) }));
  // הון של בעלי המניות הרגילות: בלי מניות בכורה, שלא שייכות להם (חשוב בבנקים)
  o._eq = !o._balOld && M(b.totalStockholdersEquity) != null ? M(num(b.totalStockholdersEquity) - (pos(num(b.preferredStock)) ? num(b.preferredStock) : 0)) : null;
  const i0 = rows[0] || {};
  if (pos(num(i0.interestExpense)) && has(num(i0.operatingIncome))) o.intCov = r1(num(i0.operatingIncome) / num(i0.interestExpense));
  if (!o._balOld && pos(num(b.totalCurrentLiabilities)) && has(num(b.totalCurrentAssets))) o.curRatio = Math.round(num(b.totalCurrentAssets) / num(b.totalCurrentLiabilities) * 100) / 100;
  o._roicY = rows.slice(0, 5).map((r, i) => ({ y: fy(r), v: (() => { const bb = balOf(r, i); if (!bb || num(bb.totalDebt) == null) return null; const ic = (num(bb.totalStockholdersEquity) || 0) + (num(provDebt(bb)) || 0) - (num(bb.cashAndShortTermInvestments ?? bb.cashAndCashEquivalents) || 0); return has(num(r.operatingIncome)) && ic > 0 ? num(r.operatingIncome) * 0.79 / ic : null; })() })).reverse();
  o._roicH = o._roicY.filter(r => has(r.v)).map(r => r.v); roicNote(o, 'הספק');
  o._roeH = rows.slice(0, 5).map((r, i) => { const bb = balOf(r, i); return bb && pos(num(bb.totalStockholdersEquity)) && has(num(r.netIncome)) ? num(r.netIncome) / num(bb.totalStockholdersEquity) : null; }).filter(has);
  o._epsH = rows.slice(0, 6).map(r => ({ y: fy(r), eps: num(r.epsDiluted ?? r.epsdiluted) })).filter(r => has(r.eps));
  const g = Array.isArray(gc) ? gc[0] : gc, p2 = Array.isArray(pt) ? pt[0] : pt;
  o._analyst = normAnalyst({ sb: g && g.strongBuy, b: g && g.buy, h: g && g.hold, s: g && g.sell, ss: g && g.strongSell, cons: g && g.consensus,
    target: p2 && (p2.targetConsensus ?? p2.targetMedian), low: p2 && p2.targetLow, high: p2 && p2.targetHigh, srcName: 'Financial Modeling Prep' });
  const ref = { end: o._fyEndDate, rev: o.revTTM, ni: o.niTTM, fcf: o.fcfTTM, sbc: o.sbcTTM, dna: o._dna }; ttmFrom(qi, 'revenue', 'netIncome', o); if (o._ttm) o._ttmProv = true;
  if ((!o._cur || o._cur === 'USD') && !o._cfOld) ttmEd(o, ed, ref);
  if (Array.isArray(qi)) o._facts.qRev = qi.slice(0, 8).map(r => M(r.revenue));
  if (Array.isArray(est)) applyEstimates(o, est.map(e => ({ year: effY(e.date, null), date: String(e.date || '').slice(0, 10), rev: M(e.revenueAvg), ni: M(e.netIncomeAvg), eps: num(e.epsAvg) })), o.revTTM, rows[0] ? fy(rows[0]) : Y, actualsOf(o, rows, 'netIncome'), rows[0] ? M(rows[0].revenue) : null);
  const f = Array.isArray(flt) ? flt[0] : flt;
  if (f) {
    const ff = num(f.freeFloat), fs = num(f.floatShares), os = num(f.outstandingShares);
    const ins = has(ff) && ff > 0 && ff <= 100 ? 100 - ff : pos(fs) && pos(os) && fs <= os ? (1 - fs / os) * 100 : null;
    if (ins != null) { o.insiderPct = r1(ins); noteEst(o, 'insiderPct', 'לפי המניות שאינן בתנועה חופשית, כולל בעלי מניות גדולים שאינם מנהלים'); }
  }
  return o;
}
let AV_GAP = 1100, AV_LAST = 0;
const nap = ms => new Promise(r => setTimeout(r, ms));
// כל בקשה ל־Alpha Vantage, כולל החיפוש, עוברת כאן: רווח של כשנייה מהבקשה הקודמת, וניסיון חוזר אחד כשהספק מבקש להאט
async function avGet(u, again = true) {
  const sig = CTRL && CTRL.signal;
  const w = AV_LAST + AV_GAP - Date.now(); if (w > 0) await nap(w);
  if (sig && sig.aborted) { const e = new Error('נעצר'); e.name = 'AbortError'; throw e; }
  AV_LAST = Date.now();
  try { return await getJSON(u); }
  catch (e) { if (again && e && e.status === 429 && /second|minute|burst|sparingly|spreading/i.test(e.message)) { await nap(AV_GAP * 2); return avGet(u, false); } throw e; }
}
async function fetchAV(t, key, base, ed) {
  const url = fn => `https://www.alphavantage.co/query?function=${fn}&symbol=${encodeURIComponent(t)}&apikey=${encodeURIComponent(key)}`;
  const miss = [];
  // need: בלי הקריאה הזו אין ניתוח. כל השאר מדולגות כשהן בתשלום, וממשיכים בלעדיהן
  const call = async (fn, need) => {
    try { const j = await avGet(url(fn)); return j && typeof j === 'object' && Object.keys(j).length ? j : null; }
    catch (e) {
      if (e) e.fn = fn;
      const daily = e && e.status === 429 && !/second|minute|burst|sparingly|spreading/i.test(e.message);
      if (need || daily || (e && e.status === 401)) throw e;
      if (e && e.status === 402) miss.push(fn);
      return null;
    }
  };
  const softQ = fn => call(fn, false);
  const P = base || {};
  // לחברה אמריקאית שיש לה דוחות במאגר של רשות ניירות הערך: הדוחות השנתיים נלקחים משם, וחוסכים 3 בקשות מהמכסה היומית
  // מספר המניות מותאם לפיצולים (shA במיליונים), כדי שפיצול לא ייראה כהנפקה
  const eys = ed && Array.isArray(ed.years) ? splitAdjust(edYears(ed)).filter(y => has(y.rev) && has(y.ni)).reverse() : [];
  const fresh = eys.length >= 2 && Date.now() - Date.parse(eys[0].end) < 470 * 864e5;
  const u = v => has(v) ? v * 1e6 : undefined;
  // חוב ומזומן רק כשהם מדווחים. בלי אף אחד מהמושגים הערך חסר, ולא אפס
  // אותו חישוב חוב כמו בשאר האפליקציה, וחוב שכנראה נמצא רק בחלקו נשאר חסר
  const edDebt = y => { const p = eys[eys.indexOf(y) + 1]; return edDebtUnk(y, p) ? null : edDebtOf(y); };
  const edCash = y => !(has(y.cash) || has(y.sti)) ? null : (y.cash || 0) + (y.sti || 0);
  const ov = (await call('OVERVIEW', false)) || {};
  const inc = fresh ? { annualReports: eys.slice(0, 5).map(y => ({ fiscalDateEnding: y.end, reportedCurrency: 'USD', totalRevenue: u(y.rev), netIncome: u(y.ni), operatingIncome: u(y.opInc), interestExpense: u(y.intExp) })), quarterlyReports: [] } : await call('INCOME_STATEMENT', true);
  const gq = await softQ('GLOBAL_QUOTE');
  const bal = fresh ? { annualReports: eys.slice(0, 5).map(y => ({ fiscalDateEnding: y.end, shortLongTermDebtTotal: u(edDebt(y)), cashAndShortTermInvestments: u(edCash(y)), commonStockSharesOutstanding: pos(y.shA) ? y.shA * 1e6 : undefined, totalShareholderEquity: u(y.eq), totalCurrentAssets: u(y.curA), totalCurrentLiabilities: u(y.curL) })) } : await softQ('BALANCE_SHEET');
  const mcap0 = num(ov.MarketCapitalization) ?? num(P.marketCap), sh0 = num(ov.SharesOutstanding);
  let price = num(((gq || {})['Global Quote'] || {})['05. price']);
  if (!pos(price) && pos(num(P.price))) price = num(P.price);
  if (!pos(price) && pos(mcap0) && pos(sh0)) price = r1(mcap0 / sh0 * 100) / 100;
  const i = (inc && inc.annualReports) || [], bs = (bal && bal.annualReports) || [], b = bs[0] || {}, qi = (inc && inc.quarterlyReports) || [];
  if (!price && !i.length) { const e = new Error('לא נמצאו נתונים לטיקר הזה'); e.noData = true; throw e; }
  // חוב שלא דווח נשאר חסר ולא אפס, אחרת חברה עם חוב עוברת את בדיקת החוב
  const debt = num(b.shortLongTermDebtTotal) != null ? M(b.shortLongTermDebtTotal)
    : num(b.longTermDebt) != null || num(b.shortTermDebt) != null ? M((num(b.longTermDebt) || 0) + (num(b.shortTermDebt) || 0)) : null;
  const cashSt = num(b.cashAndShortTermInvestments);
  const o = {
    _cur: String((i[0] || {}).reportedCurrency || '').toUpperCase(), _fyEndDate: String((i[0] || {}).fiscalDateEnding || ''),
    _sector: ov.Sector || P.sector || '', _industry: ov.Industry || P.industry || '', _secAV: !!ov.Sector, _avMiss: miss, _debtFromEd: fresh, _fromFmp: !ov.Name && !!P.companyName,
    biotech: /biotech|biological products/i.test(ov.Industry || P.industry || '') ? 'yes' : 'no',
    _hist: i.slice(0, 5).reverse().map(r => ({ y: fy(r), rev: M(r.totalRevenue), ni: M(r.netIncome) })),
    name: ov.Name || P.companyName || t, price, shares: pos(sh0) ? M(sh0) : pos(mcap0) && pos(price) ? M(mcap0 / price) : null, marketCap: M(mcap0),
    country: ov.Country ? ctryOf(null, ov.Country) : P.country ? ctryOf(P.country) : 'us',
    cash: cashSt != null ? M(cashSt) : M(b.cashAndCashEquivalentsAtCarryingValue), debt,
    ...fromAnnual(i, 'totalRevenue', 'netIncome')
  };
  ttmFrom(qi, 'totalRevenue', 'netIncome', o);
  o._ordSh = M(b.commonStockSharesOutstanding);
  o._analyst = normAnalyst({ sb: ov.AnalystRatingStrongBuy, b: ov.AnalystRatingBuy, h: ov.AnalystRatingHold, s: ov.AnalystRatingSell, ss: ov.AnalystRatingStrongSell, target: ov.AnalystTargetPrice, srcName: 'Alpha Vantage' });
  o._facts = {
    opInc: M((i[0] || {}).operatingIncome), niA: M((i[0] || {}).netIncome),
    revs: i.slice(0, 5).map(r => M(r.totalRevenue)), nis: i.slice(0, 5).map(r => M(r.netIncome)),
    gw0: M(b.goodwill), gw2: bs[2] ? M(bs[2].goodwill) : null, gwY: bs[2] ? fy(bs[2]) : null,
    assets: M(b.totalAssets), equity: M(b.totalShareholderEquity),
    divPS: num(ov.DividendPerShare) ?? num(P.lastDividend), payout: num(ov.PayoutRatio), industry: ov.Industry || P.industry || '',
    qRev: qi.slice(0, 8).map(r => M(r.totalRevenue))
  };
  if (has(num(ov.PercentInsiders))) o.insiderPct = r1(num(ov.PercentInsiders));
  // תזרים מהדוחות השנתיים, ותשואה על ההון, כיסוי ריבית ונזילות מהדוחות שכבר נמשכו
  const cfa = fresh ? eys.slice(0, 5).map(y => ({ fiscalDateEnding: y.end, operatingCashflow: u(y.ocf), capitalExpenditures: u(y.capex), netIncome: u(y.niC), depreciationDepletionAndAmortization: u(y.dna) }))
    : ((await softQ('CASH_FLOW')) || {}).annualReports || [];
  if (fresh) noteEst(o, 'revTTM', `מהדוח השנתי האחרון במאגר של רשות ניירות הערך (${eys[0].end}), כדי לחסוך בקשות מ־Alpha Vantage. בלי דוחות רבעוניים`);
  const avIr = indFind(o._industry), avFin = (avIr && (avIr.sec === 'financials' || methodOf(avIr) !== 'pe')) || ['financials', 'realestate'].includes(secCode(o._sector, o._industry, !!o._secAV));
  // בלי הוצאות השקעה (או אפס בחברה לא פיננסית) התזרים החופשי לא ידוע, ולא שווה לתזרים מפעילות
  const fcfAV = c => {
    const ocf = num(c.operatingCashflow), cx = num(c.capitalExpenditures);
    if (!has(ocf) || !has(cx)) return null;
    if (!avFin && pos(ocf) && cx === 0) return null;
    return ocf - cx;
  };
  const lagAV = d2 => !!(o._fyEndDate && d2 && Date.parse(o._fyEndDate) - Date.parse(d2) > 40 * 864e5);
  if (cfa.length && lagAV(cfa[0].fiscalDateEnding)) o._cfOld = String(cfa[0].fiscalDateEnding).slice(0, 10);
  if (cfa.length) {
    if (!o._cfOld) {
      const f0 = fcfAV(cfa[0]), ocf0 = num(cfa[0].operatingCashflow), cx0 = num(cfa[0].capitalExpenditures);
      if (f0 == null && !avFin && pos(ocf0) && cx0 === 0) o._fcfDropOcf = M(ocf0);
      o.fcfTTM = M(f0); o._ocf = M(cfa[0].operatingCashflow); o._fcfNi = M(cfa[0].netIncome); o._dna = M(cfa[0].depreciationDepletionAndAmortization);
    }
    o._fcfH = cfa.slice(0, 5).map(c => ({ y: fy(c), fcf: M(fcfAV(c)), ocf: M(c.operatingCashflow), ni: M(c.netIncome) }));
  }
  { const ref = { end: o._fyEndDate, rev: o._ttm ? M((i[0] || {}).totalRevenue) : o.revTTM, ni: o._ttm ? M((i[0] || {}).netIncome) : o.niTTM, fcf: o.fcfTTM, sbc: o.sbcTTM, dna: o._dna }; if (o._ttm) o._ttmProv = true; if ((!o._cur || o._cur === 'USD') && !o._cfOld) ttmEd(o, ed, ref); }
  o._eq = M(b.totalShareholderEquity);
  if (pos(num((i[0] || {}).interestExpense)) && has(num((i[0] || {}).operatingIncome))) o.intCov = r1(num(i[0].operatingIncome) / num(i[0].interestExpense));
  if (pos(num(b.totalCurrentLiabilities)) && has(num(b.totalCurrentAssets))) o.curRatio = Math.round(num(b.totalCurrentAssets) / num(b.totalCurrentLiabilities) * 100) / 100;
  // שנה בלי חוב ידוע לא נכנסת לתשואה על ההון (ולא מחושבת עם חוב אפס)
  o._roicY = i.slice(0, 5).map((r, k) => ({ y: fy(r), v: (() => { const bb = bs[k]; if (!bb || num(bb.shortLongTermDebtTotal) == null) return null; const ic = (num(bb.totalShareholderEquity) || 0) + (num(bb.shortLongTermDebtTotal) || 0) - (num(bb.cashAndShortTermInvestments) || 0); return has(num(r.operatingIncome)) && ic > 0 ? num(r.operatingIncome) * 0.79 / ic : null; })() })).reverse();
  o._roicH = o._roicY.filter(r => has(r.v)).map(r => r.v); roicNote(o, fresh ? 'הדוחות השנתיים במאגר' : 'Alpha Vantage');
  o._roeH = i.slice(0, 5).map((r, k) => { const bb = bs[k]; return bb && pos(num(bb.totalShareholderEquity)) && has(num(r.netIncome)) ? num(r.netIncome) / num(bb.totalShareholderEquity) : null; }).filter(has);
  const dil = dilutionFrom(bs.map(r => ({ r, sh: num(r.commonStockSharesOutstanding) })));
  if (dil != null) { o.dilution = dil; o._dil1 = dilution1(bs.map(r => ({ r, sh: num(r.commonStockSharesOutstanding) }))); noteEst(o, 'dilution', 'לפי מספר המניות במאזנים השנתיים'); }
  try {
    const ee = await softQ('EARNINGS_ESTIMATES');
    const list = (ee && (ee.estimates || ee.annualEstimates)) || [];
    const ests = list.filter(e => /fiscal year/i.test(e.horizon || 'fiscal year')).map(e => {
      const eps = num(e.eps_estimate_average), rev = M(e.revenue_estimate_average);
      return { year: effY(e.date || e.fiscalDateEnding, null), date: String(e.date || e.fiscalDateEnding || '').slice(0, 10), eps, rev, ni: has(eps) && pos(o.shares) ? eps * o.shares : null };
    }).filter(e => e.year > 1990);
    // הרווח חושב מרווח למניה כפול מספר המניות של היום: בחברה זרה ההמרה מתאימה אותו למספר היחידות בארה״ב
    if (ests.some(e => has(e.ni))) o._niPerSh = o.shares;
    if (ests.length) {
      if (ests.some(e => has(e.ni))) noteEst(o, 'ni1', 'רווח צפוי חושב מתחזית הרווח למניה כפול מספר המניות היום');
      applyEstimates(o, ests, o.revTTM, i[0] ? fy(i[0]) : Y, actualsOf(o, i, 'netIncome'), i[0] ? M(i[0].totalRevenue) : null);
      // כשהשנה שכבר דווחה כבר לא ברשימת התחזיות, משווים את הרווח המתואם שדווח (כפי שהאנליסטים מודדים) לרווח שבדוחות
      if ((o._basisK == null || o._basisK === 'off') && !(o._cur && o._cur !== 'USD') && ests.some(e => pos(e.ni)) && pos(o.shares)) {
        const er = await softQ('EARNINGS');
        const adj = ((er && er.annualEarnings) || []).map(r => ({ date: String(r.fiscalDateEnding || '').slice(0, 10), ni: pos(num(r.reportedEPS)) ? num(r.reportedEPS) * o.shares : null }));
        if (adj.length) { const k2 = basisAdjust(o, adj, actualsOf(o, i, 'netIncome'), true); if (k2 != null || o._basisK == null) o._basisK = k2; }
      }
    }
  } catch (e) { /* תחזיות לא זמינות במסלול הזה */ }
  return o;
}

/* ---------- מנוע הניתוח ---------- */
function derive(d) {
  const mcap = d.marketCap ?? (pos(d.price) && pos(d.shares) ? d.price * d.shares : null);
  const shares = d.shares ?? (pos(mcap) && pos(d.price) ? mcap / d.price : null);
  const g = d.revGrowth3y ?? d.revGrowth;
  const f = [d.niTTM, d.ni1, d.ni2, d.ni3, d.ni4, d.ni5];
  const e = [null, d.eps1, d.eps2, d.eps3, d.eps4, d.eps5];
  let first = null;
  if (pos(d.niTTM) && !(d.niRest < 0) && !(has(d.ni1) && d.ni1 <= 0)) first = 0;
  else for (let i = 1; i <= 5; i++) if (pos(f[i]) || (!has(f[i]) && pos(e[i]))) { first = i; break; }
  let last = null; for (let i = 5; i >= 1; i--) if (pos(f[i]) || pos(e[i])) { last = i; break; }
  let need = d.niRest < 0 ? -d.niRest : 0, needKnown = true;
  const until = first == null ? 6 : first;
  // המזומן הוא מהדוח האחרון: כשהשנה הנוכחית עוד לא דווחה ואין הערכה להמשך השנה, ההפסד הצפוי שלה נספר
  if (!has(d.niRest) && NIF && has(NIF[fyL(0)]) && NIF[fyL(0)] < 0 && TTMY !== fyL(0) && !(HIST || []).some(h => h.y === fyL(0))) {
    // כשהמזומן הוא מסוף הרבעון האחרון, רק ההפסד של החלק שנשאר מהשנה
    const e = AUTO.on && AUTO.per && AUTO.per.ed, left = e && e.bal ? clamp((fyEnd(fyL(0), FISC.m) - Date.parse(e.end)) / (365.25 * DAY), 0, 1) : 1; need -= NIF[fyL(0)] * left; }
  for (let i = 1; i < until; i++) { if (!has(f[i])) { needKnown = false; continue; } if (f[i] < 0) need -= f[i]; }
  return { mcap, shares, g, f, e, first, last, need, needKnown };
}
// בסיס הצמיחה: תחזית קדימה, מגמת שלוש השנים האחרונות, ומרחק ההכנסות מהשיא
function growthBasis(d) {
  const fwd = has(d.revGrowth3y) ? d.revGrowth3y : has(d.revGrowth) ? d.revGrowth : null;
  const h = (HIST || []).filter(r => pos(r.rev) && isFinite(+r.y)).sort((a, b) => a.y - b.y);
  let hist = null, gap = null, peakY = null, from = null, to = null;
  if (h.length >= 2) {
    const b = h[h.length - 1], a = h[Math.max(0, h.length - 4)], n = b.y - a.y;
    if (n > 0) { hist = Math.round((Math.pow(b.rev / a.rev, 1 / n) - 1) * 1000) / 10; from = a.y; to = b.y; }
    const pk = h.reduce((m, r) => r.rev > m.rev ? r : m, h[0]);
    gap = Math.round((1 - b.rev / pk.rev) * 1000) / 10; peakY = pk.y;
  }
  return { fwd, hist, gap, peakY, from, to };
}
// חברת צמיחה רק כשהצמיחה נמשכת: גם בעבר וגם בתחזית, ולא חזרה מנקודת שפל
function growthType(d) {
  const G = growthBasis(d), T1 = T.growthClass, T2 = T.growthHist;
  if (G.fwd == null && G.hist == null) return { t: null, G };
  const f = v => Math.round(Math.abs(v)) + '%', fw = v => v < 0 ? `ירידה צפויה של ${f(v)} בשנה` : `צמיחה צפויה של ${f(v)} בשנה`;
  if (G.gap != null && G.gap > T.reboundGap && (G.fwd == null || G.fwd >= T1))
    return { t: 'value', G, why: `ההכנסות עדיין ${f(G.gap)} מתחת לשיא של ${G.peakY}, אז הצמיחה הצפויה היא התאוששות ולא צמיחה` };
  if (G.fwd != null && G.hist != null) {
    if (G.fwd >= T1 && G.hist >= T2) return { t: 'growth', G, why: `צמיחה צפויה של ${f(G.fwd)} בשנה, ו־${f(G.hist)} בשנה מ־${G.from} עד ${G.to}` };
    if (G.fwd >= T1) return { t: 'value', G, why: `התחזית היא ${f(G.fwd)} בשנה, אבל מ־${G.from} עד ${G.to} ההכנסות ${G.hist < 0 ? `ירדו ${f(G.hist)}` : `צמחו רק ${f(G.hist)}`} בשנה` };
    return { t: 'value', G, why: `${fw(G.fwd)}, מתחת ל־${T1}%` };
  }
  const v = G.fwd ?? G.hist;
  return { t: v >= T1 ? 'growth' : 'value', G, why: (v < 0 ? `ירידה בהכנסות של ${f(v)} בשנה` : `צמיחת הכנסות של ${f(v)} בשנה`) + (G.fwd == null ? ' בשנים האחרונות' : ', בלי היסטוריה לבדוק אם היא נמשכת') };
}
function classify(d, x) {
  if (d.productRevenue === 'no') { x.typeWhy = 'אין לה עדיין הכנסות ממוצר משלה'; return 'startup'; }
  const r = growthType(d); x.typeWhy = r.why || ''; x.gb = r.G;
  return r.t;
}
function riskLevel(type, q) {
  const L = ['נמוך', 'בינוני', 'גבוה'];
  let i = type === 'startup' ? 2 : type === 'growth' ? 1 : q.leader === 'yes' ? 0 : 1;
  if (q.competence === 'no') i = Math.min(2, i + 1);
  return L[i];
}
const HUR = { 'נמוך': 'erpLow', 'בינוני': 'erpMed', 'גבוה': 'erpHigh' };
const cagr = (r, n) => r <= -1 ? -1 : Math.pow(1 + r, 1 / n) - 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// מכפיל רווח של מדד S&P 500 בסוף כל שנה, לפי רווח 12 החודשים האחרונים (דמודרן, לפי נתוני S&P). משמש למכפיל ההיסטורי של חברה ביחס למדד
// לשנה שעוד לא נסגרה במדד לוקחים את השנה האחרונה שיש
const spPE = y => SP_PE[y] ?? (y > 2025 && y <= Y ? SP_PE[2025] : undefined);
const SP_PE = { 2013: 17.2, 2014: 18.22, 2015: 19.22, 2016: 20.57, 2017: 21.4, 2018: 16.9, 2019: 19.9, 2020: 26.88, 2021: 23.09, 2022: 17.49, 2023: 21.55, 2024: 24.17, 2025: 25.21 };
// תשואה נדרשת: אג״ח ממשלת ארה״ב ל־10 שנים ועוד פרמיה לפי רמת הסיכון
function hurdle(d, risk) {
  const ok = has(d.rf) && d.rf > 0.5 && d.rf < 15, rf = ok ? d.rf : T.rfDef, erp = T[HUR[risk]];
  return { rf, erp, h: (rf + erp) / 100, src: ok ? (AUTO.on && AUTO.rfSrc ? AUTO.rfSrc : 'לפי הנתון בעריכה') : 'ברירת המחדל באתר, 18.12.2026' };
}
// צמיחה צפויה ברווח למניה אחרי שנת היעד: משנת התחזית הראשונה עד האחרונה, אחרי גידול במספר המניות
function epsGrowth(d, x) {
  // תחזית רווח למניה כבר כוללת את הגידול במספר המניות, ולכן לא מורידים אותו שוב
  { let a = null, b = null; for (let i = 1; i <= 5; i++) if (pos(x.e[i])) { if (a == null) a = i; b = i; }
    if (a != null && b - a >= 1) return clamp(Math.pow(x.e[b] / x.e[a], 1 / (b - a)) - 1, -0.1, 0.4); }
  const f = x.f, dil = (d.dilution || 0) / 100;
  let a = null, b = null;
  for (let i = 1; i <= 5; i++) if (pos(f[i])) { if (a == null) a = i; b = i; }
  let g = null;
  if (a != null && b - a >= 1) g = Math.pow(f[b] / f[a], 1 / (b - a)) - 1;
  // שנת תחזית אחת: מהתחזית לשנה הנוכחית כשיש, ואחרת מהשנה האחרונה שדווחה, לפי מספר שנות הכספים ביניהן
  else if (b != null) {
    const nf0 = NIF && pos(NIF[fyL(0)]) ? NIF[fyL(0)] : null, baseY = TTMY || (HIST && HIST.length ? HIST[HIST.length - 1].y : fyL(0) - 1);
    if (pos(nf0) && baseY < fyL(0)) g = Math.pow(f[b] / nf0, 1 / b) - 1;
    else if (pos(f[0])) g = Math.pow(f[b] / f[0], 1 / Math.max(1, fyL(b) - baseY)) - 1;
  }
  if (g == null || !isFinite(g)) return null;
  return clamp((1 + g) / (1 + dil) - 1, -0.1, 0.4);
}
// המכפיל: שילוב של מכפיל הענף, המכפיל ההיסטורי של החברה ביחס למדד, והתאמה לקצב הצמיחה למניה
function multParts(d, x, type, q, cut) {
  let base = pos(d.sectorMult) ? d.sectorMult : type === 'startup' ? T.earlyMult : null;
  if (base == null) return null;
  // ענף מחזורי שהרווח שלו כבר הורד לממוצע: מכפיל הענף נמוך כי השוק כבר מתמחר את המחזור, ולכן לוקחים את מכפיל הסקטור ולא מורידים פעמיים
  // המעבר למכפיל הסקטור הדרגתי לפי גודל ההורדה (מלא בהורדה של 15%), ובלי שהשווי אחרי ההורדה יעלה על השווי בלעדיה
  const cycSwap = cut > 0 && pos(SECM) && SECM > base;
  if (cycSwap) base = r1(Math.min(base + (SECM - base) * Math.min(1, cut / 0.15), base / (1 - cut)));
  const fd = emerging(d) ? 1 - T.country / 100 : 1;
  // בלי תוספות על מאזן חזק או שוליים גבוהים: בבדיקה לאחור תוספת איכות לא שיפרה את הדירוג
  const prem = 1;
  const parts = [];
  parts.push({ k: 'ind', l: 'מכפיל הענף', wl: 'למכפיל הענף', m: base * prem * fd, w: T.wInd,
    why: `${cycSwap ? `${base}, בין מכפיל הענף המחזורי למכפיל הסקטור (${SECM}), כי הרווח כבר הורד לממוצע` : `${d.industry ? d.industry + ', ' : ''}${base}`}${fd < 1 ? `, פחות ${T.country}% לחברה משוק מתפתח` : ''}` });
  if (type !== 'startup' && pos(d.histRel)) {
    const rel = clamp(d.histRel, 0.4, 3);
    parts.push({ k: 'hist', l: 'המכפיל ההיסטורי של החברה', wl: 'למכפיל ההיסטורי', m: rel * T.mktPE, w: T.wHist, why: `בשנים האחרונות החברה נסחרה בממוצע פי ${Math.round(rel * 100) / 100} ממכפיל המדד, כפול מכפיל המדד היום (${T.mktPE})${emerging(d) ? '. בלי הנחה לשוק מתפתח, כי המחיר בעבר כבר כלל אותה' : ''}` });
  }
  const gps = type !== 'startup' ? epsGrowth(d, x) : null;
  if (gps != null) {
    // הצמיחה הצפויה בענף לפי הטבלה כוללת לפעמים התאוששות אחרי שנה חלשה, ולכן מוגבלת: עד 15%, ובענף מחזורי עד 10%
    const gi = clamp((has(d.indGrowth) ? d.indGrowth : 12) / 100, 0.03, d.cyc === 'yes' ? 0.10 : 0.15);
    let f = clamp(Math.pow((1 + gps) / (1 + gi), 3), 0.7, 1.4);
    // רווח שכבר הורד בגלל המחזור: ההורדה על צמיחה נמוכה מתבטלת בהדרגה לפי גודל ההורדה (מלא בהורדה של 15%), בלי קפיצה בהורדה קטנה
    const f0g = f, noPen = cut > 0 && f < 1; if (noPen) f = f + (1 - f) * Math.min(1, cut / 0.15);
    parts.push({ k: 'gro', l: 'התאמה לקצב הצמיחה', wl: 'להתאמה לצמיחה', m: base * prem * fd * f, w: T.wGro, why: `צמיחה צפויה ברווח למניה ${pct(gps)} בשנה מול ${pct(gi)} בענף, לפי שנות התחזית, בהשפעה של שלוש שנים: פי ${Math.round(f * 100) / 100}${noPen ? (f >= 0.999 ? ', בלי הורדה כי הרווח כבר הורד בגלל המחזור' : `, במקום פי ${Math.round(f0g * 100) / 100}, כי הרווח כבר הורד בגלל המחזור`) : ''}` });
  }
  let sw = 0, sl = 0; for (const p of parts) { if (!pos(p.m) || !(p.w > 0)) continue; sw += p.w; sl += p.w * Math.log(p.m); }
  let m = sw ? Math.exp(sl / sw) : base * prem * fd;
  const lo = Math.max(4, base * fd * 0.5), hi = Math.min(60, base * T.capX);
  const capped = m > hi ? 'hi' : m < lo ? 'lo' : null;
  m = clamp(m, lo, hi);
  // ההורדה המחזורית לא יכולה להעלות את השווי: המכפיל אחריה מוגבל כך שרווח מורד כפול מכפיל לא יעלה על הרווח בלי הורדה כפול המכפיל בלעדיה
  // בתרחיש הרע והטוב התקרה לפי המכפיל הנמוך או הגבוה בלי ההורדה, כדי שגם שם ההורדה לא תעלה את השווי ולא תחתוך את התרחיש הטוב
  let cap = null, capLo = null, capHi = null;
  if (cut > 0) { const nc = multParts(d, x, type, q, 0); if (nc && pos(nc.m)) { cap = nc.m / (1 - cut); if (m > cap) m = cap; const nm = nc.parts.filter(p => pos(p.m)).map(p => p.m); if (nm.length > 1) { const cl = v => clamp(v, Math.max(4, nc.base * nc.fd * 0.5), Math.min(60, nc.base * T.capX)); capLo = cl(Math.min(...nm)) / (1 - cut); capHi = cl(Math.max(...nm)) / (1 - cut); } } }
  return { base, fd, prem, parts, m: r1(m), capped, gps, cap, capLo, capHi };
}
// שיא מחזורי לפי הנתונים: שולי הרווח בשנת היעד מול הממוצע בשנים שעברו. מורידים חצי מהפער, עד תקרה
function cycCut(d, x, q, year) {
  // לפי הענף בטבלה. כשהענף לא זוהה, רק לפי תשובה ידנית בעריכה, כי תשובה משוערת על שנת שיא טועה הרבה
  const cyc = d.cyc === 'yes' || (d.cyc !== 'no' && d.cyc !== 'yes' && q.cyclical === 'no' && !AUTO.on);
  if (!cyc || year == null) return { cut: 0 };
  const avg = has(d.marginAvg) ? d.marginAvg / 100 : null;
  if (avg == null) return { cut: 0, why: 'הענף מחזורי, אבל אין נתונים על שולי הרווח בעבר, ולכן הרווח לא הורד' };
  const ni = x.f[year], yl = fyL(year), rev = year === 2 && pos(d.rev2) ? d.rev2 : REVF && pos(REVF[yl]) ? REVF[yl] : null;
  const cur = pos(rev) && has(ni) ? ni / rev : pos(d.revTTM) && has(d.niTTM) ? d.niTTM / d.revTTM : null;
  if (cur == null || cur <= avg || avg <= 0) return { cut: 0, why: cur == null ? null : `הענף מחזורי, אבל שולי הרווח הצפויים (${pct(cur)}) לא גבוהים מהממוצע בעבר (${pct(avg)}), ולכן הרווח לא הורד` };
  const cut = Math.min(T.cycCut / 100, 0.5 * (1 - avg / cur));
  return { cut, why: `הענף מחזורי: שולי הרווח הצפויים ${pct(cur)} מול ממוצע של ${pct(avg)} בעבר, ולכן הרווח הורד ב־${pct(cut)}, חצי מהפער` };
}
// שווי לפי תזרים מזומנים: התזרים החופשי פחות תגמול במניות, צומח עם תחזית הרווח, ואחר כך דועך לצמיחה ארוכת טווח
// בסיס יציב לרווח של היום: לא פחות מהחציון של שלוש השנים האחרונות. כשהרווח בדוחות נמוך מ־40% מהתחזית
// לשנה הנוכחית (או לשנה הבאה כשאין), כנראה בגלל הוצאה חד־פעמית, הבסיס הוא התחזית באותו בסיס כמו התחזיות קדימה
function niBase(d, x) {
  const hn = (HIST || []).slice(-3).map(h => h.ni).filter(pos), f0 = pos(x.f[0]) ? x.f[0] : 0;
  let b = Math.max(f0, hn.length ? median(hn) : 0), low = false, ref = null;
  const nf0 = NIF && pos(NIF[fyL(0)]) ? NIF[fyL(0)] : null;
  // בלי תחזית לשנה הנוכחית או הבאה, ברווח שלילי היום: התחזית הרווחית הראשונה
  let nRef = pos(nf0) ? nf0 : pos(x.f[1]) ? x.f[1] : null;
  if (nRef == null && !pos(d.niTTM)) for (let i = 2; i <= 5; i++) if (pos(x.f[i])) { nRef = x.f[i]; break; }
  // גם כשהרווח בדוחות שלילי, או כשהבסיס עצמו (למשל שנה קטנה אחת) נמוך מאוד מהתחזית: אחרת התזרים מוכפל ביחס עצום
  if (BASISK === 'off' || (pos(nRef) && (!pos(d.niTTM) || d.niTTM < 0.4 * nRef || b < 0.4 * nRef))) { low = true; ref = nRef; if (pos(nRef)) b = Math.max(b, nRef); }
  return { b, low, ref, cur: pos(nf0) };
}
// חוב לא ידוע: לא מוסיפים מזומן, כי אולי כולו מול חוב
const excessCash = d => has(d.cash) && has(d.debt) ? Math.max(0, d.cash - d.debt) : 0;
function dcfVal(d, x, h, cut, sc) {
  if (badFcf(d)) return null;
  const sh = x.shares;
  // תזרים חופשי שלילי הוא ממצא בפני עצמו ולא נתון חסר
  if (!has(d.fcfTTM) || !pos(sh) || !pos(d.price)) return null;
  const sbc = pos(d.sbcTTM) ? d.sbcTTM : 0, f0 = d.fcfTTM - sbc;
  if (!(f0 > 0)) return { neg: true, f0 };
  // בלי שינוי במספר המניות: התזרים כבר אחרי תגמול במניות, ומממן את הרכישה העצמית. אחרת הרכישה נספרת פעמיים
  const r = h + (emerging(d) ? T.ctryPrem / 100 : 0), gT = T.termG / 100;
  if (r <= gT + 0.01) return null;
  const k = (1 - (cut || 0)) * (sc === 'bear' ? 1 - T.haircut / 100 : sc === 'bull' ? 1 + T.bull / 100 : 1);
  // שנות התחזית בזמן האמיתי שלהן: התזרים בכל שנה הוא התזרים היום כפול הצמיחה ברווח הצפוי עד אותה שנה
  // בסיס הצמיחה: אותו בסיס יציב כמו בשווי לפי מכפיל, ולא רווח בדוחות שנמוך זמנית
  // בסיס הרווח שמולו נמדד התזרים: הרווח באותה שנה שבה נמדד התזרים (הדוח השנתי), כשהרווח האחרון הוא של רבעונים מאוחרים יותר.
  // כשהבסיס הוא תחזית לשנה הבאה (אין תחזית לשנה הנוכחית), מורידים ממנה שנה של צמיחה, כי התזרים הוא של השנה הנוכחית
  const NBd = niBase(d, x);
  let ni0 = NBd.b;
  if (NBd.low && !NBd.cur && pos(x.f[1]) && NBd.b === x.f[1] && pos(x.f[2])) ni0 = x.f[1] / (1 + clamp(x.f[2] / x.f[1] - 1, 0, 0.3));
  else if (!NBd.low && pos(FCFNI) && FCFNI >= 0.5 * NBd.b) ni0 = FCFNI;
  const pts = [];
  if (pos(ni0)) {
    // התחזית לשנה הנוכחית רק כשהשנה עוד לא דווחה, ולפי הזמן האמיתי עד סופה
    const y0 = fyL(0), t0 = (fyEnd(y0, FISC.m) - Date.now()) / (365.25 * DAY), done = TTMY === y0 || (HIST || []).some(hh => hh.y === y0);
    // רק החלק שנשאר מהשנה: החלק שכבר עבר כבר בקופה
    if (NIF && pos(NIF[y0]) && t0 > 0.05 && !done) pts.push({ t: Math.round(t0 * 100) / 100, v: f0 * NIF[y0] / ni0, part: Math.min(1, t0) });
    for (let i = 1; i <= 5; i++) if (pos(x.f[i])) pts.push({ t: yrsTo(i), v: f0 * x.f[i] / ni0 });
  }
  let pv = 0, t = 0, v = f0, g = 0.05;
  const add = (tt, vv) => { pv += vv * k / sh / Math.pow(1 + r, tt); };
  const used = [];
  for (const p of pts) { if (p.t <= t) continue; add(p.t, p.v * (p.part ?? 1)); t = p.t; v = p.v; used.push(p); }
  if (!used.length) { t = 0; v = f0; }
  // אחרי התחזית: מתחילים מהצמיחה הממוצעת לאורך כל שנות התחזית (ולא רק בשנה האחרונה, שתלויה לפעמים באנליסט אחד), ודועכים לצמיחה ארוכת טווח בשנה העשירית
  const fu0 = used.filter(p => !p.part), fu = fu0.length >= 2 ? fu0 : used, first = fu[0], last = fu[fu.length - 1];
  if (fu.length >= 2 && last.t > first.t) g = Math.pow(last.v / first.v, 1 / (last.t - first.t)) - 1;
  const g0 = fu.length >= 2 ? clamp(g, -0.1, 0.4) : 0.05, rem = Math.max(0, Math.round(10 - t));
  for (let n = 1; n <= rem; n++) { g = g0 + (gT - g0) * n / rem; v *= 1 + g; t += 1; add(t, v); }
  const tv = v * k * (1 + gT) / (r - gT) / sh / Math.pow(1 + r, t);
  // התזרים החופשי כבר אחרי תשלומי הריבית, ולכן לא מנכים שוב את החוב. מוסיפים רק מזומן עודף (מזומן פחות חוב), כי מזומן שמול חוב ישמש להחזר שלו
  const net = excessCash(d) / sh;
  return { v: pv + tv + net, f0, sbc, r, pvShare: pv / (pv + tv) };
}
// כמה צמיחה המחיר מניח: התזרים החופשי למניה אחרי תגמול במניות צומח בקצב התחלתי שדועך ל־2.5% בשנה העשירית,
// מהוון בריבית ועוד פרמיה בינונית. מחפשים את הקצב ההתחלתי שנותן בדיוק את המחיר. אותו חישוב על 521 חברות אמריקאיות
// במאגר של רשות ניירות הערך (518 חברות לא פיננסיות, לפי השווי בדוחות האחרונים, אותה נוסחה בדיוק): חציון 13.9%,
// כשחציון הצמיחה בהכנסות ב־4 השנים שלפני היה 7.3%
const MKT_IMPL = { g: 0.139, past: 0.073, n: 518, upd: '22.12.2026' };
// שיעורי בסיס: כמה צמחו ההכנסות ב־5 השנים הבאות, אצל חברות אמריקאיות לא פיננסיות במאגר של רשות ניירות הערך
// (3,248 תצפיות של 499 חברות), לפי ההכנסות במחירי 2026 (עד 5, 5 עד 25, מעל 25 מיליארד דולר) ולפי הצמיחה ב־3 השנים הקודמות (עד 5%, 5% עד 15%, מעל 15%).
// בכל תא: [תצפיות, חציון %, % שהגיעו ל־5%, 10%, 15%, 20%, 25%, 30% בשנה]. המאגר כולל רק חברות שקיימות היום, ולכן אלה חסמים עליונים
const BASE_RATES = [
  [[333, 7.9, 72, 37, 20, 13, 9, 8], [422, 9.3, 82, 46, 20, 9, 5, 4], [345, 19.4, 94, 84, 66, 48, 30, 18]],
  [[713, 4.6, 46, 16, 9, 5, 2, 1], [477, 6.9, 68, 25, 10, 4, 1, 1], [221, 9.8, 78, 49, 32, 20, 13, 6]],
  [[406, 2.7, 33, 12, 3, 0, 0, 0], [241, 6.3, 62, 18, 5, 2, 1, 0], [90, 6.7, 56, 37, 28, 16, 9, 4]]
];
const BR_SIZE = ['עד 5 מיליארד דולר', '5 עד 25 מיליארד דולר', 'מעל 25 מיליארד דולר'], BR_PAST = ['עד 5%', '5% עד 15%', 'מעל 15%'];
// הצמיחה הממוצעת ב־5 השנים הראשונות, כשהצמיחה מתחילה ב־g0 ודועכת לצמיחה ארוכת טווח בשנה העשירית
const c5Of = (g0, gT) => { let v = 1; for (let t = 1; t <= 5; t++) v *= 1 + g0 + (gT - g0) * (t - 1) / 9; return Math.pow(v, 1 / 5) - 1; };
function baseRate(c5, rev, past) {
  if (!has(c5) || !pos(rev) || !has(past)) return null;
  const si = rev < 5000 ? 0 : rev < 25000 ? 1 : 2, gi = past < 0.05 ? 0 : past < 0.15 ? 1 : 2, row = BASE_RATES[si][gi], th = [5, 10, 15, 20, 25, 30], c = c5 * 100;
  let p = null, above = false;
  if (c >= 30) { p = row[7]; above = true; }
  else if (c >= 5) { const i = th.findIndex(v => v > c) - 1; p = Math.round(row[2 + i] + (row[3 + i] - row[2 + i]) * (c - th[i]) / (th[i + 1] - th[i])); }
  return { n: row[0], med: row[1] / 100, p, above, si, gi };
}
// שנה של השקעה כבדה: בצמיחה שהמחיר מניח, הוצאות ההשקעה נספרות עד פי 1.5 מהפחת (הקצה הנמוך של הטווח), מול התזרים החופשי המלא (הקצה הגבוה).
// הכלל לא חל: כשהתזרים החופשי שלילי (אז אין צמיחה שהמחיר מניח), בחברות חשמל, גז ומים (ההשקעות הגבוהות אצלן קבועות וממומנות בחוב ובמניות חדשות),
// וכשהפחת פחות מ־2% מההכנסות (כנראה נקרא רק חלק מהפחת בדוח). שני התנאים האחרונים לא תלויים בגודל ההשקעה, ולכן אין קפיצה
const HEAVY_CAPEX = 1.5;
const UTIL_IND = /^(חברות חשמל|חברות גז|חברות מים|תשתיות מגוונות)$/;
// חברה פיננסית או קרן נדל״ן: בבנק, ביטוח, ריט ופיננסים הוצאות השקעה אינן מדד רגיל (לעיתים אפס או לא מדווחות)
// קוד ענף בדוחות: בנקים, אשראי, ברוקרים, ביטוח (6000 עד 6499) וקרנות נדל״ן (6798). בלי חברות תמלוגים ושירותי נדל״ן
const finSic = s => typeof s === 'number' && ((s >= 6000 && s <= 6499) || s === 6798);
// חברה פיננסית לפי השיטה או הענף. כשהענף לא זוהה, גם לפי קוד הענף בדוחות (מהנתונים עצמם לפני הטעינה, או מהניתוח האוטומטי האחרון)
const isFin = (d, sic) => !!(d && (d.method === 'bank' || d.method === 'reit' || FIN_IND.has(d.industry || '') || (!IND_HE.has(d.industry || '') && finSic(sic !== undefined ? sic : AUTO.on ? AUTO.sic : null))));
const fcfGeOcf = (fcf, ocf, fin) => has(fcf) && pos(ocf) && (fin ? fcf > ocf * 1.005 : fcf >= ocf * 0.999);
const badFcf = d => fcfGeOcf(d && d.fcfTTM, d && d.ocfTTM, isFin(d));
function heavyOf(d) {
  if (!pos(d.fcfTTM) || !pos(d.ocfTTM) || !pos(d.dnaTTM) || UTIL_IND.test(d.industry || '')) return null;
  if (pos(d.revTTM) && d.dnaTTM < 0.02 * d.revTTM) return null;
  const capex = d.ocfTTM - d.fcfTTM, cap = HEAVY_CAPEX * d.dnaTTM; if (!(capex > cap)) return null;
  return { capex, dna: d.dnaTTM, cap, k: capex / d.dnaTTM, base: d.ocfTTM - cap };
}
function impliedG(d, x, o) {
  if (badFcf(d)) return null;
  const sh = x.shares, hv = heavyOf(d), fb = hv ? hv.base : d.fcfTTM; if (!pos(fb) || !pos(sh) || !pos(d.price)) return null;
  const sbc = pos(d.sbcTTM) ? d.sbcTTM : 0;
  const net = excessCash(d) / sh, tgt = d.price - net;
  const r = (o.rf + T.erpMed) / 100 + (emerging(d) ? T.ctryPrem / 100 : 0), gT = T.termG / 100;
  if (!(tgt > 0) || r <= gT + 0.01) return null;
  const solve = base => {
    const f0 = (base - sbc) / sh; if (!(f0 > 0)) return null;
    const at = g0 => { let pv = 0, v = f0; for (let t = 1; t <= 10; t++) { v *= 1 + g0 + (gT - g0) * (t - 1) / 9; pv += v / Math.pow(1 + r, t); } return pv + v * (1 + gT) / (r - gT) / Math.pow(1 + r, 10); };
    let lo = -0.3, hi = 1, g;
    if (at(hi) < tgt) g = hi; else if (at(lo) > tgt) g = lo;
    else { for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (at(m) < tgt) lo = m; else hi = m; } g = (lo + hi) / 2; }
    return { g, c5: c5Of(g, gT), over: g >= 1, under: g <= -0.299 };
  };
  const lo = solve(fb); if (!lo) return null;
  // הצמיחה בעבר על 3 שנים, כמו בשיעורי הבסיס
  const hr = (HIST || []).filter(h => pos(h.rev)).slice(-4), gRev = hr.length >= 3 && hr[hr.length - 1].y > hr[0].y ? Math.pow(hr[hr.length - 1].rev / hr[0].rev, 1 / (hr[hr.length - 1].y - hr[0].y)) - 1 : null;
  const past = has(gRev) ? gRev : has(d.histG) ? d.histG / 100 : null, pastRev = has(gRev);
  const e1 = has(x.e[1]) ? x.e[1] : pos(x.f[1]) ? x.f[1] / sh : null;
  const br = pastRev ? baseRate(lo.c5, d.revTTM, past) : null;
  let hi = null;
  if (hv) {
    // כשהתקרה הופעלה, מחשבים גם את הקצה הגבוה לפי התזרים החופשי המלא. כשאחרי תגמול במניות הוא אינו חיובי (כמו אמזון), הקצה הגבוה פתוח למעלה
    const s = solve(d.fcfTTM);
    hi = s ? { ...s, br: pastRev ? baseRate(s.c5, d.revTTM, past) : null } : { g: null, c5: null, over: true, negSbc: true, br: null };
  }
  return { g: lo.g, c5: lo.c5, r, past, pastRev, heavy: hv, hi, br, pe: pos(e1) ? d.price / e1 : null, over: lo.over, under: lo.under };
}
// האם מוצג טווח: רק כשתקרת ההשקעות הופעלה והקצה הגבוה שונה מהנמוך בתצוגה (או פתוח למעלה)
const hasRange = m => !!(m && m.hi && (m.hi.over || pct(m.c5, 0) !== pct(m.hi.c5, 0)));
const implDisp = m => {
  if (!m) return '';
  const lo = (m.under ? 'פחות מ־' : '') + pct(m.c5, 0);
  if (!hasRange(m)) return lo;
  return m.hi.over ? `${lo} ומעלה` : `${lo} עד ${pct(m.hi.c5, 0)}`;
};
// משפט על הצמיחה שהמחיר מניח, מול העבר ומול חברה טיפוסית בשוק
// משפט על שיעור הבסיס: כמה חברות דומות הגיעו לצמיחה שהמחיר מניח
// משפט קצר לראש הדף ולגרף, בלי לטעון שחברות הגיעו לצמיחה שלא נבדקה
function brShortOne(c5, b) {
  if (!b) return '';
  if (b.p == null) return c5 <= b.med ? `פחות מהחציון של חברות דומות (${pct(b.med, 1)})` : `יותר מהחציון של חברות דומות (${pct(b.med, 1)})`;
  if (b.above) return b.p === 0 ? 'אף חברה דומה לא הגיעה ל־30% בשנה' : `רק ${b.p}% מהחברות הדומות הגיעו ל־30% בשנה ומעלה`;
  return b.p === 0 ? 'אף חברה דומה לא הגיעה לזה' : `${b.p}% מהחברות הדומות הגיעו לזה`;
}
function brShort(m) {
  if (!m) return '';
  if (hasRange(m)) {
    if (m.hi.negSbc) return 'בתזרים החופשי המלא (אחרי תגמול במניות) התזרים שלילי';
    if (m.hi.over) return 'בקצה הגבוה: יותר מ־100% בשנה';
    if (!m.hi.br) return '';
    const loS = brShortOne(m.c5, m.br), hiS = brShortOne(m.hi.c5, m.hi.br);
    return loS === hiS ? hiS : `בקצה הגבוה: ${hiS}`;
  }
  return brShortOne(m.c5, m.br);
}
function brTxt(m) {
  const b = m.br; if (!b) return '';
  const who = `אצל חברות בגודל דומה (הכנסות ${BR_SIZE[b.si]}) שצמחו בעבר ${BR_PAST[b.gi]} בשנה`;
  const hit = b.p == null ? `הצמיחה שהמחיר מניח, ${pct(m.c5, 1)}, ${m.c5 <= b.med ? 'נמוכה מהחציון' : 'מעל החציון'}` : b.p === 0 ? `אף אחת לא הגיעה ל־${b.above ? '30%' : pct(m.c5, 0)} בשנה` : b.above ? `רק ${b.p}% הגיעו ל־30% בשנה ומעלה` : `${b.p}% הגיעו לצמיחה של ${pct(m.c5, 0)} בשנה ומעלה`;
  return `${who}, החציון בהכנסות ב־5 השנים הבאות היה ${pct(b.med, 1)} בשנה, ${/^\d/.test(hit) ? 'ו־' : 'ו'}${hit}. המאגר כולל רק חברות ששרדו, ולכן הסיכוי האמיתי נמוך יותר${b.si === 0 ? ', במיוחד בחברות קטנות' : ''}.`;
}
function implTxt(v, d) {
  const m = v && v.impl; if (!m) return '';
  const pastS = has(m.past) ? `. ב־3 השנים האחרונות ${m.pastRev ? `ההכנסות ${m.past < 0 ? `ירדו ב־${pct(-m.past, 0)}` : `צמחו ב־${pct(m.past, 0)}`}` : `הרווח למניה ${m.past < 0 ? `ירד ב־${pct(-m.past, 0)}` : `צמח ב־${pct(m.past, 0)}`}`} בשנה` : '';
  const rng = hasRange(m);
  let t;
  if (rng) {
    const lo5 = m.c5 < 0 ? `ירידה של כ־${pct(-m.c5, 0)}` : `כ־${pct(m.c5, 0)}`;
    const hiPart = m.hi.negSbc
      ? 'ואילו לפי התזרים החופשי המלא אחרי תגמול במניות התזרים שלילי ולכן הקצה הגבוה פתוח למעלה'
      : m.hi.over
        ? 'ואילו לפי התזרים החופשי המלא המחיר מניח צמיחה של יותר מ־100% בשנה בהתחלה'
        : `ועד הקצה הגבוה לפי התזרים החופשי המלא (${m.hi.c5 < 0 ? `ירידה של כ־${pct(-m.hi.c5, 0)}` : `כ־${pct(m.hi.c5, 0)}`} בשנה, מתחיל ב־${pct(m.hi.g, 0)})`;
    t = `המחיר מניח צמיחה של ${implDisp(m)} בשנה בממוצע ב־5 השנים הקרובות: מהקצה הנמוך לפי תקרת ההשקעות (${lo5} בשנה, מתחיל ב־${pct(m.g, 0)} ${m.g < T.termG / 100 ? `ועובר בהדרגה לצמיחה של ${T.termG}%` : `ומאט עד ${T.termG}%`} בשנה העשירית), ${hiPart}${pastS}.`;
    t += ` בשנה האחרונה ההשקעות היו פי ${String(Math.round(m.heavy.k * 10) / 10)} מהפחת. הקצה הנמוך סופר השקעות עד פי 1.5 מהפחת (${mil(m.heavy.cap)} ולא ${mil(m.heavy.capex)}, בסיס של ${mil(m.heavy.base)}), והקצה הגבוה לפי התזרים החופשי המלא (${mil(m.heavy.base + m.heavy.cap - m.heavy.capex)}). המספר בצד הנמוך כנראה נמוך מהאמת, כי גם הצמיחה עצמה דורשת השקעה.`;
  } else {
    t = `המחיר מניח שהתזרים ${m.over ? 'יצמח ביותר מ־100%' : m.g < 0 ? `יתכווץ ב־${pct(-m.g, 0)}` : `יצמח ב־${pct(m.g, 0)}`} בשנה בהתחלה, ${!m.over && m.g < T.termG / 100 ? `ויעבור בהדרגה לצמיחה של ${T.termG}%` : `ויאט עד ${T.termG}%`} בשנה העשירית${m.over ? '' : `, כלומר ${m.c5 < 0 ? `ירידה של כ־${pct(-m.c5, 0)}` : `כ־${pct(m.c5, 0)}`} בשנה בממוצע ב־5 השנים הקרובות`}${m.under ? ' (או ירידה חדה יותר: זה הגבול של החישוב)' : ''}${pastS}.`;
  }
  // התקרה הופעלה אבל שני הקצוות יוצאים אותו מספר: רק ההסבר על התקרה, בלי השורה שהמספר בצד הנמוך
  if (!rng && m.heavy) t += ` בשנה האחרונה ההשקעות היו פי ${String(Math.round(m.heavy.k * 10) / 10)} מהפחת. בחישוב נספרות השקעות עד פי 1.5 מהפחת (${mil(m.heavy.cap)} ולא ${mil(m.heavy.capex)}). לפי התזרים החופשי המלא יוצא אותו מספר בעיגול.`;
  const brRef = rng ? (!m.hi.over && m.hi.br ? { c5: m.hi.c5, br: m.hi.br } : null) : (!m.over && m.br ? m : null);
  if (brRef) t += ` ${rng ? 'בקצה הגבוה, ' : ''}${brTxt(brRef)}`;
  else t += ` אצל חברה טיפוסית בשוק המחיר מניח כ־${pct(MKT_IMPL.g, 0)}, מול כ־${pct(MKT_IMPL.past, 0)} בעבר.`;
  if (pos(m.pe) && pos(v.mult) && m.pe > v.mult * 1.5) t += ` המחיר שווה פי ${Math.round(m.pe)} מהרווח הצפוי לשנה הבאה, והכללים נותנים פי ${Math.round(v.mult * 10) / 10}.`;
  return t;
}
function valuation(d, x, type, q, risk, sc) {
  const o = { steps: [], method: d.method === 'bank' ? 'bank' : d.method === 'reit' ? 'reit' : 'pe' };
  if (!type) return o;
  // שנת היעד: שנת הכספים הראשונה שמסתיימת לפחות שנה וחצי מהיום (בערך שנתיים קדימה), לפי לוח השנה של החברה
  const hasY = i => i >= 1 && i <= 5 && (has(x.e[i]) || has(x.f[i]));
  let two = 1; while (two < 5 && yrsTo(two) < 1.5) two++;
  if (!hasY(two) && hasY(two - 1) && yrsTo(two - 1) >= 1) two--;
  const year = type === 'value' || o.method !== 'pe' ? two : type === 'growth' ? (x.first == null ? null : Math.max(two, x.first)) : x.last;
  o.year = year; o.yrs = year != null ? yrsTo(year) : yrsTo(two); o.tYear = year != null ? fyEnd(fyL(year), FISC.m).getFullYear() : null;
  // כשאין תחזית לשנתיים, שנת היעד היא בעוד כשנה, וכך כתוב
  const near = o.yrs != null && o.yrs < 1.5 ? 'כשנה קדימה, כי אין תחזית לשנתיים' : 'כשנתיים קדימה';
  if (type === 'growth') o.yearWhy = `${near}, או שנת הרווח הראשונה אם היא מאוחרת יותר`;
  else if (type === 'startup') o.yearWhy = 'השנה הרחוקה ביותר בתחזית, כשהחברה כבר בוגרת יותר';
  else o.yearWhy = near;
  const H = hurdle(d, risk); o.h = H.h; o.rf = H.rf; o.erp = H.erp; o.rfSrc = H.src;
  const scK = sc === 'bear' ? 1 - T.haircut / 100 : sc === 'bull' ? 1 + T.bull / 100 : 1;
  const fd = emerging(d) ? 1 - T.country / 100 : 1;
  // בנק או חברת ביטוח: שווי לפי ההון העצמי והתשואה עליו
  if (o.method === 'bank') {
    o.implWhy = 'method';
    if (!pos(d.bvps) || !has(d.roe)) { o.steps.push('חסרים ההון העצמי למניה או התשואה על ההון, ולכן אין שווי'); return finish(o, d, risk); }
    // הצמיחה נשארת לפחות נקודה מתחת לתשואה הנדרשת, אחרת המכפיל מתהפך
    // בתרחיש הרע תשואה שלילית מחמירה ולא משתפרת, והצמיחה לא יורדת מאפס
    const roe = (d.roe >= 0 ? d.roe * scK : d.roe * (2 - scK)) / 100, g = Math.max(0, Math.min(0.04, roe * 0.5, o.h - 0.01));
    const pb = clamp((roe - g) / (o.h - g), 0.3, 3) * fd;
    o.fair = d.bvps * pb; o.target = o.fair * Math.pow(1 + o.h, o.yrs); o.mult = Math.round(pb * 100) / 100;
    o.steps.push(`בבנק, בברוקר ובחברת ביטוח מכפיל רווח לא מתאים, כי ההון העצמי הוא חומר הגלם של העסק. השווי הוא ההון העצמי למניה (${money(d.bvps)}) כפול מכפיל הון`);
    o.steps.push(`מכפיל ההון: (תשואה על ההון ${pct(roe)} פחות צמיחה ${pct(g)}) חלקי (תשואה נדרשת ${pct(o.h)} פחות צמיחה) = ${o.mult}${fd < 1 ? `, אחרי הנחה של ${T.country}% לחברה משוק מתפתח` : ''}`);
    return finish(o, d, risk);
  }
  // קרן נדל״ן: שווי לפי התזרים מהנכסים (רווח ועוד פחת)
  if (o.method === 'reit') {
    o.implWhy = 'method';
    if (!pos(d.ffoPS)) { o.steps.push('חסר התזרים מהנכסים למניה, ולכן אין שווי'); return finish(o, d, risk); }
    const g = clamp(epsGrowth(d, x) ?? 0.03, -0.05, 0.08), ffo = d.ffoPS * Math.pow(1 + g, o.yrs) * scK;
    o.mult = r1(T.reitMult * fd); o.eps = ffo; o.epsSrc = `תזרים מהנכסים למניה, ${money(d.ffoPS)} היום, עם צמיחה של ${pct(g)} בשנה`;
    o.target = ffo * o.mult; o.hz = Math.max(0.25, Math.round((o.yrs - 1) * 100) / 100);
    o.steps.push(`בקרן נדל״ן רווח נקי לא מתאים, כי פחת על הנכסים מקטין אותו. השווי לפי התזרים מהנכסים (רווח ועוד פחת) כפול מכפיל ${T.reitMult}${fd < 1 ? `, פחות ${T.country}% לחברה משוק מתפתח` : ''}`);
    return finish(o, d, risk);
  }
  const cy = cycCut(d, x, q, year); o.cut = cy.cut; if (cy.why) o.steps.push(cy.why);
  const mp = multParts(d, x, type, q, cy.cut);
  if (mp) {
    o.parts = mp.parts; o.gps = mp.gps;
    const pm = mp.parts.filter(p => pos(p.m)).map(p => p.m);
    let mult = sc === 'bear' && pm.length > 1 ? Math.min(...pm) : sc === 'bull' && pm.length > 1 ? Math.max(...pm) : mp.m;
    if (sc && pm.length > 1) mult = clamp(mult, Math.max(4, mp.base * mp.fd * 0.5), Math.min(60, mp.base * T.capX));
    const capS = sc === 'bear' && pm.length > 1 ? mp.capLo : sc === 'bull' && pm.length > 1 ? mp.capHi : mp.cap;
    // מעגלים כלפי מטה, כדי שהעיגול לא יעלה את השווי מעל התקרה
    if (capS != null && mult > capS - 0.05) mult = Math.floor(capS * 10) / 10;
    o.mult = r1(mult);
    if (mp.parts.length > 1) o.steps.push(`המכפיל הוא ממוצע הנדסי משוקלל של ${mp.parts.length} חישובים, כך שחישוב חריג משפיע פחות. המשקלות: ${mp.parts.map(p => `${p.w}% ${p.wl}`).join(', ')}`);
    for (const p of mp.parts) o.steps.push(`${p.l}: ${r1(p.m)} (${p.why})`);
    if (mp.capped) o.steps.push(mp.capped === 'hi' ? `המכפיל הוגבל לפי ${T.capX} ממכפיל הענף` : 'המכפיל הוגבל למחצית ממכפיל הענף');
  }
  let eps = year != null ? x.e[year] : null, epsSrc = 'תחזית רווח למניה';
  const nf0 = NIF && pos(NIF[fyL(0)]) ? NIF[fyL(0)] : null, NB = niBase(d, x);
  const gaapLow = NB.low; o.gaapLow = gaapLow;
  const ni = year != null ? x.f[year] : null;
  if (eps == null && ni != null && pos(x.shares)) { eps = ni / (x.shares * Math.pow(1 + (d.dilution || 0) / 100, o.yrs)); epsSrc = `רווח נקי חלקי מספר המניות${d.dilution ? `, כולל ${d.dilution > 0 ? 'גידול' : 'ירידה'} של ${Math.abs(d.dilution)}% בשנה במספר המניות` : ''}`; }
  if (pos(eps) && type !== 'startup') {
    // תחזית שרחוקה מאוד מהצמיחה בעבר מקבלת משקל קטן יותר
    if (has(d.histG) && (pos(d.niTTM) || gaapLow) && pos(ni) && o.yrs > 0.5) {
      let baseY = TTMY || (HIST && HIST.length ? HIST[HIST.length - 1].y : fyL(0) - 1);
      // בסיס יציב: לא פחות מהחציון של שלוש השנים האחרונות, כדי ששנה עם הוצאה חד־פעמית (למשל רכישה) לא תיראה כבסיס
      const hn = (HIST || []).slice(-3).map(h => h.ni).filter(pos); let niB = Math.max(pos(d.niTTM) ? d.niTTM : 0, hn.length ? median(hn) : 0);
      // רווח בדוחות שנמוך מאוד מהתחזית לשנה הנוכחית (למשל אחרי רכישה): הצמיחה נמדדת מהתחזית לשנה הנוכחית, באותו בסיס כמו התחזיות קדימה
      let moved = false;
      if (gaapLow && pos(NB.ref) && NB.b > niB) { niB = NB.b; baseY = NB.cur ? fyL(0) : fyL(1); moved = !NB.cur; o.steps.push(`הרווח בדוחות ב־12 החודשים האחרונים (${mil(d.niTTM)}) נמוך מאוד מהתחזית ${NB.cur ? 'לשנה הנוכחית' : 'לשנה הבאה'} (${mil(NB.ref)}), כנראה בגלל הוצאה חד־פעמית. לכן הצמיחה בתחזית נמדדת מהתחזית הזו`); }
      // כשהבסיס הוא התחזית לשנה הבאה, הצמיחה נמדדת מסוף אותה שנה ולא מהיום
      // רווח של ארבעת הרבעונים האחרונים: הצמיחה נמדדת מסוף הרבעון האחרון, ולא מסוף השנה שלפניו
      const tE = AUTO.on && AUTO.per && AUTO.per.end && !TTMY && niB === d.niTTM ? (fyEnd(fyL(year), FISC.m) - Date.parse(AUTO.per.end)) / (365.25 * DAY) : null;
      const span = moved ? Math.max(1, fyL(year) - baseY) : Math.max(o.yrs, has(tE) ? tE : fyL(year) - baseY);
      // הצמיחה בעבר: הגבוהה מבין צמיחת הרווח לצמיחת ההכנסות, כי הוצאה חד־פעמית מורידה את הרווח אבל לא את ההכנסות
      const hr = (HIST || []).filter(h => pos(h.rev)).slice(-4), gRev = hr.length >= 3 && hr[hr.length - 1].y > hr[0].y ? Math.pow(hr[hr.length - 1].rev / hr[0].rev, 1 / (hr[hr.length - 1].y - hr[0].y)) - 1 : null;
      const gF = Math.pow(ni / niB, 1 / span) - 1, gH = Math.max(d.histG / 100, has(gRev) ? gRev : -1), gap = T.relGap / 100;
      if (gF > gH + gap) { const gU = gF - 0.5 * (gF - gH - gap); eps *= Math.max(0.5, Math.pow((1 + gU) / (1 + gF), span)); o.relCut = true;
        o.steps.push(`התחזית מניחה צמיחה של ${pct(gF)} בשנה, הרבה מעל ${pct(gH)} בשנים שעברו. לכן היא נלקחה רק בחלקה: ${pct(gU)} בשנה`); epsSrc += ', מותאם לצמיחה בעבר'; }
    }
    // תגמול במניות הוא הוצאה אמיתית, גם כשהרווח המתואם לא סופר אותו. מכפילי הענף מחושבים על רווח מתואם, שגם אצל המתחרים לא סופר אותו,
    // ולכן מנכים רק את מה שמעבר ל־5% מהרווח. כשהתחזית כבר הותאמה לרווח שבדוחות, התגמול כבר בפנים ולא מנכים שוב
    const adjB = BASISK !== 'same' && ((year != null && has(x.e[year])) || typeof BASISK !== 'number');
    if (pos(d.sbcTTM) && adjB) {
      const s = d.sbcTTM * 0.79, ni1 = AUTO.on && AUTO.per && AUTO.per.ed && AUTO.per.ed.ok && !AUTO.per.ed.cf && has(FCFNI) ? FCFNI : d.niTTM /* מאותה תקופה כמו התגמול */, niRef = Math.max(pos(ni1) ? ni1 + s : 0, pos(nf0) ? nf0 : 0, gaapLow && pos(NB.ref) ? NB.ref : 0, !pos(d.niTTM) && x.first != null && pos(x.f[x.first]) ? x.f[x.first] : 0);
      const k = niRef > 0 ? clamp(s / niRef - 0.05, 0, 0.2) : 0;
      if (k >= 0.005) { eps *= 1 - k; epsSrc += `, פחות ${pct(k)} תגמול במניות`; o.steps.push(`תגמול במניות (${mil(d.sbcTTM)} בשנה, אחרי מס) הוא ${pct(s / niRef)} מהרווח. מה שמעבר ל־5% נוכה מהרווח הצפוי: ${pct(k)}`); }
    }
    if (cy.cut > 0) { eps *= 1 - cy.cut; epsSrc += `, פחות ${pct(cy.cut)} כי הרווח בשיא מחזורי`; }
  }
  if (pos(eps)) eps *= scK;
  o.eps = eps; o.epsSrc = epsSrc;
  if (eps != null && eps <= 0) o.noProfit = true;
  else if (eps != null && o.mult != null && pos(d.price)) {
    o.target = eps * o.mult;
    // המכפיל הוא מכפיל צפוי: בסוף שנה הוא מתמחר את הרווח של השנה שאחריה. לכן רווח שנת היעד כפול המכפיל הוא המחיר בתחילת שנת היעד
    o.hz = Math.max(0.25, Math.round((o.yrs - 1) * 100) / 100);
    o.steps.push(`המכפיל מתמחר רווח של שנה קדימה, ולכן רווח שנת היעד כפול המכפיל הוא המחיר בתחילת שנת היעד, בעוד ${o.hz} שנים`);
  }
  if (!sc) { o.dcf = dcfVal(d, x, o.h, cy.cut, null); o.impl = impliedG(d, x, o);
    if (!o.impl) { const hv = heavyOf(d), f0 = hv ? hv.base - (pos(d.sbcTTM) ? d.sbcTTM : 0) : has(d.fcfTTM) ? d.fcfTTM - (pos(d.sbcTTM) ? d.sbcTTM : 0) : null; o.implWhy = badFcf(d) ? 'badFcf' : f0 == null ? (CFOLD ? 'cfOld' : 'nofcfData') : !(f0 > 0) ? 'nofcf' : pos(x.shares) && pos(d.price) && d.price <= excessCash(d) / x.shares ? 'cash' : 'rate'; } }
  return finish(o, d, risk);
}
function finish(o, d, risk) {
  if (o.target != null && pos(d.price)) o.ret = o.target / d.price - 1;
  const hz = o.hz ?? o.yrs;
  // תשואה שנתית על אופק של שנה לפחות, כדי שאופק קצר לא ינפח אותה
  o.annual = o.ret != null ? cagr(o.ret, Math.max(1, hz)) : null;
  if (o.fair == null) o.fair = o.target != null ? o.target / Math.pow(1 + o.h, hz) : null;
  // עובר כשהשווי ההוגן גבוה מהמחיר. באופק של שנה ומעלה זה אותו דבר כמו תשואה מעל הנדרש, ובאופק קצר יותר אין סתירה בין השניים
  o.pass = o.fair != null && pos(d.price) ? o.fair >= d.price : null;
  o.gap = o.fair != null && pos(d.price) ? d.price / o.fair - 1 : null;
  return o;
}

const NA = { s: 'na', v: '—' };
const SKIP = v => ({ s: 'skip', v });
// יצרניות עם זרוע מימון: החוב שלהן כולל הלוואות ללקוחות ולסוחרים, ולכן בשנה רווחית בדיקות החוב והנזילות לא נבדקות (ולא עוברות)
const FINARM = new Set(['DE', 'CAT', 'PCAR', 'GM', 'F', 'CNH', 'HOG']);
// הרווח שמול החוב הוא מאותה תקופה כמו המאזן. הפסד ברבעונים האחרונים קובע בכל מקרה, ומספר שתוקן ביד נשאר
// סכומים חד־פעמיים גדולים שהדוח נותן להם שם (oo, ראו scripts/oneoff.mjs) יורדים מהרווח, בשני הכיוונים. רק כשהרווח הוא זה שבדוחות, ולא כשהוקלד מספר אחר
const OO_HE = { rd: 'מחיקת מחקר שנרכש', imp: 'ירידת ערך', sale: 'מכירת עסק או נכסים', end: 'סיום חוזה', disc: 'פעילות שהופסקה' };
const ooSum = O => O.oo.reduce((a, x) => a + x[2], O.ni);
const ooTxt = O => { const g = w => O.oo.filter(x => (x[1] > 0) === w).map(x => `${mil(Math.abs(x[1]))} (${OO_HE[x[0]]})`), cost = g(true), gain = g(false);
  return `בלי ${[cost.length ? `${cost.length > 1 ? 'הוצאות חד־פעמיות' : 'הוצאה חד־פעמית'} של ${cost.join(' ועוד ')}` : '', gain.length ? `${gain.length > 1 ? 'רווחים חד־פעמיים' : 'רווח חד־פעמי'} של ${gain.join(' ועוד ')}` : ''].filter(Boolean).join(' ובלי ')}`; };
const ooNear = (a, b) => has(a) && has(b) && Math.abs(a - b) <= 0.02 * Math.max(Math.abs(b), 1);
const ooOf = ni => (((AUTO.on && AUTO.per && AUTO.per.oo) || []).find(x => ooNear(x.ni, ni)) || {});
// הרווח מול השיא בלי סכומים חד־פעמיים גדולים, בשני הצדדים: בתקופה הנוכחית ובכל שנה שיכולה להיות השיא. השיא נבחר מחדש מאותן שנים.
// שיא שהוקלד או שלא נמצא בדוחות נשאר כמו שהוא
const peakNi = d => {
  const O = ooOf(d.niTTM), cur = O.oo ? ooSum({ ...O, ni: d.niTTM }) : d.niTTM, Y = (AUTO.on && AUTO.per && AUTO.per.ooY) || [], notes = O.oo ? [ooTxt(O)] : [];
  let peak = d.niPeak; const H = (HIST || []).filter(h => has(h.ni)), top = Y.filter(y => ooNear(y.ni, d.niPeak)).pop();
  if (top || H.some(h => ooNear(h.ni, d.niPeak))) {
    const from = Math.min(...[top && top.y, H.length ? H[0].y : null].filter(has)), C = Y.filter(y => y.y >= from && (!H.length || y.y <= H[H.length - 1].y)).filter(y => { const h = H.find(h => h.y === y.y); return !h || ooNear(y.ni, h.ni); });
    for (const h of H) if (!C.some(c => c.y === h.y)) C.push({ y: h.y, ni: h.ni });
    const val = c => c.oo ? ooSum(c) : c.ni, by = f => C.reduce((a, c) => f(c) > f(a) ? c : a, C[0]), was = by(c => c.ni), now = by(val);
    if (C.some(c => c.oo) && val(now) > 0 && val(now) !== was.ni) { peak = val(now); const s = now.oo ? now : was; if (s.oo && JSON.stringify(s.oo) !== JSON.stringify(O.oo)) notes.push(`השיא${s === now ? ` (${s.y})` : ''} ${ooTxt(s)}${s === now ? '' : ` ב־${s.y}`}`); }
  } else if (O.oo && ooNear(d.niPeak, d.niTTM)) peak = cur > 0 ? cur : peak;
  return { cur, peak, note: notes.join('. ') };
};
const levNi = d => {
  const p = AUTO.on && AUTO.per, e = p && p.ed, L = e && e.lev, y = !!(L && has(L.ni) && pos(d.niTTM) && d.niTTM === L.q && d.cash === L.cash && L.ni !== L.q), ni = y ? L.ni : d.niTTM;
  const O = ooOf(ni); if (!O.oo) return { ni, y };
  return { ni: O.oo.reduce((a, x) => a + x[2], ni), y, note: ooTxt(O) };
};
const finArm = d => !!(d && FINARM.has(String(d.ticker || '').toUpperCase()) && pos(d.niTTM));
const FINARM_WHY = 'זרוע מימון: החוב כולל הלוואות ללקוחות, ולכן לא נבדק. גם החוב של העסק עצמו לא נבדק כאן';
const ST = { pass: 'עובר', border: 'גבולי', fail: 'נכשל', na: 'חסר', info: 'מידע', skip: 'לא רלוונטי' };
const CHECKS = [
  { id: 'mcap', name: 'גודל החברה', types: 'vgs', must: 1, why: 'חברות קטנות מאוד נסחרות בדלילות, ויש עליהן פחות מידע אמין.', thr: () => `שווי שוק מעל ${T.minMcap} מיליון דולר`,
    run: c => c.x.mcap == null ? NA : { v: mil(c.x.mcap), s: c.x.mcap >= T.minMcap ? 'pass' : 'fail' } },
  { id: 'price', name: 'מחיר המניה', types: 'vgs', why: 'מניות במחיר נמוך מאוד הן לרוב חברות קטנות או במצוקה.', thr: () => `מעל ${T.priceMin} דולר`,
    run: c => !has(c.d.price) ? NA : { v: money(c.d.price), s: c.d.price >= T.priceMin ? 'pass' : 'border' } },
  { id: 'insider', name: 'ריכוז השליטה', types: 'vgs', why: 'כשבעלי עניין מחזיקים כמעט הכל, לבעלי מניות קטנים אין השפעה, והמניה דלה במסחר.', thr: () => `בעלי עניין מחזיקים פחות מ־${T.insiderHigh}%`,
    run: c => !has(c.d.insiderPct) ? NA : { v: c.d.insiderPct + '%', s: c.d.insiderPct < T.insiderHigh ? 'pass' : 'border' } },
  { id: 'decline', name: 'הרווח בשנה הבאה', types: 'vg', red: 1, why: 'אם הרווח צפוי לרדת, המכפיל הנוכחי נראה זול יותר ממה שהוא באמת.', thr: () => 'לא צפוי לרדת',
    run: c => { const d = c.d; if (has(d.niTTM) && d.niTTM <= 0) return SKIP('מפסידה כיום'); if (!pos(d.niTTM) || !has(d.ni1)) return NA; return { v: `${mil(d.ni1)} מול ${mil(d.niTTM)}`, s: d.ni1 >= d.niTTM ? 'pass' : 'fail' }; } },
  { id: 'stable', name: 'העסק לא נשחק', types: 'v', why: 'הכנסות ורווח שנמוכים בהרבה מהשיא יכולים להעיד על עסק שמאבד את מקומו.', thr: () => `הכנסות ורווח לא יותר מ־${T.stableTol}% מתחת לשיא`,
    run: c => { const d = c.d; if (!pos(d.revPeak) || !pos(d.niPeak) || !has(d.revTTM) || !has(d.niTTM)) return NA; const P = peakNi(d), a = d.revTTM / d.revPeak, b = P.cur / P.peak; return { note: P.note, v: `הכנסות ${pct(a, 0)}, רווח ${pct(b, 0)} מהשיא`, s: Math.min(a, b) >= 1 - T.stableTol / 100 ? 'pass' : 'border' }; } },
  { id: 'pyears', name: 'רווחיות לאורך זמן', types: 'v', why: 'רווחיות רצופה מראה שהעסק עמיד גם בשנים קשות.', thr: () => `${T.pyPass} שנים ומעלה. מתחת ל־${T.pyBorder} נכשל`,
    run: c => { if (has(c.d.niTTM) && c.d.niTTM <= 0) return { v: 'מפסידה', s: 'fail' }; if (!has(c.d.profitYears)) return NA; const p = c.d.profitYears;
      // הספק נותן רק כמה שנים אחורה: כשהחברה הרוויחה בכל השנים שיש בנתונים, לא מורידים לה על שנים שחסרות
      if (AUTO.on && AUTO.pyAvail && p >= AUTO.pyAvail && p < T.pyPass && p >= 4) return { v: `${p}, כל השנים שיש בנתונים`, s: 'pass' };
      return { v: String(p), s: p >= T.pyPass ? 'pass' : p >= T.pyBorder ? 'border' : 'fail' }; } },
  { id: 'lev', name: 'חוב', types: 'vg', must: 1, why: 'חוב גבוה מול הרווח מגדיל את הסיכון לפשיטת רגל או להנפקה בתנאים גרועים.', thr: () => `חוב פחות מזומן עד פי ${T.levPass} מהרווח השנתי. עד פי ${T.levBorder} גבולי`,
    run: c => { const d = c.d; if (finArm(d)) return SKIP(FINARM_WHY); if (d.method === 'bank') return SKIP(`${AUTO.on && AUTO.sic === 6211 ? 'בבנק השקעות ובברוקר' : 'בבנק'} החוב הוא חומר הגלם, ונמדדים ההון והתשואה עליו`); if (d.method === 'reit') return SKIP('בקרן נדל״ן החוב נמדד מול שווי הנכסים, ואין עדיין סף שנבדק'); if (!has(d.debt) || !has(d.cash)) return NA; const net = d.debt - d.cash; if (net <= 0) return { v: 'יותר מזומן מחוב', s: 'pass' }; if (!has(d.niTTM)) return NA; if (c.type === 'growth' && !pos(d.niTTM)) return SKIP('נבדק לפי המזומן עד הרווח'); const L = levNi(d), yr = L.y ? ' לפי הדוח השנתי' : ''; if (!pos(L.ni)) return { v: 'חוב בלי רווח' + yr, s: 'fail', note: L.note }; const r = net / L.ni; return { v: `פי ${r.toFixed(1)}${yr}`, note: L.note, s: r <= T.levPass ? 'pass' : r <= T.levBorder ? 'border' : 'fail' }; } },
  { id: 'growth', name: 'צמיחה בהכנסות', types: 'g', must: 1, why: 'הערכת השווי של חברת צמיחה נשענת על כך שהצמיחה תימשך.', thr: () => `${T.growthPass}% ומעלה. מ־${T.growthClass}% גבולי`,
    run: c => c.x.g == null ? NA : { v: c.x.g + '%', s: c.x.g >= T.growthPass ? 'pass' : c.x.g >= T.growthClass ? 'border' : 'fail' } },
  { id: 'first', name: 'מתי החברה תרוויח', types: 'g', red: 1, why: 'ככל שהרווח הראשון רחוק יותר, התחזית פחות אמינה.', thr: () => `תוך ${T.fpPass} שנים. שנה נוספת גבולי`,
    run: c => { const f = c.x.first; if (f == null) return c.x.f.slice(1).some(has) ? { v: 'אין רווח בתחזית', s: 'fail' } : NA; return { v: f === 0 ? 'כבר רווחית' : String(fyL(f)), s: f <= T.fpPass ? 'pass' : f <= T.fpPass + 1 ? 'border' : 'fail' }; } },
  { id: 'runway', name: 'מזומן עד הרווח', types: 'gs', must: 1, why: 'חברה שנגמר לה הכסף לפני שהיא מרוויחה נאלצת להנפיק מניות במחיר נמוך.', thr: () => `מזומן פי ${T.runPass} מסך ההפסדים הצפויים עד הרווח. פי 1 גבולי`,
    run: c => { if (c.x.need <= 0 && c.x.needKnown) { const D = c.d; if (lossNow(D) && has(D.cash) && pos(D.debtDue) && D.debtDue > D.cash) return { v: `אין הפסדים צפויים, אבל המזומן (${mil(D.cash)}) לא מכסה את החוב שנפרע בשנה (${mil(D.debtDue)})`, s: 'fail' }; return { v: 'אין הפסדים צפויים', s: 'pass' }; } if (!has(c.d.cash)) return NA; if (c.x.need <= 0) return NA; const due = has(c.d.debtDue) ? Math.max(0, c.d.debtDue) : null; const r = (c.d.cash - (due || 0)) / c.x.need; return { v: due ? `${mil(c.d.cash)} פחות ${mil(due)} חוב שנפרע בשנה, מול ${mil(c.x.need)}` : due === 0 ? `${mil(c.d.cash)} מול ${mil(c.x.need)}` : `${mil(c.d.cash)} מול ${mil(c.x.need)}. החוב שנפרע בשנה הקרובה לא ידוע, ולכן לא הורד`, s: c.x.first == null ? 'fail' : r >= T.runPass ? 'pass' : r >= 1 ? 'border' : 'fail' }; } },
  { id: 'narrow', name: 'ההפסדים מצטמצמים', types: 'g', red: 1, why: 'הפסד שלא קטן משנה לשנה מראה שהעסק עוד לא מצא דרך להרוויח.', thr: () => 'כל שנה הפסד קטן יותר, עד רווח',
    run: c => { const s = c.x.f; if (!has(s[0])) return has(c.d.niTTM) && c.d.niTTM >= 0 ? SKIP('לא מפסידה') : NA; if (s[0] >= 0) return SKIP('לא מפסידה'); let ok = true, n = 0; for (let i = 1; i <= 5 && has(s[i]); i++) { n++; if (s[i] <= s[i - 1]) { ok = false; break; } if (s[i] > 0) break; } return n ? { v: ok ? 'מצטמצמים' : 'לא מצטמצמים', s: ok ? 'pass' : 'fail' } : NA; } },
  { id: 'margin', name: 'שולי רווח צפויים', types: 'g', info: 1, why: 'שוליים נמוכים מאוד לעומת הסקטור מעידים שהתחזית אולי אופטימית.', thr: () => 'להשוות למתחרים',
    run: c => pos(c.d.rev2) && has(c.d.ni2) ? { v: pct(c.d.ni2 / c.d.rev2), s: 'info' } : NA },
  { id: 'sprofit', name: 'רווח בתחזית', types: 's', must: 1, why: 'בלי רווח צפוי אין על מה לבסס הערכת שווי.', thr: () => 'יש שנה רווחית בתחזית ל־5 שנים',
    run: c => c.x.last != null ? { v: fyLab(c.x.first || c.x.last), s: 'pass' } : c.x.f.slice(1).some(has) ? { v: 'אין', s: 'fail' } : NA },
  { id: 'floor', name: 'כמה מהמחיר מגובה במזומן', types: 's', when: c => c.d.biotech === 'yes', why: 'בביוטק, אם הניסוי נכשל, המזומן הוא מה שנשאר. ככל שהפער קטן, הסיכון קטן.', thr: () => `המחיר גבוה ממזומן נטו למניה בעד ${T.floorPass}%. מעל ${T.floorBorder}% נכשל`,
    run: c => { const d = c.d; if (!pos(d.price) || !has(d.cash) || !has(d.debt) || !pos(c.x.shares)) return NA; const nc = (d.cash - d.debt) / c.x.shares, v = (d.price - nc) / d.price * 100; return { v: v.toFixed(0) + '%', s: v <= T.floorPass ? 'pass' : v <= T.floorBorder ? 'border' : 'fail' }; } },
  { id: 'fcfq', name: 'תזרים חופשי מול רווח', types: 'vg', heavy: 1, why: 'רווח שלא הופך לכסף בקופה יכול להעיד על רווח מנופח, או על השקעות כבדות שימשיכו.', thr: () => '80% מהרווח ומעלה, לאורך השנים. מ־50% גבולי',
    run: c => c.d.method !== 'pe' ? SKIP(c.d.method === 'reit' ? 'בקרן נדל״ן הפחת מקטין את הרווח, ולכן ההשוואה לא מתאימה' : 'לא רלוונטי לבנק ולברוקר') : !has(c.d.fcfConv) ? NA : { v: c.d.fcfConv + '%', s: c.d.fcfConv >= 80 ? 'pass' : c.d.fcfConv >= 50 ? 'border' : 'fail' } },
  { id: 'ocfq', name: 'רווח שמגובה בתזרים מפעילות', types: 'vg', why: 'רווח שלא מגיע לקופה כמזומן, למשל כי הוא תקוע בלקוחות שעוד לא שילמו או במלאי, נוטה להתברר כרווח מנופח. בבדיקה לאחור לא נמצא לזה קשר לתשואה, ולכן המשקל שלו בציון רגיל.', thr: () => 'תזרים מפעילות של 100% מהרווח ומעלה, בשלוש השנים האחרונות. מ־80% גבולי',
    run: c => c.d.method !== 'pe' ? SKIP(c.d.method === 'reit' ? 'בקרן נדל״ן הפחת מקטין את הרווח, ולכן ההשוואה לא מתאימה' : 'לא רלוונטי לבנק ולברוקר') : !has(c.d.ocfConv) ? NA : { v: c.d.ocfConv + '%', s: c.d.ocfConv >= 100 ? 'pass' : c.d.ocfConv >= 80 ? 'border' : 'fail' } },
  { id: 'shares', name: 'רכישה עצמית או הנפקה', types: 'vg', why: 'חברה שמקטינה את מספר המניות מגדילה את החלק של כל משקיע, וחברה שמנפיקה מניות מקטינה אותו. בבדיקה לאחור לא נמצא לזה קשר לתשואה בשנה הבאה, ולאורך חמש שנים הקשר היה חלש.', thr: () => 'מספר המניות לא גדל. עד 2% בשנה גבולי',
    run: c => !has(c.d.dilution) ? NA : { v: (c.d.dilution === 0 ? 'לא השתנה' : c.d.dilution < 0 ? `קטן ב־${-c.d.dilution}% בשנה` : `גדל ב־${c.d.dilution}% בשנה`) + (has(DIL1) && Math.abs(DIL1 - c.d.dilution) >= 1 ? `, בממוצע בשנים האחרונות. בשנה האחרונה ${DIL1 === 0 ? 'לא השתנה' : `${DIL1 < 0 ? 'קטן' : 'גדל'} ב־${Math.abs(DIL1)}%`}` : ''), s: c.d.dilution <= 0 ? 'pass' : c.d.dilution <= 2 ? 'border' : 'fail' } },
  // בדף בקלוד אין מקור לשינוי בגורמי הסיכון (הוא נמדד מהמאגר של רשות ניירות הערך), ולכן השורה לא מוצגת שם
  { id: 'riskchg', name: 'שינוי בגורמי הסיכון בדוח השנתי', types: 'vg', when: () => MODE !== 'claude', why: 'חברה שמשנה הרבה את פרק גורמי הסיכון בדוח השנתי מדווחת לרוב על סיכון חדש או מחריף. בבדיקה לאחור, מניות שהשינוי אצלן עבר את הסף פיגרו ב־7 מתוך 10 שנים, אבל ההבדל לא מובהק. רק לחברות אמריקאיות.', thr: () => 'שינוי של עד 0.6% בניסוח ובנושאים עובר. עד 1.2% גבולי',
    run: c => !has(c.d.riskChg) ? NA : { v: `שינוי של ${c.d.riskChg}%`, s: c.d.riskChg <= 0.6 ? 'pass' : c.d.riskChg <= 1.2 ? 'border' : 'fail' } },
  { id: 'roic', name: 'תשואה על ההון המושקע', types: 'vg', why: 'חברה שמרוויחה הרבה על כל דולר שהיא משקיעה, שנה אחרי שנה, מחזיקה כנראה יתרון תחרותי אמיתי.', thr: () => '15% ומעלה, חציון השנים. מ־8% גבולי',
    run: c => c.d.method === 'bank' ? SKIP('נמדד לפי ההון העצמי') : c.d.method === 'reit' ? SKIP('בקרן נדל״ן השווי נמדד לפי התזרים מהנכסים') : !has(c.d.roic) ? NA : { v: c.d.roic + '%', s: c.d.roic >= 15 ? 'pass' : c.d.roic >= 8 ? 'border' : 'fail' } },
  { id: 'roe', name: 'תשואה על ההון העצמי', types: 'vg', when: c => c.d.method === 'bank', why: 'בבנק, בברוקר ובחברת ביטוח זה המדד המרכזי לרווחיות.', thr: () => '12% ומעלה, חציון השנים. מ־8% גבולי',
    run: c => !has(c.d.roe) ? NA : { v: c.d.roe + '%', s: c.d.roe >= 12 ? 'pass' : c.d.roe >= 8 ? 'border' : 'fail' } },
  { id: 'icov', name: 'כיסוי ריבית', types: 'vg', warn: 1, why: 'כמה פעמים הרווח התפעולי מכסה את הוצאות הריבית. כיסוי נמוך מסוכן כשהריבית עולה או כשהרווח יורד.', thr: () => 'פי 8 ומעלה. מפי 3 גבולי',
    run: c => c.d.method !== 'pe' ? SKIP(c.d.method === 'reit' ? 'בקרן נדל״ן הפחת מקטין את הרווח התפעולי, ולכן הכיסוי נראה נמוך מהמציאות' : 'לא רלוונטי לבנק ולברוקר') : has(c.d.intCov) ? { v: 'פי ' + c.d.intCov, s: c.d.intCov >= 8 ? 'pass' : c.d.intCov >= 3 ? 'border' : 'fail' } : has(c.d.debt) && has(c.d.cash) && c.d.debt <= c.d.cash ? { v: 'אין חוב נטו', s: 'pass' } : NA },
  { id: 'liq', name: 'נזילות לשנה הקרובה', types: 'vg', heavy: 1, why: 'נכסים שוטפים מול התחייבויות לשנה הקרובה. יחס נמוך מ־1 אומר שהחברה תלויה במימון חיצוני.', thr: () => 'פי 1.2 ומעלה. מפי 0.9 גבולי',
    run: c => finArm(c.d) ? SKIP('זרוע מימון: הנכסים וההתחייבויות השוטפים כוללים את המימון ללקוחות, ולכן לא נבדק') : c.d.method !== 'pe' ? SKIP('לא רלוונטי לענף הזה') : !has(c.d.curRatio) ? NA : { v: 'פי ' + c.d.curRatio, s: c.d.curRatio >= 1.2 ? 'pass' : c.d.curRatio >= 0.9 ? 'border' : 'fail' } },
  { id: 'dcfgap', name: 'שתי שיטות השווי', types: 'vg', ctx: 1, why: 'שווי לפי תזרים מזומנים בודק את השווי לפי מכפיל מכיוון אחר. פער גדול הוא סימן לבדוק את ההנחות.', thr: () => `פער של עד ${T.dcfGap}%`,
    run: c => { const v = c.val; if (v.method !== 'pe') return SKIP('שיטה אחרת לענף הזה'); if (v.dcf && v.dcf.neg) return { v: 'תזרים שלילי אחרי תגמול במניות', s: 'border' }; if (!v.dcf || !pos(v.fair)) return NA; const g = v.dcf.v / v.fair - 1; return { v: `${money(v.dcf.v)} מול ${money(v.fair)}`, s: Math.abs(g) <= T.dcfGap / 100 ? 'pass' : 'border' }; } },
  { id: 'ret', name: 'תשואה צפויה מול הנדרש', types: 'vgs', ctx: 1, why: 'האם המחיר היום מתגמל מספיק על הסיכון, לפי השווי ההוגן. בבדיקה לאחור על 2015 עד 2023, מחיר מול שווי הוגן לא ניבא תשואה בעקביות, ולכן זה מוצג כהקשר ולא קובע את המסקנה.', thr: c => `${pct(c.val.h, 0)} לשנה. עד ${T.watch}% מעל השווי ההוגן: מעקב`,
    run: c => { const v = c.val; if (v.noProfit) return { v: `אין רווח צפוי ב־${fyLab(v.year || 2)}`, s: 'fail', noProfit: 1 }; if (v.annual == null) return NA; return { v: `${pct(v.annual)} לשנה`, s: v.pass ? 'pass' : v.gap != null && v.gap <= T.watch / 100 ? 'border' : 'fail' }; } }
];

function analyze(d, q, S) {
  const x = derive(d);
  const auto = classify(d, x);
  const type = S.typeSel === 'auto' ? auto : S.typeSel;
  const risk = type ? riskLevel(type, q) : null;
  const val = valuation(d, x, type, q, risk);
  if (type && val.fair != null) { const vb = valuation(d, x, type, q, risk, 'bear'), vu = valuation(d, x, type, q, risk, 'bull'); val.scen = { bear: vb.fair, base: val.fair, bull: vu.fair }; }
  const res = { d, x, q, S, type, auto, risk, val, rows: [], qrows: [] };
  if (!type) return res;
  const c = { d, x, q, val, type };
  const tc = TCODE[type];
  for (const k of CHECKS) {
    if (!k.types.includes(tc) || (k.when && !k.when(c))) continue;
    let r; try { r = k.run(c); } catch (e) { r = NA; }
    res.rows.push({ id: k.id, name: k.name, v: r.v, s: r.s, ...(r.note ? { note: r.note } : {}), must: !!k.must || (k.ctx && r.noProfit), red: !!k.red, bonus: !!k.bonus, info: !!k.info, heavy: !!k.heavy, warn: !!k.warn, ctx: !!k.ctx && !r.noProfit, thr: k.thr(c), why: k.why });
  }
  for (const qq of CONFIG.questions) {
    if (qq.prem || !qq.types.includes(tc)) continue;
    const a = q[qq.id] || 'unk';
    const aw = a !== 'unk' && S.qwhy && S.qwhy[qq.id];
    const lowc = a !== 'unk' && !!(S.low && S.low.includes(qq.id));
    // עזיבה של מנהל: מעבר מתוכנן שהוכרז מראש נחשב גבולי, ועזיבה לא צפויה נשארת נכשלת
    const hand = a === 'no' && S.hand ? S.hand[qq.id] || '' : '';
    res.qrows.push({ q: 1, id: qq.id, a, lowc, hand, ev: aw ? String(aw).trim() : '', light: !!(S.light && S.light.includes(qq.id)), name: qq.text, v: (a === 'yes' ? 'כן' : a === 'no' ? 'לא' : 'לא ידוע') + (hand === 'planned' ? ' (מעבר מתוכנן)' : '') + (lowc ? ' (ביטחון נמוך)' : aw ? ' (מוערך)' : ''), s: lowc ? (a === 'no' && qq.bonus ? 'na' : 'border') : a === 'yes' ? 'pass' : a === 'no' ? (qq.bonus ? 'na' : hand === 'planned' ? 'border' : qq.must || qq.red ? 'fail' : 'border') : 'na', must: !!qq.must, red: !!qq.red, bonus: !!qq.bonus, why: aw ? `${S.qsrc === 'claude' && (!S.clq || S.clq.includes(qq.id)) ? 'הערכת Claude' : 'מוערך אוטומטית'}: ${aw}` : qq.why });
  }
  const all = res.rows.concat(res.qrows);
  let got = 0, max = 0;
  const isQ = new Set(res.qrows);
  for (const r of all) {
    // שאלה שלא נענתה לא נספרת בציון: לא מקבלת נקודות ולא מורידה נקודות
    if (r.info || r.warn || r.ctx || r.s === 'na' || r.s === 'skip') continue;
    const w = r.must ? CONFIG.weights.must : r.heavy ? CONFIG.weights.heavy : r.bonus ? CONFIG.weights.bonus : CONFIG.weights.normal;
    max += w; got += w * (r.s === 'pass' ? 1 : r.s === 'border' ? 0.5 : 0);
  }
  res.score = max ? Math.round(got / max * 100) : null;
  const why = [];
  const mustFail = all.filter(r => r.must && r.s === 'fail');
  // כישלון בבדיקה חיונית: חצי מהציון (מ־0.9.41). כך הציון תמיד 50 או פחות, והסדר בין החברות שנכשלו נשמר. ב־0.9.40 הייתה כאן תקרה של 50
  if (mustFail.length && has(res.score)) { res.scoreFull = res.score; res.score = Math.round(res.score / 2); }
  const otherFail = all.filter(r => !r.must && !r.warn && !r.ctx && r.s === 'fail');
  const warnFail = all.filter(r => r.warn && r.s === 'fail');
  const open = all.filter(r => (r.must || r.red) && r.s === 'na' && !(S.ignoreUnk && res.qrows.includes(r)));
  res.unasked = S.ignoreUnk ? res.qrows.filter(r => r.s === 'na' && !r.bonus).length : 0;
  const retRow = res.rows.find(r => r.id === 'ret');
  if (mustFail.length) {
    res.verdict = { v: 'לא עומדת בכללים', c: 'v-out' };
    res.lead = 'החברה נכשלה בבדיקה חיונית.';
    mustFail.forEach(r => why.push(concern(r)));
  } else if (otherFail.length || open.length) {
    res.verdict = { v: 'דורשת בדיקה', c: 'v-deep' };
    res.lead = 'החברה לא נכשלה בבדיקה חיונית, אבל יש סימני שאלה שכדאי לבדוק.';
    otherFail.forEach(r => why.push(`סימן אזהרה: ${concern(r)}`));
    if (open.length) why.push(`כדאי לבדוק (${open.length}): ${open.slice(0, 3).map(toCheck).join('; ')}${open.length > 3 ? `, ועוד ${open.length - 3} בטבלת הבדיקות` : ''}`);
  } else {
    res.verdict = { v: 'עומדת בכללים', c: 'v-buy' };
    // המחיר מול השווי ההוגן מוצג כהקשר בלבד: בבדיקה לאחור הוא לא ניבא תשואה בעקביות
    const ctx = !retRow || !pos(val.fair) || retRow.s === 'na' ? '' : retRow.s === 'pass'
      ? ` גם המחיר נמוך מהשווי ההוגן לפי החישוב, ${money(val.fair)}.`
      : ` המחיר מעל השווי ההוגן לפי החישוב, ${money(val.fair)}. זה מוצג כהקשר בלבד, כי בבדיקה לאחור מחיר מול שווי הוגן לא ניבא תשואה בעקביות.${val.impl && pos(res.d && res.d.price) && res.d.price > val.fair * 1.3 ? ' ' + implTxt(val, res.d) : ''}`;
    res.lead = 'העסק עבר את הבדיקות.' + ctx;
  }
  // שאלות חשובות שלא נענו: המסקנה לא עולה על מעקב
  res.unknownKey = S.ignoreUnk ? res.qrows.filter(r => (r.must || r.red) && (r.s === 'na' || r.lowc) && !r.light).length : 0;
  res.lowc = res.qrows.filter(r => r.lowc).length;
  // שאלות חשובות בלי תשובה, ושאלות חשובות שנענו בביטחון נמוך, נספרות בנפרד
  res.keyNa = S.ignoreUnk ? res.qrows.filter(r => (r.must || r.red) && r.s === 'na' && !r.light).length : 0;
  res.keyLow = S.ignoreUnk ? res.qrows.filter(r => (r.must || r.red) && r.lowc && r.s !== 'na' && !r.light).length : 0;
  res.lightOpen = S.ignoreUnk ? res.qrows.filter(r => r.s === 'na' && r.light && !r.bonus).map(toCheck) : [];
  if (res.unknownKey && res.verdict.c === 'v-buy') {
    res.verdict = { v: 'גבולית', c: 'v-watch' };
    // שם השאלה הפתוחה במשפט עצמו, כדי שיהיה ברור מה לבדוק
    const kn = res.qrows.filter(r => (r.must || r.red) && (r.s === 'na' || r.lowc) && !r.light).map(r => `״${(Q_TEXT[r.id] || {}).short || r.name}״`);
    res.lead = res.unknownKey === 1 ? `המספרים עומדים בכללים, אבל שאלה חשובה אחת על העסק לא נבדקה או נענתה בביטחון נמוך: ${kn[0]}. כדאי לבדוק אותה.` : `המספרים עומדים בכללים, אבל ${res.unknownKey} שאלות חשובות על העסק לא נבדקו או נענו בביטחון נמוך: ${kn.join(', ')}. כדאי לבדוק אותן.`;
  }
  warnFail.forEach(r => why.push(`לתשומת לב: ${concern(r)}`));
  // בדיקת סבירות: שווי הוגן רחוק מאוד מהמחיר הוא כמעט תמיד נתון חריג, לא הערכת שווי
  const fp = pos(val.fair) && pos(res.d && res.d.price) ? val.fair / res.d.price : null;
  // מחיר גבוה מאוד מהשווי כשהנתונים תקינים (יש צמיחה שהמחיר מניח, והרווח בדוחות לא נמוך מהתחזית): זו מניה יקרה לפי הכללים, לא תקלה
  // גם כשהרווח בדוחות נמוך זמנית, אם השווי חושב מהתחזיות והתזרים חיובי, זו מניה יקרה לפי הכללים ולא בעיה בנתונים
  const pricey = fp != null && fp < 0.2 && val.impl && !val.impl.over && (!val.gaapLow || (val.dcf && !val.dcf.neg));
  if (pricey) {
    if (!String(res.lead).includes('המחיר מניח')) res.lead += ` השווי לפי הכללים, ${money(val.fair)}, רחוק מאוד מהמחיר. ${implTxt(val, res.d)}`;
    why.push('המחיר גבוה מאוד מהשווי לפי הכללים, כי הוא מניח צמיחה שהכללים לא מקבלים');
  }
  const anT = ANALYST && pos(ANALYST.target) ? ANALYST.target : null, epsNow = pos(res.d && res.d.niTTM) && pos(res.d.shares) ? res.d.niTTM / res.d.shares : null;
  if (!pricey && fp != null && fp > 1.5 && fp <= 5 && anT && val.fair > anT * 1.5) why.push(`לתשומת לב: השווי נשען על תחזית רווח גבוהה מאוד${pos(val.eps) && epsNow && val.eps / epsNow >= 1.5 ? `, פי ${(val.eps / epsNow).toFixed(1)} מהרווח בשנה האחרונה` : ''}, והוא גבוה בהרבה ממחיר היעד הממוצע של האנליסטים, ${money(anT)}`);
  if (!pricey && fp != null && (fp < 0.2 || fp > 5)) {
    res.dataIssue = true;
    if (res.verdict.c !== 'v-out') res.verdict = { v: 'דורשת בדיקה', c: 'v-deep' };
    res.lead = `השווי ההוגן שיצא, ${money(val.fair)}, רחוק מאוד מהמחיר, ${money(res.d.price)}. זה כמעט תמיד סימן לנתון חריג, למשל רווח שירד בשנה אחת בגלל הוצאה חד־פעמית, ולא להערכת שווי. כדאי לבדוק את הרווח והתחזיות בעריכה למטה.`;
    why.unshift('בעיה בנתונים: השווי ההוגן רחוק מהמחיר ביותר מפי 5, ולכן הוא לא מוצג כהקשר למסקנה');
  }
  res.why = why;
  res.strengths = all.filter(r => r.s === 'pass' && !r.info).sort((a, b) => (b.must - a.must)).slice(0, 6);
  res.risks = all.filter(r => !r.ctx && (r.s === 'border' || (r.s === 'fail' && !r.must && !r.red)));
  res.reds = all.filter(r => r.s === 'fail' && (r.must || r.red));
  return res;
}

/* ---------- ניסוח סימני אזהרה ---------- */
// לכל שאלה: שם קצר, מה הבעיה כשהתשובה "לא", ומה לבדוק כשאין תשובה
const Q_TEXT = {
  competence: { short: 'הבנת העסק', flag: 'העסק לא מובן מספיק, ולכן קשה לזהות מתי התחזיות שגויות', ask: 'האם ברור איך החברה מרוויחה' },
  oneTime: { short: 'אירועים חד־פעמיים', flag: 'הרווח כולל אירוע חד־פעמי, ולכן המכפיל והתחזית עלולים להיות מעוותים', ask: 'האם הרווח האחרון כולל אירוע חד־פעמי' },
  noDependence: { short: 'תלות בלקוח אחד', flag: 'יש תלות בלקוח או בחוזה אחד, ואובדנו יכול למחוק חלק גדול מההכנסות', ask: 'האם יש תלות בלקוח או בחוזה אחד' },
  aiSafe: { short: 'איום טכנולוגי', flag: 'טכנולוגיה חדשה מאיימת להחליף את המוצר, והרווחים עלולים להישחק מהר מהתחזית', ask: 'האם טכנולוגיה חדשה מאיימת להחליף את המוצר' },
  founderStays: { short: 'עזיבת מנהל מרכזי', flag: 'מנהל מרכזי שהוביל את ההצלחה עוזב, ואי־הוודאות גדלה', ask: 'האם מנהל מרכזי עוזב' },
  cyclical: { short: 'מחזוריות', flag: 'הענף מחזורי והרווח האחרון אולי בשיא המחזור, ולכן השווי ההוגן עלול להיות גבוה מדי', ask: 'האם הענף מחזורי והרווח האחרון בשיא המחזור' },
  fcNotWorse: { short: 'כיוון התחזיות', flag: 'תחזיות האנליסטים ירדו בחודשים האחרונים, וזה מקדים לרוב ירידה ברווח ובמחיר', ask: 'האם תחזיות האנליסטים ירדו בחודשים האחרונים' },
  predictable: { short: 'יציבות הדוחות', flag: 'ההכנסות והרווחים לא צפויים, ולכן הערכת השווי פחות אמינה', ask: 'האם היו הפתעות גדולות בדוחות האחרונים' },
  noJump: { short: 'צמיחה מרכישות', flag: 'הצמיחה ברווח באה בעיקר מרכישת חברות ולא מהעסק עצמו', ask: 'האם הצמיחה ברווח באה בעיקר מרכישות' },
  noDivTrap: { short: 'כיסוי הדיבידנד', flag: 'הדיבידנד גבוה מהרווח, ולכן הוא עלול להיחתך', ask: 'האם הדיבידנד מכוסה ברווח' },
  leader: { short: 'יתרון תחרותי', flag: 'אין לחברה יתרון תחרותי ברור, ולכן הרווחים פחות מוגנים', ask: 'האם יש לחברה יתרון תחרותי ברור' },
  momentum: { short: 'קצב ההכנסות', flag: 'הצמיחה בהכנסות נעצרה ברבעונים האחרונים, וזה מקדים לרוב האטה ברווח', ask: 'האם הצמיחה בהכנסות נעצרה ברבעונים האחרונים' },
  noInsiderSale: { short: 'מכירות של מנהלים', flag: 'מנהלים ובעלי עניין מכרו הרבה מניות לאחרונה', ask: 'האם מנהלים ובעלי עניין מכרו הרבה מניות לאחרונה' },
  insiderBuy: { short: 'קניות של מנהלים', flag: '', ask: 'האם מנהלים קנו מניות לאחרונה' },
  product: { short: 'מוצר בשוק', flag: 'המוצר לא צפוי להכניס כסף בתוך שנתיים, ולכן כל התחזית היא השערה', ask: 'האם המוצר יגיע לשוק בתוך שנתיים' },
  noDilution: { short: 'מימון עד הרווח', flag: 'אין מימון עד הרווח, ולכן צפויה הנפקה שתקטין את חלקה של כל מניה', ask: 'האם יש מימון עד הרווח בלי הנפקה גדולה' },
  mgmt: { short: 'ניסיון ההנהלה', flag: 'להנהלה אין ניסיון מוכח בתחום', ask: 'האם להנהלה יש ניסיון מוכח בתחום' }
};
// בדיקות מספריות: מה הבעיה כשהן נכשלות
const CHK_FLAG = {
  decline: 'הרווח צפוי לרדת בשנה הבאה, ולכן המכפיל נראה זול יותר ממה שהוא',
  stable: 'ההכנסות או הרווח רחוקים מהשיא, ואולי העסק מאבד את מקומו',
  pyears: 'החברה לא הייתה רווחית מספיק שנים ברצף',
  lev: 'החוב גבוה ביחס לרווח',
  growth: 'הצמיחה בהכנסות איטית מדי לחברת צמיחה',
  first: 'הרווח הראשון רחוק, ולכן התחזית פחות אמינה',
  runway: 'המזומן לא מספיק עד שהחברה תרוויח, ולכן צפויה הנפקה',
  narrow: 'ההפסדים לא מצטמצמים משנה לשנה',
  sprofit: 'אין שנה רווחית בתחזית',
  floor: 'רק חלק קטן מהמחיר מגובה במזומן',
  mcap: 'החברה קטנה מאוד',
  price: 'מחיר המניה נמוך מאוד',
  insider: 'בעלי עניין מחזיקים כמעט את כל המניות',
  ret: 'התשואה הצפויה נמוכה מהנדרש לרמת הסיכון'
};
const estOf = r => r.ev || (typeof r.why === 'string' && r.why.startsWith('מוערך אוטומטית: ') ? r.why.slice(16) : '');
// שורה של שאלה על העסק: לפי התשובה בפועל, עם הראיה על החברה עצמה כשיש, ובלי להציג בעיה כעובדה כשהתשובה לא ודאית
// מקצר טקסט בלי לחתוך באמצע מילה: עד סוף המשפט האחרון שנכנס, ואם אין כזה, עד סוף מילה עם שלוש נקודות
function clip(t, n) {
  t = String(t ?? '').trim(); if (t.length <= n) return t;
  const c = t.slice(0, n + 1), se = Math.max(...[...c.matchAll(/[.!?](?=\s)/g)].map(m => m.index), -1);
  if (se >= n * 0.4) return c.slice(0, se + 1);
  const sp = c.lastIndexOf(' ', n);
  return (sp >= n * 0.5 ? c.slice(0, sp) : c.slice(0, n)).replace(/[\s,;:־-]+$/, '') + '…';
}
function qLine(r, n = 230) {
  const qt = Q_TEXT[r.id] || {}, ev = clip(String(estOf(r) || '').trim(), n).replace(/(?<!\.\.)[\s.]+$/, '');
  if (r.a === 'yes') return r.lowc ? `לא נמצאה בעיה, אבל הביטחון בתשובה נמוך${ev ? `: ${ev}` : ''}` : ev || r.v;
  if (r.hand === 'planned') return `מעבר מתוכנן שהוכרז מראש${ev ? `: ${ev}` : ''}`;
  const pre = r.hand === 'unexpected' ? 'עזיבה לא מתוכננת: ' : '';
  if (ev) return pre + ev + (r.lowc ? ' (הביטחון בתשובה נמוך)' : '');
  const f = qt.flag || r.name;
  return pre + (r.lowc ? `ייתכן ש${f.split(',')[0]}, אבל הביטחון בתשובה נמוך` : f);
}
// מה הבעיה, במשפט אחד
function concern(r) {
  if (r.q) return qLine(r);
  const f = CHK_FLAG[r.id];
  return f ? `${f} (${r.v})` : `${r.name}: ${r.v}`;
}
// מה כדאי לבדוק כשאין תשובה
function toCheck(r) {
  const qt = r.q && Q_TEXT[r.id];
  return qt ? qt.ask : `${r.name} (חסרים נתונים)`;
}
// מספרים ומילים באנגלית בתוך טקסט עברי: כל קטע כזה מבודד בכיוון משמאל לימין, והטקסט סביבו נשאר מימין לשמאל.
// אות עברית שצמודה במקף למספר או למילה (כ-478, ב-13%, ו-iPad) מקבלת מקף עברי, כדי שהמקף לא ייקרא כסימן מינוס.
// קטעים משמאל לימין בתוך עברית: מילה באנגלית (גם כמה מילים ברצף), וכל מילה שלמה בלי רווח ובלי אותיות עבריות שיש בה ספרה:
// מספר, אחוז, סכום, תאריך, יחס (10:1), שבר (1/3), שעה (16:30), טווח (5-7%, 25-26.10.2026), 10b5-1, 10-for-1.
// סוגריים וסימני פיסוק בקצוות נשארים בצד העברי, כדי שיתהפכו כמו שצריך. תחילית עברית עם מקף (ב־21%) לא נכנסת לקטע
const NUM_RE = /[A-Za-z][\w&.'’\/+-]*(?:[ \u00A0]+[$₪€]?[\w&.'’\/+$%-]*[A-Za-z0-9%])*|[^\s\u0590-\u05FF]*\d[^\s\u0590-\u05FF]*/g;
// מפרק טקסט לקטעים: מספר או מילה באנגלית (קטע משמאל לימין) והטקסט העברי שביניהם
function numChunks(s) {
  s = String(s ?? '—').replace(/([\u05D0-\u05EA])[-–](?=\S)/g, '$1\u05BE');
  const out = []; let i = 0;
  for (const m of s.matchAll(NUM_RE)) {
    // מקף או לוכסן בין מספר למילה בעברית (12-חודשי, 10%/שנה, שנה/10%) שייכים לצד העברי, כדי שיישארו בין המילה למספר.
    // מקף רגיל בתחילת קטע הוא תמיד מינוס: מקף שבא אחרי אות עברית כבר הוחלף למעלה במקף עברי (ב־-12%, ל־(-5%), שנה/-3%).
    const heb = ch => /[\u05D0-\u05EA\u05BE]/.test(ch || '');
    const lead = (m[0].match(heb(s[m.index - 1]) ? /^[(\[{"'«“:;,\/]+/ : /^[(\[{"'«“:;,]+/) || [''])[0];
    let w = m[0].slice(lead.length).replace(/[.,;:!?)\]}"'»”]+$/, '');
    if (heb(s[m.index + lead.length + w.length])) w = w.replace(/[-–\/]+$/, '');
    if (!/\d|[A-Za-z]/.test(w)) continue;
    const at = m.index + lead.length;
    if (at > i) out.push([s.slice(i, at), 0]);
    out.push([w, 1]); i = at + w.length;
  }
  if (i < s.length) out.push([s.slice(i), 0]);
  return out;
}
function B(s) { return numChunks(s).map(([t, n]) => n ? `<bdi dir="ltr" class="num">${esc(t)}</bdi>` : esc(t)).join(''); }
// טקסט פשוט (הדוח המועתק): סימן כיוון אחד (U+200E) רק לפני מינוס או פלוס, כדי שהסימן יישאר צמוד למספר גם אחרי הדבקה.
// מספר בלי סימן מוצג נכון בטקסט פשוט גם בלי כלום, ולכן אין תווים נסתרים אחרים שישברו כותרת או יופיעו כסמלים בוורד ובאקסל
function BT(s) { return String(s ?? '—').replace(/([\u05D0-\u05EA])[-–](?=\S)/g, '$1\u05BE').replace(/(^|[^\dA-Za-z\u05D0-\u05EA%])([-−+][$₪€]?\d)/g, '$1\u200E$2'); }
// שורה של HTML שכבר בנויה: עוטף מספרים רק בטקסט שמחוץ לתגיות ומחוץ לקטעי מספר קיימים
function BH(h) {
  let depth = 0;
  return String(h).split(/(<[^>]*>|&[#\w]+;)/).map(p => {
    if (/^</.test(p)) { if (/^<bdi\b/i.test(p)) depth++; else if (/^<\/bdi>/i.test(p)) depth--; return p; }
    if (!p || /^&[#\w]+;$/.test(p) || depth > 0) return p;
    return numChunks(p).map(([t, n]) => n ? `<bdi dir="ltr" class="num">${t}</bdi>` : t).join('');
  }).join('');
}
const ST_ORDER = { fail: 0, border: 1, pass: 2, na: 3 };

/* ---------- גרפים ---------- */
// מיליוני דולרים בקיצור: מעל אלף מיליארד בטריליונים ($1.1T), כי ״$1100B״ קשה לקריאה
const big = v => v == null || !isFinite(v) ? '—' : Math.abs(v) >= 999500 ? (v < 0 ? '-' : '') + '$' + String(+(Math.abs(v) / 1e6).toFixed(2)) + 'T' : Math.abs(v) >= 1000 ? (v < 0 ? '-' : '') + '$' + (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1) + 'B' : (v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(0) + 'M';
function hbars(items, fmt) {
  const ok = items.filter(i => has(i.v));
  if (!ok.length) return '<p class="small">אין מספיק נתונים.</p>';
  const mx = Math.max(...ok.map(i => Math.abs(i.v))) || 1;
  return items.map(i => `<div class="hb ${i.c || ''}"><span>${esc(i.l)}</span><span class="tr"><i style="width:${has(i.v) ? Math.max(2, Math.abs(i.v) / mx * 100).toFixed(1) : 0}%"></i></span><span class="v num">${esc(has(i.v) ? fmt(i.v) : '—')}</span></div>`).join('');
}
function ringSVG(score) {
  const r = 26, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, score || 0));
  return `<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" fill="none" stroke-width="7" style="stroke:color-mix(in srgb,var(--mute) 18%,transparent)"/><circle cx="32" cy="32" r="${r}" fill="none" stroke-width="7" stroke-linecap="round" transform="rotate(-90 32 32)" stroke-dasharray="${(c * p / 100).toFixed(1)} ${c.toFixed(1)}" style="stroke:var(--blue)"/></svg>`;
}
// סכום הרבעונים שכבר דווחו בשנת הכספים שאחרי השנה האחרונה בדוחות השנתיים. בלי רבעונים: null
function ytdOf(lastY) {
  if (!lastY || !Array.isArray(QTR) || !QTR.length) return null;
  const yy = lastY + 1, s = fyEnd(lastY, FISC.m).getTime(), e = fyEnd(yy, FISC.m).getTime();
  const qs = QTR.filter(q => { const t = Date.parse(q.end); return isFinite(t) && t > s + 20 * DAY && t <= e + 20 * DAY; });
  if (!qs.length || qs.length > 3) return null;
  const sum = k => qs.every(q => has(q[k])) ? qs.reduce((t, q) => t + q[k], 0) : null;
  const rev = sum('rev'), ni = sum('ni');
  return has(rev) || has(ni) ? { y: yy, k: qs.length, rev, ni } : null;
}
function trendData(d) {
  const rows = [];
  if (HIST && HIST.length) for (const h of HIST) rows.push({ y: String(h.y), rev: h.rev, ni: h.ni });
  else if (has(d.revTTM) || has(d.niTTM)) rows.push({ y: 'שנה אחרונה', rev: d.revTTM, ni: d.niTTM });
  let lastY = HIST && HIST.length ? HIST[HIST.length - 1].y : Y;
  // השנה שכבר דווחה ברבעונים אבל עוד לא בדוח השנתי: ארבעת הרבעונים האחרונים
  if (HIST && HIST.length && TTMY && TTMY > lastY && TTMY <= Y && (has(d.revTTM) || has(d.niTTM))) { rows.push({ y: String(TTMY), rev: d.revTTM, ni: d.niTTM }); lastY = TTMY; }
  // השנה הנוכחית: מה שכבר דווח ברבעונים שלה (1 עד 3), מול התחזית לכל השנה
  const ytd = ytdOf(HIST && HIST.length ? lastY : null);
  for (let i = 0; i <= 5; i++) {
    const yy = fyL(i); if (yy <= lastY) continue;
    const ni = i >= 1 && has(d['ni' + i]) ? d['ni' + i] : NIF && has(NIF[yy]) ? NIF[yy] : null;
    const rev = i === 2 && has(d.rev2) ? d.rev2 : REVF && has(REVF[yy]) ? REVF[yy] : null;
    const yt = ytd && ytd.y === yy ? ytd : null;
    if (has(ni) || has(rev) || yt) rows.push(Object.assign({ y: String(yy), rev, ni, f: true }, yt ? { ytd: { k: yt.k, rev: yt.rev, ni: yt.ni } } : {}));
  }
  if (ytd && !rows.some(r => r.ytd)) rows.push({ y: String(ytd.y), rev: null, ni: null, f: true, ytd: { k: ytd.k, rev: ytd.rev, ni: ytd.ni } });
  // עד 6 שנים בגרף, כדי שהמספרים יישארו קריאים: השנים הישנות יורדות קודם
  while (rows.length > 6 && rows.length > 2 && !rows[0].f && !rows[1].f) rows.shift();
  return rows;
}
// גרף הכנסות ורווח: נבנה ברוחב האמיתי של המקום (פיקסל לפיקסל), כדי שהטקסט יישאר באותו גודל בטלפון ובמחשב
const barPath = (x, y, w, h, up) => { const r = Math.min(4, w / 2, h); if (h <= 0) return ''; return up
  ? `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
  : `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`; };
function colsSVG(rows, W = 340, mt) {
  const vals = rows.flatMap(r => [r.rev, r.ni, r.ytd && r.ytd.rev, r.ytd && r.ytd.ni]).filter(has);
  const n = rows.length; if (!n || !vals.length) return '';
  // המספרים של כל השנים, גם התחזיות, כתובים מתחת לגרף, כל אחד מתחת לשנה שלו. תווית מעל העמודות רק בשנה שחלק ממנה כבר דווח, עם מה שדווח ומה שצפוי
  const yi = rows.findIndex(r => r.ytd);
  const labOrder = yi >= 0 ? [yi] : [];
  // התוויות של שנה מסודרות זו מעל זו, מעל העמודות שמתחתיהן, עם נקודה בצבע של העמודה. כך הן לא נוגעות בעמודה שכנה
  // ולא יוצאות מהגרף, בכל רוחב. LH: גובה שורה, TW: רוחב משוער של תו בגודל 12 מודגש
  const LH = 15, TW = 7.2, DOT = 12, top = yi >= 0 ? 8 + 2 * LH + 4 : 8, tb = 40, bot = (yi >= 0 ? 42 : 28) + tb, H = yi >= 0 ? 268 : 224;
  const mx = Math.max(0, ...vals), mn = Math.min(0, ...vals), span = (mx - mn) || 1;
  const y0 = top + (mx / span) * (H - top - bot), sc = (H - top - bot) / span;
  const gw = W / n, bw = Math.max(6, Math.min(26, gw / 3.2)), gap = 2;
  const fmtY = r => r.y + (r.f ? '*' : '');
  const bars = [];
  const bar = (i, k, v, x, f, base) => { const b0 = base || 0, h = Math.max(1, Math.abs(v - b0) * sc), up = v >= 0, y = up ? y0 - Math.abs(v) * sc : y0 + Math.abs(b0) * sc;
    bars.push({ i, k, v, x, y: up ? y : y, h, f, up, part: !!base }); };
  rows.forEach((r, i) => { const cx = gw * i + gw / 2;
    [['rev', -bw / 2 - gap / 2], ['ni', bw / 2 + gap / 2]].forEach(([k, dx]) => { const v = r[k], a = r.ytd ? r.ytd[k] : null, x = cx + dx - bw / 2;
      // מה שדווח עד כה מלא, וההשלמה לתחזית מקווקוות מעליו. כשהדיווח כבר עבר את התחזית: רק הדיווח.
      // רווח והפסד בכיוונים הפוכים לא נערמים: כל אחד בצד שלו של קו האפס
      if (has(a) && has(v) && a * v > 0 && Math.abs(a) < Math.abs(v)) { bar(i, k, a, x, false); bar(i, k, v, x, true, a); }
      else if (has(a) && has(v) && a * v > 0) bar(i, k, a, x, false);
      else { if (has(a)) bar(i, k, a, x, false); if (has(v)) bar(i, k, v, x, !!r.f); } }); });
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc('הכנסות ורווח לפי שנים: ' + rows.map(r => `${fmtY(r)} הכנסות ${big(r.rev)}, רווח ${big(r.ni)}${r.ytd ? `, עד כה ב־${r.ytd.k} רבעונים: הכנסות ${big(r.ytd.rev)}, רווח ${big(r.ytd.ni)}` : ''}`).join('; '))}">`;
  s += `<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="c-base"/>`;
  for (const b of bars) { const r = rows[b.i];
    const c = (b.k === 'ni' && b.v < 0 ? 'c-loss' : b.k === 'rev' ? 'c-rev' : 'c-ni') + (b.f ? ' c-f' : '');
    // החלק המלא שמתחתיו יש השלמה: בלי עיגול בקצה, כדי ששני החלקים ייראו כעמודה אחת
    const sub = r.ytd && !b.f && bars.some(o => o.i === b.i && o.k === b.k && o.part);
    const d0 = sub ? `M${b.x},${b.y}h${bw}v${b.h}h${-bw}Z` : barPath(b.x, b.y, bw, b.h, b.up);
    s += `<path d="${d0}" class="${c}"><title>${esc(r.y)} ${b.k === 'rev' ? 'הכנסות' : 'רווח'}${r.ytd && !b.f ? ' עד כה' : ''}: ${esc(big(b.v))}</title></path>`; }
  // תוויות לפי הסדר: קבוצה שנוגעת ברוחב בקבוצה שכבר הונחה לא מוצגת (המספרים שלה בנגיעה)
  const placed = [];
  const itemsOf = r => { const t = r.ytd;
    return [['rev', r.rev], ['ni', r.ni]].map(([k, v]) => { const a = t ? t[k] : null;
      if (has(a)) return { k, v: a, t: has(v) && (a * v < 0 || Math.abs(a) < Math.abs(v)) ? `${big(a)} / ${big(v)}` : big(a) };
      return has(v) ? { k, v, t: big(v) } : null; }).filter(Boolean); };
  for (const i of labOrder) { const r = rows[i], cx = gw * i + gw / 2;
    const items = itemsOf(r); if (!items.length) continue;
    const w = DOT + Math.max(...items.map(it => mt ? mt(it.t) : it.t.length * TW));
    // מרכז הקבוצה: מעל העמודה, אבל בתוך גבולות הגרף
    const gx = Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, cx));
    const x0 = gx - w / 2 - 3, x1 = gx + w / 2 + 3;
    // הגובה: מעל כל עמודה (בכל שנה) שהקבוצה נמצאת מעליה, ומעל הקו האפס
    const yTop = Math.min(y0, ...bars.filter(b => b.v > 0 && b.x < x1 && b.x + bw > x0).map(b => b.y)) - 5;
    const yA = yTop - (items.length - 1) * LH - 12, yB = yTop + 4;
    if (placed.some(p => p[0] < x1 && x0 < p[1] && p[2] < yB && yA < p[3])) continue;
    placed.push([x0, x1, yA, yB]);
    items.forEach((it, j) => {
      const ty = yTop - (items.length - 1 - j) * LH, lx = gx - w / 2;
      s += `<circle cx="${(lx + 4).toFixed(1)}" cy="${(ty - 4).toFixed(1)}" r="3.5" class="${it.k === 'ni' && it.v < 0 ? 'c-loss' : it.k === 'rev' ? 'c-rev' : 'c-ni'}"/>`;
      s += `<text x="${(lx + DOT).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="start" class="c-v">${esc(it.t)}</text>`;
    });
  }
  const pl = (v, k) => `${k === 'ni' && has(v) && v < 0 ? 'הפסד' : k === 'ni' ? 'רווח' : 'הכנסות'} ${big(has(v) && k === 'ni' ? Math.abs(v) : v)}`;
  rows.forEach((r, i) => {
    const cx = gw * i + gw / 2;
    s += `<text x="${cx.toFixed(1)}" y="${H - tb - (yi >= 0 ? 22 : 8)}" text-anchor="middle" class="c-y">${esc(fmtY(r))}</text>`;
    if (r.ytd) s += `<text x="${cx.toFixed(1)}" y="${H - tb - 7}" text-anchor="middle" style="direction:rtl;unicode-bidi:embed" class="c-y c-q">${esc(`${r.ytd.k} מתוך 4`)}</text>`;
    [['rev', 'c-tr', 22], ['ni', has(r.ni) && r.ni < 0 ? 'c-tl' : 'c-tn', 5]].forEach(([k, c, dy]) => { const v = has(r[k]) ? r[k] : r.ytd ? r.ytd[k] : null; s += `<text x="${cx.toFixed(1)}" y="${H - dy}" text-anchor="middle" class="c-t ${c}">${esc(has(v) ? big(v) : '—')}</text>`; });
    const tl = r.ytd ? [`${r.y} (${r.ytd.k} מתוך 4 רבעונים דווחו)`, ...['rev', 'ni'].flatMap(k => [has(r.ytd[k]) ? `עד כה: ${pl(r.ytd[k], k)}` : null, has(r[k]) ? `תחזית לשנה: ${pl(r[k], k)}` : null]).filter(Boolean)]
      : [`${r.y}${r.f ? ' (תחזית)' : ''}`, `הכנסות ${big(r.rev)}`, `${has(r.ni) && r.ni < 0 ? 'הפסד' : 'רווח'} ${big(has(r.ni) ? Math.abs(r.ni) : null)}`];
    s += `<rect x="${(gw * i).toFixed(1)}" y="0" width="${gw.toFixed(1)}" height="${H}" class="c-hit" data-t="${esc(tl.join('|'))}"/>`;
  });
  return s + '</svg>';
}
// מצייר מחדש כל גרף לפי הרוחב שלו, ומציג את המספרים של השנה שמתחת לאצבע או לעכבר
function fitCols(root) {
  for (const el of (root || document).querySelectorAll('.cols-plot[data-cr]')) {
    const w = Math.round(el.clientWidth); if (!w || +el.dataset.w === w) continue;
    let rows; try { rows = JSON.parse(el.dataset.cr); } catch (e) { continue; }
    // רוחב אמיתי של כל תווית, בגופן של הדף, כדי שהתוויות יישארו בתוך הגרף
    let mt = null; try { const cx = document.createElement('canvas').getContext('2d'); if (cx) { cx.font = `600 12px ${getComputedStyle(el).fontFamily}`; mt = t => cx.measureText(t).width * 1.06 + 3; } } catch (e) {}
    el.dataset.w = w; el.querySelector('svg')?.remove(); el.insertAdjacentHTML('afterbegin', colsSVG(rows, w, mt));
  }
}
if (typeof window !== 'undefined' && !window.__colsFit) {
  window.__colsFit = true;
  let raf = 0; const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fitCols(); }); };
  window.addEventListener('resize', later);
  try { new MutationObserver(m => { if (m.some(x => x.addedNodes.length)) later(); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  const tip = (e, on) => {
    const hit = e.target.closest && e.target.closest('.c-hit'); const box = hit && hit.closest('.cols-plot');
    for (const t of document.querySelectorAll('.cols-plot .ctip')) if (!box || t.parentNode !== box) t.remove();
    for (const h of document.querySelectorAll('.c-hit.on')) if (h !== hit) h.classList.remove('on');
    if (!hit || !on) return;
    hit.classList.add('on');
    let t = box.querySelector('.ctip'); if (!t) { t = document.createElement('div'); t.className = 'ctip'; box.appendChild(t); }
    const [h0, ...ln] = hit.dataset.t.split('|'); t.innerHTML = `<b>${esc(h0)}</b>${ln.map(x => `<span>${esc(x)}</span>`).join('')}`;
    const bx = box.getBoundingClientRect(), hx = hit.getBoundingClientRect();
    const mid = hx.left + hx.width / 2 - bx.left; t.style.left = Math.max(0, Math.min(bx.width - t.offsetWidth, mid - t.offsetWidth / 2)) + 'px';
  };
  document.addEventListener('pointerover', e => tip(e, true));
  document.addEventListener('pointerdown', e => tip(e, true));
  document.addEventListener('pointerleave', e => tip(e, false), true);
}
// הסבר קצר מתחת לגרף כשבשנה הנוכחית יש גם מה שדווח וגם תחזית
function ytdNote(tr) {
  const r = tr.find(x => x.ytd); if (!r) return '';
  const t = r.ytd, k = t.k === 1 ? 'ברבעון הראשון' : `ב־${t.k} הרבעונים הראשונים`;
  const both = ['rev', 'ni'].some(x => has(t[x]) && has(r[x]));
  let h = both ? `ב־${r.y}: החלק המלא הוא מה שדווח ${k}, והחלק המקווקו משלים לתחזית לכל השנה. בתווית: מה שדווח, ואחרי הלוכסן התחזית לכל השנה.` : `ב־${r.y}: מה שדווח ${k}.`;
  if (has(t.ni) && has(r.ni)) h += ' תחזית הרווח של האנליסטים לפעמים מתואמת, בלי פריטים חד־פעמיים, ולכן לא תמיד בבסיס של הרווח המדווח.';
  return `<p class="small c-note">${B(h)}</p>`;
}
function chartsHTML(res) {
  const d = res.d, v = res.val;
  // צמיחה: מה המחיר מניח, מול העבר של החברה ומול חברות דומות
  const m = v.impl, hiR = hasRange(m), cls = ({ 's-pass': 'ok', 's-fail': 'bad' })[implCls(m)] || 'mid', groC = m && !m.over && m.c5 >= 0 ? hbars([
    ...(hiR && !m.hi.over && m.hi.c5 >= 0
      ? [{ l: 'המחיר מניח (תקרה)', v: m.c5 * 100, c: cls }, { l: 'המחיר מניח (תזרים מלא)', v: m.hi.c5 * 100, c: cls }]
      : [{ l: hiR ? 'המחיר מניח (לפחות)' : 'המחיר מניח', v: m.c5 * 100, c: cls }]),
    { l: m.pastRev ? 'הכנסות, 3 שנים אחרונות' : 'רווח למניה, 3 שנים', v: has(m.past) && m.past >= 0 ? m.past * 100 : null, c: 'alt' },
    { l: 'חציון חברות דומות', v: m.br ? m.br.med * 100 : null, c: 'alt' }
  ], x => x.toFixed(1) + '%') : '';
  const tr = trendData(d), svg = colsSVG(tr);
  if (!groC && !svg) return '';
  return `<div class="charts">
    ${groC ? `<div class="chart"><h3>צמיחה בשנה, 5 שנים</h3>${groC}</div>` : ''}
    ${svg ? `<div class="chart cols"><h3>הכנסות ורווח</h3><div class="legend"><span><i class="c-rev"></i>הכנסות</span><span><i class="c-ni"></i>רווח</span>${tr.some(r => has(r.ni) && r.ni < 0) ? '<span><i class="c-loss"></i>הפסד</span>' : ''}${tr.some(r => r.f) ? '<span><i class="c-rev c-f"></i>* תחזית</span>' : ''}</div><div class="cols-plot" data-cr="${esc(JSON.stringify(tr))}">${svg}</div>${ytdNote(tr)}</div>` : ''}
  </div>`;
}
// הבדיקות: פס מצב ורשימה קצרה, הנכשלות קודם. הסף וההסבר בלחיצה. שאלות בלי נתונים בשורה מקופלת אחת
function checksHTML(res, openQ) {
  const qBad = res.qrows.filter(r => !r.bonus && (r.s === 'fail' || r.s === 'border'));
  const shown = res.rows.filter(r => !r.info && !r.ctx && r.s !== 'skip' && r.s !== 'na').concat(qBad).map((r, i) => ({ r, i })).sort((a, b) => (ST_ORDER[a.r.s] ?? 3) - (ST_ORDER[b.r.s] ?? 3) || a.i - b.i).map(x => x.r);
  // הספירה והפס לפי מה שמוצג ברשימה, כדי שהמספרים יתאימו
  const cnt = { pass: 0, border: 0, fail: 0 };
  for (const r of shown) cnt[r.s]++;
  const tot = shown.length || 1;
  const seg = (k, col) => cnt[k] ? `<i style="width:${(cnt[k] / tot * 100).toFixed(1)}%;background:${col}"></i>` : '';
  const naRows = res.rows.filter(r => !r.info && r.s === 'na');
  const li = (r, thr) => r.q
    ? `<li><span class="dot d-${r.s}"></span><span>${esc(Q_TEXT[r.id] ? Q_TEXT[r.id].short : r.name)}</span><span class="val">${B(qLine(r))}${qLine(r, 5000) !== qLine(r) ? `<details class="qfull"><summary>התשובה המלאה</summary><span>${B(qLine(r, 5000))}</span></details>` : ''}</span></li>`
    : `<li><span class="dot d-${r.s}"></span><span>${esc(r.name)}</span><span class="val">${B(r.v ?? '—')}${r.note ? `<span class="thr">${B(r.note)}</span>` : ''}${thr && r.thr ? `<span class="thr">נדרש: ${B(r.thr)}</span>` : ''}</span></li>`;
  const badL = shown.filter(r => r.s !== 'pass'), okL = shown.filter(r => r.s === 'pass');
  const ck = badL.map(r => li(r, true)).join('');
  const qc = qCount(res);
  const open = openQ.concat(naRows.map(toCheck));
  return `<section class="checks" aria-label="הבדיקות">
    <div class="ck-head"><h3>הבדיקות</h3><span class="small">${[cnt.fail ? `${N(String(cnt.fail))} ${cnt.fail === 1 ? 'נכשלה' : 'נכשלו'}` : '', cnt.border ? `${N(String(cnt.border))} ${cnt.border === 1 ? 'גבולית' : 'גבוליות'}` : '', `${N(String(cnt.pass))} ${cnt.pass === 1 ? 'עברה' : 'עברו'}`].filter(Boolean).join(' · ')}</span></div>
    <div class="stbar" role="img" aria-label="${cnt.pass} עברו, ${cnt.border} גבוליות, ${cnt.fail} נכשלו">${seg('fail', 'var(--fail)')}${seg('border', 'var(--border)')}${seg('pass', 'var(--pass)')}</div>
    ${ck ? `<ul class="ckl">${ck}</ul>` : ''}
    ${okL.length ? `<details class="more"><summary>עברו <span class="small">${N(String(okL.length))}</span></summary><div class="in"><ul class="ckl">${okL.map(r => li(r, false)).join('')}</ul></div></details>` : ''}
    ${open.length ? `<details class="more"><summary>לבדיקה שלך <span class="small">${N(String(open.length))}</span></summary><div class="in"><p class="small">אין עליהן נתונים, ולכן הן לא נספרות בציון.</p><ul class="openq">${open.map(t => `<li>${B(t)}</li>`).join('')}</ul></div></details>` : ''}
    ${qc.tot ? `<p class="small ck-q">${qText(qc)}</p>` : ''}${clfLine()}
  </section>`;
}

/* ---------- תצוגה ---------- */
const AN_HE = { sbuy: 'קנייה חזקה', buy: 'קנייה', hold: 'החזקה', sell: 'מכירה', ssell: 'מכירה חזקה' };
const AN_CLS = { sbuy: 'v-buy', buy: 'v-buy', hold: 'v-watch', sell: 'v-out', ssell: 'v-out' };
function anSummary(a) {
  const p = [];
  if (a.cons) p.push(AN_HE[a.cons]);
  if (a.n) p.push(`${a.n} אנליסטים`);
  if (a.target) p.push(`מחיר יעד ממוצע ${money(a.target)}`);
  return p.join(', ');
}
// כמה ממליצים לקנות, להחזיק ולמכור
function anSplit(a) {
  const [sb, b, h, se, ss] = a.counts, buy = sb + b, sell = se + ss;
  return `${buy} ממליצים לקנות, ${h} להחזיק, ${sell ? `${sell} למכור` : 'ואף אחד לא ממליץ למכור'}.`;
}
const DEEP_HE = { business: 'העסק ואיך הוא מרוויח', moat: 'יתרון תחרותי', growth: 'צמיחה ותחזיות', risks: 'סיכונים עיקריים', valuation: 'המחיר מול השווי ההוגן', change: 'מה ישנה את המסקנה', bottom: 'בשורה התחתונה' };
function deepHTML(d) {
  if (!DEEP || (d.ticker && DEEP.ticker && !sameT(DEEP.ticker, d.ticker))) return '';
  if (DEEP.wait) return '<section class="deep"><h3>ניתוח מקיף של Claude</h3><p class="small">Claude כותב עכשיו ניתוח מקיף של החברה, וזה לוקח עוד דקה או שתיים. התוצאות למעלה כבר סופיות.</p><button type="button" class="sm" id="deepStop" style="margin-top:10px">עצור את הניתוח הכתוב</button></section>';
  const cost = DEEP.cost ? `<p class="small" data-cost>${B(DEEP.cost)}</p>` : '';
  if (DEEP.failed) return `<section class="deep"><h3>ניתוח מקיף של Claude</h3><p class="small">לא הצלחתי לכתוב את הניתוח הכתוב הפעם. אפשר לחפש את החברה שוב.</p>${cost}</section>`;
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  return `<section class="deep" dir="rtl"><h3>ניתוח מקיף של Claude</h3>
    <p class="small">${esc(DEEP.date)}, לפי חיפוש ברשת. לא חלק מהמסקנה.</p>
    ${DEEP.sections.map(x => `<h4>${DEEP_HE[x.id]}</h4><p>${B(x.text)}</p>`).join('')}
    ${DEEP.sources.length ? `<p class="small">מקורות: ${DEEP.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title || host(x.url))}</a>`).join(' · ')}</p>` : ''}
    ${cost}
  </section>`;
}
function analystHTML(d) {
  const a = ANALYST; if (!a) return '';
  const up = a.target && pos(d.price) ? a.target / d.price - 1 : null;
  const segs = [['sbuy', 'var(--pass)'], ['buy', 'color-mix(in srgb,var(--pass) 60%,transparent)'], ['hold', 'color-mix(in srgb,var(--mute) 45%,transparent)'], ['sell', 'color-mix(in srgb,var(--fail) 60%,transparent)'], ['ssell', 'var(--fail)']];
  const tot = a.counts.reduce((t, v) => t + v, 0);
  const bar = tot ? `<div class="an-bar" role="img" aria-label="${esc(segs.map(([k], i) => `${AN_HE[k]} ${a.counts[i]}`).join(', '))}">${segs.map(([k, c], i) => a.counts[i] ? `<i style="flex:${a.counts[i]};background:${c}"></i>` : '').join('')}</div>
    <p class="an-sum">${anSplit(a)}</p>` : '';
  const tgt = a.target ? `<div class="an-t"><div><span>מחיר יעד ממוצע</span><b>${N(money(a.target))}</b></div>${up != null ? `<div><span>מול המחיר היום</span><b class="${up >= 0 ? 's-pass' : 's-fail'}">${N((up >= 0 ? '+' : '') + pct(up))}</b></div>` : ''}${a.low && a.high ? `<div class="an-rngw"><span>טווח היעדים</span><b class="an-rng">${N(money(a.low))} עד ${N(money(a.high))}</b></div>` : ''}</div>` : '';
  const who = a.srcName || (a.src ? (() => { try { return new URL(a.src).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })() : '');
  return `<section class="analysts">
    <div class="an-head"><h3>המלצות אנליסטים</h3>${a.cons ? `<span class="verdict ${AN_CLS[a.cons]}">${AN_HE[a.cons]}</span>` : ''}</div>
    ${bar}${tgt}
    <p class="small">${a.n ? `${a.n} אנליסטים. ` : ''}לא חלק מהמסקנה.${who ? ` מקור: ${esc(who)}${a.date ? `, ${esc(a.date)}` : ''}.` : ''}</p>
  </section>`;
}
// ספירה אחת של השאלות על העסק, לכל מקום שמציג אותה. שאלות בונוס לא נספרות
function qCount(res) {
  const rows = ((res && res.qrows) || []).filter(r => !r.bonus);
  const c = { tot: rows.length, ans: 0, pass: 0, bad: 0, open: 0 };
  for (const r of rows) { if (r.a === 'unk') c.open++; else { c.ans++; if (r.s === 'pass') c.pass++; else c.bad++; } }
  return c;
}
const qcN = c => `${c.ans} מתוך ${c.tot}`;
const qText = c => `שאלות על העסק: ${c.ans} מתוך ${c.tot} נענו${c.ans ? `, ${c.pass} עברו` : ''}.`;
function render(res) {
  const d = res.d, v = res.val;
  $('typeLine').textContent = res.auto ? `לפי הנתונים זו ${TYPES[res.auto]}${res.x.typeWhy ? `: ${res.x.typeWhy}` : ''}.` : 'כדי לזהות את סוג החברה צריך צמיחת הכנסות, או לסמן שאין לה הכנסות ממוצר משלה.';
  if (!res.type) {
    $('report').innerHTML = AUTO.on ? '<p class="empty">לא נמצאו מספיק נתונים לניתוח. אפשר להשלים אותם בעריכה.</p>' : '';
    return;
  }
  const title = d.name || d.ticker || 'החברה';
  const li = r => `<li${r.s === 'fail' ? ' class="red"' : ''}>${esc(r.name)}: ${N(r.v)}</li>`;
  const bad = r => `<li${r.s === 'fail' ? ' class="red"' : ''}>${B(concern(r))}${r.s === 'border' ? ' (גבולי)' : ''}</li>`;
  const fr = fairRange(v), im = v.impl;
  const calc = [
    im && !im.over ? `צמיחה שהמחיר מניח: ${implTxt(v, d)}` : !im ? (IMPL_WHY[v.implWhy] || IMPL_WHY.nofcf) : null,
    v.year != null ? `שנת היעד: שנת הכספים שמסתיימת ב${MONTHS[FISC.m - 1]} ${fyEnd(fyL(v.year), FISC.m).getFullYear()}, בעוד ${v.yrs} שנים (${esc(v.yearWhy)})` : 'לא נמצאה שנה רווחית בתחזית',
    v.eps != null ? `רווח צפוי למניה ב־${fyLab(v.year)}: <b>${money(v.eps)}</b> (${esc(v.epsSrc)})` : null,
    ...v.steps.map(B).map(x => '\u0000' + x),
    v.mult != null ? `${v.method === 'bank' ? 'מכפיל הון' : 'מכפיל סופי'}: <b>${v.mult}</b>` : 'חסר מכפיל ענף',
    v.target != null ? `מחיר יעד ${v.hz != null ? 'לתחילת' : 'לסוף'} ${fyLab(v.year)}: ${v.method === 'bank' ? 'השווי היום עם התשואה הנדרשת עד שנת היעד' : v.method === 'reit' ? 'תזרים מהנכסים למניה כפול מכפיל' : 'רווח למניה כפול מכפיל'} = <b>${money(v.target)}</b>, תשואה כוללת ${pct(v.ret)}` : null,
    v.annual != null ? `תשואה שנתית בריבית דריבית, אם המחיר יגיע למחיר היעד: <b>${pct(v.annual)}</b>. בבדיקה לאחור זה לא ניבא תשואה, ולכן זה רק לפרטים` : null,
    v.h != null ? `תשואה נדרשת לרמת סיכון ${res.risk}: <b>${pct(v.h)}</b> לשנה, תשואת אג״ח ארה״ב ל־10 שנים (${v.rf}%, ${esc(v.rfSrc)}) ועוד ${v.erp}%` : null,
    v.fair != null ? `שווי הוגן היום: <b>${money(v.fair)}</b>. זה המחיר הגבוה ביותר שבו המניה עדיין מניבה את התשואה הנדרשת` : null,
    v.scen ? `תרחישים: רע ${money(v.scen.bear)} (${v.method === 'bank' ? `תשואה על ההון נמוכה ב־${T.haircut}%` : v.method === 'reit' ? `תזרים מהנכסים נמוך ב־${T.haircut}%` : `תחזיות נמוכות ב־${T.haircut}% והמכפיל הנמוך מבין החישובים`}), רגיל ${money(v.scen.base)}, טוב ${money(v.scen.bull)} (${v.method === 'bank' ? `תשואה על ההון גבוהה ב־${T.bull}%` : v.method === 'reit' ? `תזרים מהנכסים גבוה ב־${T.bull}%` : `תחזיות גבוהות ב־${T.bull}% והמכפיל הגבוה`})` : null,
    v.dcf && !v.dcf.neg ? `שווי לפי תזרים מזומנים: <b>${money(v.dcf.v)}</b>. תזרים חופשי ${mil(v.dcf.f0 + v.dcf.sbc)}${v.dcf.sbc ? ` פחות תגמול במניות ${mil(v.dcf.sbc)}` : ''}, נע לפי תחזית הרווח, ואחר כך עובר לצמיחה של ${T.termG}% בשנה, מהוון ב־${pct(v.dcf.r)}${emerging(d) ? ` (כולל ${T.ctryPrem}% לחברה משוק מתפתח)` : ''}. ${pct(v.dcf.pvShare, 0)} מהשווי מעשר השנים הקרובות` : null
  ].filter(Boolean).map(x => x[0] === '\u0000' ? x.slice(1) : BH(x));
  const row = r => `<tr><td>${esc(r.name)}<div class="ex">${esc(r.why || '')}${r.must ? ' · חובה' : r.red ? ' · כישלון הוא סימן אזהרה' : r.heavy ? ' · משקל גבוה בציון' : r.warn ? ' · לתשומת לב בלבד, לא משפיע על הציון' : r.ctx ? ' · הקשר בלבד, לא משפיע על המסקנה' : ''}</div></td><td>${N(r.v)}</td><td>${B(r.thr || '')}</td><td class="st s-${r.s}">${r.bonus && r.s === 'na' ? 'זכות' : ST[r.s]}</td></tr>`;
  const notes = [];
  for (const w of SANITY) notes.push(`בדיקת סבירות: ${w}`);
  if (AUTO.on) for (const w of CFWARN) notes.push(`בדיקת סבירות: ${w}`);
  // השנה האחרונה מהשדות בעריכה: בחברה לא פיננסית תזרים חופשי שווה או גדול מהתזרים מפעילות (כנראה חסרות הוצאות השקעה)
  if (badFcf(d)) { const gt = d.fcfTTM > d.ocfTTM * 1.005; notes.push(gt ? `בדיקת סבירות: התזרים החופשי בשנה האחרונה (${mil(d.fcfTTM)}) גדול מהתזרים מפעילות (${mil(d.ocfTTM)}). זה לא אפשרי כשיש השקעות, אז כנראה אחד מהם שגוי.` : `בדיקת סבירות: התזרים החופשי בשנה האחרונה (${mil(d.fcfTTM)}) שווה לתזרים מפעילות (${mil(d.ocfTTM)}). כנראה הוצאות ההשקעה לא נקלטו, ולכן אין חישוב צמיחה מהתזרים.`); }
  if (res.lowc) notes.push(`${res.lowc} תשובות על העסק נענו בביטחון נמוך. הן נספרות בציון כחצי, ולא מאשרות בדיקה חיונית.`);
  if (AUTO.on) notes.push(`הנתונים נאספו אוטומטית ועלולים לכלול טעויות. המקורות מופיעים למעלה, ואפשר לתקן כל מספר בעריכה. (גרסה ${CONFIG.meta.version})`);
  if (res.unknownKey) {
    const parts = [];
    if (res.unasked) parts.push(`${res.unasked === 1 ? 'שאלה אחת על העסק לא נענתה' : `${res.unasked} שאלות על העסק לא נענו`}${res.keyNa ? (res.unasked === 1 ? ', והיא חשובה' : `, ${res.keyNa === 1 ? 'אחת מהן חשובה' : `${res.keyNa} מהן חשובות`}`) : ''}.`);
    if (res.keyLow) parts.push(`${res.keyLow === 1 ? 'שאלה חשובה אחת נענתה' : `${res.keyLow} מהשאלות החשובות נענו`} בביטחון נמוך.`);
    parts.push('בלי תשובה בטוחה על השאלות החשובות המסקנה לא תהיה יותר מ״גבולית״. שאלה שלא נענתה לא נספרת בציון. אפשר לענות עליהן בעריכה.');
    notes.push(parts.join(' '));
  }
  else if (res.unasked && !(res.lightOpen && res.lightOpen.length)) notes.push(`${res.unasked} שאלות על העסק לא נענו. אף אחת מהן לא חיונית, אבל אפשר לענות עליהן בעריכה.`);
  if (res.lightOpen && res.lightOpen.length) notes.push(`על ${res.lightOpen.length} שאלות אין נתונים שעונים עליהן, ולכן הן נשארו לבדיקה שלכם ולא נספרות בציון: ${res.lightOpen.join('; ')}.`);
  // אזהרה בשורה קצרה: בלי הקידומת ובלי ההסבר של ההערכה, שמופיע בטבלת הבדיקות
  const shortWhy = w => String(w).replace(/^(סימן אזהרה|לתשומת לב): /, '').replace(/ \(הערכה: [^)]*\)$/, '');
  const warnCls = w => /^לתשומת לב/.test(w) ? 'w-info' : /^סימן אזהרה/.test(w) ? 'w-warn' : /^כדאי לבדוק/.test(w) ? 'w-open' : 'w-bad';
  const sanity = notes.filter(t => /^בדיקת סבירות/.test(t)), otherNotes = notes.filter(t => !/^בדיקת סבירות/.test(t) && !/^על \d+ שאלות אין נתונים/.test(t) && !/^הנתונים נאספו אוטומטית/.test(t));
  const openQ = res.lightOpen || [];
  // בדיקה שנכשלה מופיעה פעם אחת, ברשימת הבדיקות. למעלה נשארות רק אזהרות שאין להן שורה שם
  const rowTxt = new Set(res.rows.concat(res.qrows).filter(r => r.s === 'fail' || r.s === 'border').map(concern));
  const topWhy = res.why.filter(w => !rowTxt.has(String(w).replace(/^(סימן אזהרה|לתשומת לב): /, ''))).map(w => {
    const m = String(w).match(/^כדאי לבדוק \(\d+\): (.*)$/);
    if (!m) return w;
    const items = m[1].replace(/, ועוד \d+ בטבלת הבדיקות$/, '').split('; ');
    return items.every(t => / \(חסרים נתונים\)$/.test(t)) ? `כדאי לבדוק: חסרים נתונים על ${items.map(t => t.replace(/ \(חסרים נתונים\)$/, '')).join(', ')}` : w;
  });
  // בדיקה חיונית שלא נעשתה: כיוון התחזיות. נכתב מתחת למסקנה, כי המסקנה לא מביאה אותה בחשבון
  const fcOpen = res.qrows.find(r => r.id === 'fcNotWorse' && r.s === 'na' && r.light);
  if (finArm(d)) topWhy.push('לתשומת לב: לחברה יש זרוע מימון, ולכן בדיקות החוב והנזילות לא נבדקו. גם החוב של העסק עצמו לא נבדק, וכדאי לבדוק אותו בדוח.');
  if (fcOpen) topWhy.push('כדאי לבדוק: לא נבדק אם תחזיות האנליסטים ירדו בחודשים האחרונים. זו בדיקה חיונית, והמסקנה לא מביאה אותה בחשבון');
  // הגדרות ששונו מברירת המחדל משנות את השווי ואת הצמיחה שהמחיר מניח, ולכן הן כתובות כאן ולא רק בתפריט
  { const ch = setChanged(); if (ch.length) { const lab = Object.fromEntries(SETS.flatMap(g => g.items.map(([k, l]) => [k, l.replace(/, %$/, '')]))); topWhy.push(`לתשומת לב: ההגדרות בדפדפן הזה שונות מברירות המחדל: ${ch.slice(0, 4).map(k => `${lab[k] || k} ${T[k]} במקום ${DEF[k]}`).join('; ')}${ch.length > 4 ? `, ועוד ${ch.length - 4}` : ''}. אפשר להחזיר אותן בתפריט, בהגדרות`); } }
  const fxCur = AUTO.on && AUTO.fx ? (String(AUTO.fx).match(/במטבע ([A-Z]{3})/) || [])[1] : null;
  const imBr = im && !im.over ? brShort(im) : '';
  $('report').innerHTML = `
    <div class="hero">
      <div><h2><bdi>${esc(title)}</bdi></h2><div class="tick">${d.ticker ? `<bdi class="num">${esc(d.ticker)}</bdi> · ` : ''}${TYPES[res.type]} · ${N(money(d.price))}</div></div>
      <div class="verdict ${res.verdict.c}">${esc(res.verdict.v)}</div>
    </div>
    <p class="lead">${B(firstSentence(res.lead))}</p>
    ${topWhy.length || sanity.length ? `<ul class="why">${topWhy.map(w => `<li class="${warnCls(w)}">${B(shortWhy(w))}</li>`).join('')}${sanity.map(t => `<li class="w-bad">${esc(t)}</li>`).join('')}</ul>` : ''}
    ${scenHTML(v, d)}
    <div class="kpis">
      ${im && !im.over ? `<div class="kpi"><span>צמיחה שהמחיר מניח</span><b class="${implCls(im)}${hasRange(im) ? ' rng' : ''}">${N(implDisp(im))}</b><span>בשנה, ב־5 השנים הבאות</span>${imBr ? `<span class="kpi-br">${imBr}</span>` : ''}</div>`
        : `<div class="kpi"><span>המחיר מול טווח השווי</span><b class="${lossNow(d) ? '' : posCls(d.price, fr)}">${N(posTxt(d.price, fr))}</b>${im && im.over ? '<span>המחיר מניח צמיחה של יותר מ־100% בשנה</span>' : ''}${lossNow(d) && fr && pos(d.price) ? '<span>השווי נשען על תחזיות, והחברה הפסידה בשנה האחרונה</span>' : ''}</div>`}
      <div class="kpi"><div class="ring">${ringSVG(res.score)}<div><span>ציון</span><b>${N(res.score ?? '—')}</b></div></div>${has(res.scoreFull) ? `<span class="cap">${B(`חצי מ־${res.scoreFull}, כי נכשלה בבדיקה חיונית`)}</span>` : ''}</div>
    </div>
    ${(REP && repTxt(REP)) || perTxt() ? `<p class="small rep">${B([REP ? repTxt(REP) : '', perTxt()].filter(Boolean).join(' '))}</p>` : ''}
    ${AUTO.on && AUTO.fx ? `<details class="more fx-note"><summary>הסכומים הומרו לדולר${fxCur ? ` מ־<bdi class="num">${fxCur}</bdi>` : ''}</summary><div class="in"><p class="small">${B(AUTO.fx)}</p></div></details>` : ''}
    ${checksHTML(res, openQ)}
    ${analystHTML(d)}
    ${deepHTML(d)}
    ${chartsHTML(res)}
    <details class="more"><summary>איך חושב השווי</summary><div class="in"><ul class="calc">${calc.map(x => `<li>${x}</li>`).join('')}</ul></div></details>
    <details class="more"><summary>חוזקות וסיכונים</summary><div class="in"><div class="lists">
      <div><h3>חוזקות</h3>${res.strengths.length ? `<ul>${res.strengths.map(li).join('')}</ul>` : '<p class="small">אין עדיין.</p>'}</div>
      <div><h3>סיכונים</h3>${res.reds.length || res.risks.length ? `<ul>${res.reds.map(bad).join('')}${res.risks.map(bad).join('')}</ul>` : '<p class="small">לא נמצאו.</p>'}</div>
    </div></div></details>
    ${otherNotes.length ? `<details class="more"><summary>הערות <span class="small">${N(String(otherNotes.length))}</span></summary><div class="in">${otherNotes.map(t => `<p class="note">${esc(t)}</p>`).join('')}</div></details>` : ''}
    <details class="more"><summary>כל הבדיקות בטבלה <span class="small">${N(String(res.rows.length + res.qrows.length))}</span></summary><div class="in">
      <div class="scroll"><table class="stack"><thead><tr><th>בדיקה</th><th>ערך</th><th>סף</th><th>מצב</th></tr></thead><tbody>${res.rows.map(row).join('')}</tbody></table></div>
      <h3 style="font-size:16px;margin:16px 0 4px">שאלות על העסק</h3>
      <div class="scroll"><table class="stack"><thead><tr><th>שאלה</th><th>תשובה</th><th>סף</th><th>מצב</th></tr></thead><tbody>${res.qrows.map(row).join('')}</tbody></table></div>
    </div></details>
    <div class="actions"><button type="button" class="sm" id="copyRep">העתקת הדוח</button></div>
    <div class="msg" id="copyMsg" role="status"></div>
    <p class="disc">${esc(DISC)}</p>`;
  $('copyRep').addEventListener('click', () => copy(reportText(res), $('copyMsg')));
}
// שלושה תרחישים, מחיר קנייה ושווי לפי תזרים
const sgn = x => x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : '') + pct(x, 0);
function scenHTML(v, d) {
  if (v.fair == null) return '';
  const sv = v.scen || { base: v.fair };
  const cell = (k, l) => has(sv[k]) ? `<div class="sc-${k}"><span>${l}</span><b>${N(money(sv[k]))}</b><span>${pos(d.price) ? N(sgn(sv[k] / d.price - 1)) : ''}</span></div>` : '';
  return `<div class="scen-wrap"><div class="scen-h"><span>שווי למניה</span><span>האחוז מול המחיר היום</span></div><div class="scen">${cell('bear', 'רע')}${cell('base', 'רגיל')}${cell('bull', 'טוב')}</div></div>`;
}
const implOneCls = (c5, br, over) => over ? 's-fail' : !br ? '' : c5 <= br.med ? 's-pass' : br.p != null && br.p < 5 ? 's-fail' : br.p != null && br.p < 20 ? 's-border' : '';
// כלל צבע לטווח: לעולם לא לפי הקצה הנמוך. אם שני הקצוות באותו צבע — מוצג אותו צבע; אם חוצים סף — צבע הקצה הגבוה (שמרני)
const implCls = m => !m ? '' : m.hi ? implOneCls(m.hi.c5, m.hi.br, m.hi.over) : implOneCls(m.c5, m.br, m.over);
const firstSentence = t => { const m = String(t || '').match(/^[^.]*\.(?=\s|$)/); return m ? m[0] : String(t || ''); };
// טווח שווי אחד בכל מקום: מהתרחיש הרע ועד התרחיש הטוב
function fairRange(v) {
  const sv = v.scen || {}, a = [sv.bear, v.fair, sv.bull].filter(has);
  if (!a.length) return null;
  return { lo: Math.min(...a), hi: Math.max(...a) };
}
// איפה המחיר ביחס לטווח
// למה אין צמיחה שהמחיר מניח
const IMPL_WHY = { method: 'בבנק, בברוקר ובקרן נדל״ן השווי לא נמדד לפי תזרים חופשי, ולכן אין חישוב צמיחה', nofcf: 'אין תזרים חופשי חיובי אחרי תגמול במניות לחישוב הצמיחה', cfOld: 'שנת הכספים האחרונה כבר דווחה, אבל התזרים שלה עוד לא נמצא אצל הספק ובדוחות, ולכן אין חישוב צמיחה מתזרים של שנה קודמת', nofcfData: 'לא נמצא נתון של תזרים חופשי, ולכן אין חישוב צמיחה', badFcf: 'התזרים החופשי שווה או גדול מהתזרים מפעילות (כנראה חסר נתון הוצאות השקעה), ולכן אין חישוב צמיחה', cash: 'המחיר נמוך מהמזומן העודף למניה, ולכן אין חישוב צמיחה', rate: 'אי אפשר לחשב את הצמיחה עם התשואה הנדרשת הזו' };
// הפסד ב־12 החודשים האחרונים: הטווח נשען כולו על תחזיות, ולכן המיקום מוצג בצבע ניטרלי עם הסבר. החישוב והכללים לא משתנים
const lossNow = d => has(d.niTTM) && d.niTTM < 0;
const posTxt = (p, r) => !r || !pos(p) ? '—' : p < r.lo ? 'מתחת לטווח' : p > r.hi ? 'מעל הטווח' : 'בתוך הטווח';
const posCls = (p, r) => !r || !pos(p) ? '' : p < r.lo ? 's-pass' : p > r.hi ? 's-fail' : '';
const rangeTxt = r => !r ? '—' : Math.abs(r.hi - r.lo) < 0.5 ? money(r.hi) : `${money(r.lo)} עד ${money(r.hi)}`;
const DISC = 'חישוב אוטומטי לפי כללים קבועים, על נתונים שעלולים להיות חסרים או שגויים. לא ייעוץ השקעות.';
function reportText(res) {
  const d = res.d, v = res.val, L = [];
  L.push(`${d.name || d.ticker || 'חברה'}${d.ticker && d.name ? ` (${d.ticker})` : ''}: ${res.verdict.v}`, DISC);
  L.push(`${TYPES[res.type]} | סיכון ${res.risk}`, res.lead);
  res.why.forEach(w => L.push(`- ${w}`));
  if (res.unasked) L.push(`${res.unasked === 1 ? 'שאלה אחת על העסק לא נענתה' : `${res.unasked} שאלות על העסק לא נענו`}${res.keyNa ? `, ${res.unasked === 1 ? 'והיא חשובה' : res.keyNa === 1 ? 'ואחת מהן חשובה' : `${res.keyNa} מהן חשובות`}, ולכן המסקנה לא עולה על ״גבולית״` : ''}.`);
  if (res.keyLow) L.push(`${res.keyLow === 1 ? 'שאלה חשובה אחת נענתה' : `${res.keyLow} שאלות חשובות נענו`} בביטחון נמוך, ולכן המסקנה לא עולה על ״גבולית״.`);
  if (res.lightOpen && res.lightOpen.length) L.push(`לבדוק בעצמכם: ${res.lightOpen.join('; ')}.`);
  if (AUTO.on) L.push('הנתונים נאספו אוטומטית ועלולים לכלול טעויות.');
  L.push('', `מחיר: ${money(d.price)} | מחיר יעד ${v.hz != null ? 'לתחילת' : 'לסוף'} ${fyLab(v.year || 2)}: ${money(v.target)} | טווח השווי, מרע לטוב: ${rangeTxt(fairRange(v))}`);
  if (v.impl && !v.impl.over) L.push(`צמיחה שהמחיר מניח: ${implDisp(v.impl)} בשנה ב־5 השנים הקרובות${v.impl.br ? `. חציון של חברות דומות: ${pct(v.impl.br.med, 1)}` : ''}`);
  if (v.scen) L.push(`תרחישים: רע ${money(v.scen.bear)}, רגיל ${money(v.scen.base)}, טוב ${money(v.scen.bull)}`);
  if (v.dcf && !v.dcf.neg) L.push(`שווי לפי תזרים מזומנים: ${money(v.dcf.v)}`);
  if (v.impl && !String(res.lead).includes('המחיר מניח')) L.push(implTxt(v, res.d));
  L.push(`ציון: ${res.score ?? '—'} מתוך 100${has(res.scoreFull) ? ` (חצי מ־${res.scoreFull}, כי נכשלה בבדיקה חיונית)` : ''}`);
  for (const t of [repTxt(REP), perTxt()]) if (t) L.push(t);
  if (ANALYST) L.push(`אנליסטים: ${anSummary(ANALYST)}. זו דעתם, לא חלק מהמסקנה.`);
  L.push('', 'חישוב:', ...v.steps.map(s => `- ${s}`), `- מכפיל סופי: ${v.mult ?? '—'}`);
  L.push('', 'בדיקות:', ...res.rows.map(r => `- ${r.name}: ${r.v}${r.note ? `, ${r.note}` : ''} (${ST[r.s]})`));
  L.push('', 'שאלות:', ...res.qrows.map(r => `- ${r.name}: ${r.v}`));
  L.push('', 'נוצר במנתח המניות.');
  return L.map(x => x ? BT(x) : x).join('\n');
}
async function copy(text, el) {
  try { await navigator.clipboard.writeText(text); el.className = 'msg ok'; el.textContent = 'הועתק'; }
  catch (e) { el.className = 'msg bad'; el.textContent = 'הדפדפן חסם את ההעתקה. אפשר לסמן את הטקסט ולהעתיק ידנית.'; }
}

/* ---------- חיבור אירועים ---------- */
let LAST = null;
function run() {
  const d = readData(), q = readQual(), S = readSet();
  const main = analyze(d, q, S);
  const tc = main.type ? TCODE[main.type] : 'vgs';
  for (const el of document.querySelectorAll('#quals .q')) el.hidden = !el.dataset.types.split('').some(t => tc.includes(t));
  countFilled();
  render(main);
  LAST = { main, other: null };
  if (window.SAP) SAP.decorate(main);
  saveSet();
}
// ההגדרות נשמרות בדפדפן רק כשהן שונות מברירת המחדל, כדי ששינוי בברירות המחדל בגרסה חדשה יגיע לכולם.
// עד 0.9.31 כל ההגדרות נשמרו בכל ניתוח, כולל ברירות המחדל, ולכן דפדפן שהשתמש בגרסה ישנה נשאר עם ברירות המחדל הישנות
// (פרמיות סיכון 7, 10 ו־20 עד 0.8.4, מכפיל מקסימלי 1.4 ושיא מחזור 25 לפני 0.8.0). ערך כזה נחשב ברירת מחדל ישנה, ולא שינוי שלכם
const SET_OLD = { erpLow: [7], erpMed: [10], erpHigh: [20], capX: [1.4], cycCut: [25] };
const setChanged = () => Object.keys(DEF).filter(k => typeof T[k] === 'number' && T[k] !== DEF[k]);
function saveSet() { const ch = {}; for (const k of setChanged()) ch[k] = T[k]; store.set('sa4.set', Object.keys(ch).length ? JSON.stringify({ v: 2, ch }) : null); }
function say(el, text, ok) { el.className = 'msg ' + (ok ? 'ok' : 'bad'); el.textContent = text; }
function demoNote(text) { $('demoNote').hidden = !text; $('demoTxt').textContent = text || ''; }
function loadDemo(k) {
  const x = DEMOS[k];
  setData(x.d, true); $('ticker').value = ''; setQual(x.q, true); $('typeSel').value = 'auto';
  AUTO.on = false; HIST = DEMO_HIST[k] || null; ANALYST = null; REVF = null; NIF = null; TTMY = null; SECM = null; BASISK = null; FCFNI = null; setFiscal(12); relabelFiscal(); clearSources(); $('goMsg').textContent = ''; $('goMsg').className = 'msg';
  for (const el of document.querySelectorAll('.q.est')) el.classList.remove('est');
  syncSectSel();
  demoNote(`מוצגת חברה מומצאת: ${x.d.name.replace('הדגמה: ', '')}. אפשר לשנות כל מספר בעריכה ולראות איך התוצאה משתנה.`);
  run();
}
$('clearBtn').addEventListener('click', () => { setData({}, true); setQual({}, true); $('ticker').value = ''; $('q').value = ''; $('typeSel').value = 'auto'; AUTO.on = false; HIST = null; ANALYST = null; REVF = null; NIF = null; TTMY = null; SECM = null; BASISK = null; FCFNI = null; setFiscal(12); relabelFiscal(); clearSources(); for (const el of document.querySelectorAll('.q.est')) el.classList.remove('est'); $('goMsg').textContent = ''; $('goMsg').className = 'msg'; syncSectSel(); demoNote(''); run(); $('q').focus(); });
try { const s = JSON.parse(store.get('sa4.set') || 'null');
  if (s && typeof s === 'object') {
    const ch = s.v === 2 && s.ch && typeof s.ch === 'object' ? s.ch : s, legacy = s.v !== 2;
    for (const k of Object.keys(DEF)) { const v = ch[k]; if (typeof v !== 'number' || !isFinite(v) || v === DEF[k] || !$('t-' + k)) continue; if (legacy && (SET_OLD[k] || []).includes(v)) continue; $('t-' + k).value = v; }
    if (legacy) { readSet(); saveSet(); }
  } } catch (e) {}
$('setReset').addEventListener('click', () => { for (const k of Object.keys(DEF)) if ($('t-' + k)) $('t-' + k).value = DEF[k]; run(); });
document.addEventListener('input', e => { const t = e.target; t.classList && t.classList.remove('fetched'); if (!t.closest('main') || ['pasteBox', 'ticker', 'q', 'apiKey'].includes(t.id) || t.dataset.si != null || t.type === 'file') return; if (t.id === 'f-sectorMult') syncSectSel(); run(); });
document.addEventListener('change', e => { const t = e.target; if (t.closest('main') && (t.type === 'radio' || (t.tagName === 'SELECT' && !['sectSel', 'prov'].includes(t.id)))) run(); });
$('demos').addEventListener('click', e => { const b = e.target.closest('[data-demo]'); if (b) loadDemo(b.dataset.demo); });

const tabs = [...document.querySelectorAll('[role=tab]')];
function selectTab(t) { for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; } }
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', e => { const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; if (step) { const n = tabs[(i + step + tabs.length) % tabs.length]; selectTab(n); n.focus(); } });
});
$('tplFill').addEventListener('click', () => { $('pasteBox').value = template(); });
$('tplCopy').addEventListener('click', () => copy(template(), $('pasteMsg')));
function loadParsed(p, msgEl, where) {
  const n = setData(p.data, true); setQual(p.qual, true); syncSectSel(); demoNote('');
  AUTO.on = false; HIST = null; ANALYST = null; REVF = null; NIF = null; TTMY = null; SECM = null; BASISK = null; FCFNI = null; setFiscal(12); relabelFiscal(); clearSources(); for (const el of document.querySelectorAll('.q.est')) el.classList.remove('est');
  say(msgEl, n ? `נטענו ${n} שדות${where}. אפשר לראות ולתקן אותם בלשונית ההקלדה.` : 'לא זוהה אף שדה. בדקו שהמפתחות כתובים כמו בתבנית.', n > 0);
  run();
}
$('pasteLoad').addEventListener('click', () => { try { loadParsed(parseText($('pasteBox').value), $('pasteMsg'), ''); } catch (e) { say($('pasteMsg'), 'לא הצלחתי לקרוא את הטקסט: ' + e.message, false); } });
$('fileIn').addEventListener('change', async () => { const f = $('fileIn').files[0]; if (!f) return; try { loadParsed(parseText(await f.text()), $('fileMsg'), ' מהקובץ'); } catch (e) { say($('fileMsg'), 'לא הצלחתי לקרוא את הקובץ: ' + e.message, false); } });

/* ---------- שמות חברות בעברית ובאנגלית ---------- */
// טיקר; שם באנגלית; כינויים (עברית ואנגלית), מופרדים בפסיק
const NAME_TABLE = `
AAPL;Apple Inc.;אפל,אפפל,אייפל
MSFT;Microsoft Corporation;מיקרוסופט,מייקרוסופט,מיקרוסופוט
NVDA;NVIDIA Corporation;אנבידיה,אנוידיה,נבידיה,נוידיה,אינבידיה,אנווידיה,אנבדיה
GOOGL;Alphabet Inc.;גוגל,גוגל אלפבית,אלפבית,אלפאבית,אלפביט,google,alphabet
AMZN;Amazon.com, Inc.;אמזון,אמאזון,amazon
META;Meta Platforms, Inc.;מטא,מטה,פייסבוק,facebook,meta
TSLA;Tesla, Inc.;טסלה,טסלא
AVGO;Broadcom Inc.;ברודקום,ברודקאם,ברודקום
BRK-B;Berkshire Hathaway Inc.;ברקשייר,ברקשיר,ברקשייר האתאווי,ברקשייר הת'אוויי,berkshire
JPM;JPMorgan Chase & Co.;ג'יי פי מורגן,ג'יפי מורגן,ג'י פי מורגן,גייפי מורגן,מורגן צ'ייס,jp morgan,jpmorgan
LLY;Eli Lilly and Company;אלי לילי,איליי לילי,אלי ליליי,לילי
V;Visa Inc.;ויזה,visa
MA;Mastercard Incorporated;מאסטרקארד,מסטרקארד,מאסטר קארד,mastercard
UNH;UnitedHealth Group Incorporated;יונייטד הלת',יונייטדהלת',יונייטד הלת
XOM;Exxon Mobil Corporation;אקסון,אקסון מוביל,אקסוןמוביל,exxon
WMT;Walmart Inc.;וולמארט,וולמרט,וול מארט,walmart
JNJ;Johnson & Johnson;ג'ונסון אנד ג'ונסון,ג'ונסון & ג'ונסון,ג'ונסון,johnson and johnson
PG;The Procter & Gamble Company;פרוקטר אנד גמבל,פרוקטר,פי אנד ג'י,procter and gamble
HD;The Home Depot, Inc.;הום דיפו,הום דפו,home depot
COST;Costco Wholesale Corporation;קוסטקו,costco
ORCL;Oracle Corporation;אורקל,oracle
ABBV;AbbVie Inc.;אבווי,אבבי,אב ויי
BAC;Bank of America Corporation;בנק אוף אמריקה,בנק אמריקה,bank of america
KO;The Coca-Cola Company;קוקה קולה,קוקהקולה,קוקה-קולה,קולה,coca cola,coke
PEP;PepsiCo, Inc.;פפסי,פפסיקו,pepsi
MRK;Merck & Co., Inc.;מרק,merck
CVX;Chevron Corporation;שברון,שיברון,chevron
AMD;Advanced Micro Devices, Inc.;איי אם די,אי אם די,איי.אם.די,amd
NFLX;Netflix, Inc.;נטפליקס,netflix
CRM;Salesforce, Inc.;סיילספורס,סיילס פורס,salesforce
ADBE;Adobe Inc.;אדובי,adobe
TMO;Thermo Fisher Scientific Inc.;תרמו פישר,תרמו פישר סיינטיפיק
CSCO;Cisco Systems, Inc.;סיסקו,cisco
ACN;Accenture plc;אקסנצ'ר,אקסנצר
MCD;McDonald's Corporation;מקדונלדס,מקדונלד'ס,מק דונלדס,mcdonalds
ABT;Abbott Laboratories;אבוט,אבוט לבורטוריז
LIN;Linde plc;לינדה,לינדע
DIS;The Walt Disney Company;דיסני,וולט דיסני,disney
WFC;Wells Fargo & Company;וולס פארגו,וולס פרגו,wells fargo
IBM;International Business Machines Corporation;איי בי אם,יבמ,ibm
INTC;Intel Corporation;אינטל,intel
QCOM;QUALCOMM Incorporated;קוואלקום,קואלקום,קוולקום,qualcomm
TXN;Texas Instruments Incorporated;טקסס אינסטרומנטס,טקסס אינסטרומנט
INTU;Intuit Inc.;אינטואיט,intuit
AMAT;Applied Materials, Inc.;אפלייד מטיריאלס,אפלייד מטריאלס,אפלייד
GE;GE Aerospace;ג'נרל אלקטריק,ג'נרל אלקטריק,גנרל אלקטריק,ג'י אי,general electric
CAT;Caterpillar Inc.;קטרפילר,קטרפילאר,קאטרפילר,caterpillar
VZ;Verizon Communications Inc.;ורייזון,וריזון,verizon
T;AT&T Inc.;איי טי אנד טי,אי טי אנד טי,at&t,att
PFE;Pfizer Inc.;פייזר,פפייזר,פייצר,פיזר,pfizer
NKE;NIKE, Inc.;נייקי,נייק,nike
SBUX;Starbucks Corporation;סטארבקס,סטארבאקס,starbucks
BA;The Boeing Company;בואינג,boeing
GS;The Goldman Sachs Group, Inc.;גולדמן זאקס,גולדמן סאקס,גולדמן,goldman sachs
MS;Morgan Stanley;מורגן סטנלי,morgan stanley
C;Citigroup Inc.;סיטי,סיטיגרופ,סיטי גרופ,סיטיבנק,citigroup,citi
BLK;BlackRock, Inc.;בלקרוק,בלאקרוק,blackrock
SCHW;The Charles Schwab Corporation;שוואב,צ'ארלס שוואב,schwab
AXP;American Express Company;אמריקן אקספרס,אמריקן אקספרס,amex
SPGI;S&P Global Inc.;אס אנד פי גלובל
UBER;Uber Technologies, Inc.;אובר,uber
ABNB;Airbnb, Inc.;איירביאנבי,איירבנב,אייר בי אנד בי,airbnb
PYPL;PayPal Holdings, Inc.;פייפאל,פייפל,paypal
SHOP;Shopify Inc.;שופיפיי,שופיפי,shopify
PLTR;Palantir Technologies Inc.;פלנטיר,פלאנטיר,פאלאנטיר,palantir
MU;Micron Technology, Inc.;מיקרון,micron
ASML;ASML Holding N.V.;אי אס אם אל,איי אס אם אל
TSM;Taiwan Semiconductor Manufacturing Company Limited;טי אס אם סי,טייוואן סמיקונדקטור,טאיוואן סמיקונדקטור,tsmc
ARM;Arm Holdings plc;ארם,ארם הולדינגס
SNOW;Snowflake Inc.;סנופלייק,snowflake
CRWD;CrowdStrike Holdings, Inc.;קראודסטרייק,קראוד סטרייק,crowdstrike
PANW;Palo Alto Networks, Inc.;פאלו אלטו,פאלו אלטו נטוורקס,palo alto
NOW;ServiceNow, Inc.;סרוויס נאו,סרוויסנאו,servicenow
SPOT;Spotify Technology S.A.;ספוטיפיי,ספוטיפי,spotify
COIN;Coinbase Global, Inc.;קוינבייס,קוין בייס,coinbase
HON;Honeywell International Inc.;האניוול,הניוול,honeywell
UPS;United Parcel Service, Inc.;יו פי אס
FDX;FedEx Corporation;פדקס,פד אקס,fedex
LMT;Lockheed Martin Corporation;לוקהיד מרטין,לוקהיד,lockheed
RTX;RTX Corporation;ריית'און,רייתאון,raytheon
GD;General Dynamics Corporation;ג'נרל דיינמיקס,גנרל דיינמיקס
MMM;3M Company;תריאם,3אם,3m
AMGN;Amgen Inc.;אמג'ן,אמגן,amgen
GILD;Gilead Sciences, Inc.;גיליאד,גלעד,gilead
BMY;Bristol-Myers Squibb Company;בריסטול מאיירס,בריסטול מאיירס סקוויב
CVS;CVS Health Corporation;סי וי אס
MDT;Medtronic plc;מדטרוניק,medtronic
DHR;Danaher Corporation;דנהר,danaher
ISRG;Intuitive Surgical, Inc.;אינטואיטיב סרג'יקל
NEE;NextEra Energy, Inc.;נקסטרה,נקסטרה אנרג'י,nextera
DUK;Duke Energy Corporation;דיוק אנרג'י,דיוק
SO;The Southern Company;סאות'רן,סאותרן קומפני
F;Ford Motor Company;פורד,ford
GM;General Motors Company;ג'נרל מוטורס,גנרל מוטורס,general motors
TMUS;T-Mobile US, Inc.;טי מובייל,t-mobile
CMCSA;Comcast Corporation;קומקאסט,קומקסט,comcast
CHTR;Charter Communications, Inc.;צ'רטר,צ'ארטר
LOW;Lowe's Companies, Inc.;לואוס,לואו'ס,lowes
TGT;Target Corporation;טרגט,טארגט
BKNG;Booking Holdings Inc.;בוקינג,booking
MO;Altria Group, Inc.;אלטריה,altria
PM;Philip Morris International Inc.;פיליפ מוריס,פיליפ מוריס אינטרנשיונל,philip morris
MDLZ;Mondelez International, Inc.;מונדליז,מונדלז,mondelez
CL;Colgate-Palmolive Company;קולגייט,קולגייט פלמוליב,colgate
KHC;The Kraft Heinz Company;קראפט הייניץ,קראפט היינץ,קראפט
COP;ConocoPhillips;קונוקופיליפס,קונוקו פיליפס
DE;Deere & Company;ג'ון דיר,דיר,john deere
EMR;Emerson Electric Co.;אמרסון
USB;U.S. Bancorp;יו אס בנקורפ
MET;MetLife, Inc.;מטלייף,metlife
AIG;American International Group, Inc.;איי איי ג'י
BK;The Bank of New York Mellon Corporation;בנק אוף ניו יורק מלון,בי אן ווי מלון
COF;Capital One Financial Corporation;קפיטל וואן
AMT;American Tower Corporation;אמריקן טאואר
PLD;Prologis, Inc.;פרולוג'יס,פרולוגיס
SPG;Simon Property Group, Inc.;סיימון פרופרטי
CMG;Chipotle Mexican Grill, Inc.;צ'יפוטלה,צ'יפוטלי
DELL;Dell Technologies Inc.;דל,dell
HPQ;HP Inc.;אייץ' פי,hp
NOC;Northrop Grumman Corporation;נורת'רופ גראמן,נורתרופ
PANW;Palo Alto Networks, Inc.;פאלו אלטו נטוורקס
TEVA;Teva Pharmaceutical Industries Limited;טבע,טבע תעשיות פרמצבטיות,teva
CHKP;Check Point Software Technologies Ltd.;צ'ק פוינט,צק פוינט,צ'קפוינט,צ'ק פוינט תוכנה,check point,checkpoint
NICE;NICE Ltd.;נייס,nice
WIX;Wix.com Ltd.;וויקס,ויקס,wix
MNDY;monday.com Ltd.;מאנדיי,מנדיי,מאנדי,מאנדיי דוט קום,monday,monday.com
CYBR;CyberArk Software Ltd.;סייברארק,סייבר ארק,cyberark
ESLT;Elbit Systems Ltd.;אלביט,אלביט מערכות,elbit
MBLY;Mobileye Global Inc.;מובילאיי,מובילאי,מובילאיי גלובל,mobileye
NVMI;Nova Ltd.;נובה,nova
TSEM;Tower Semiconductor Ltd.;טאואר,טאואר סמיקונדקטור,tower semiconductor
CAMT;Camtek Ltd.;קמטק,camtek
ORA;Ormat Technologies, Inc.;אורמת,ormat
SEDG;SolarEdge Technologies, Inc.;סולאראדג',סולאר אדג',סולארדג',solaredge
ENLT;Enlight Renewable Energy Ltd.;אנלייט,enlight
FVRR;Fiverr International Ltd.;פייבר,fiverr
GLBE;Global-E Online Ltd.;גלובל אי,גלובלי,global-e
ICL;ICL Group Ltd.;כיל,איי סי אל,icl
INMD;InMode Ltd.;אינמוד,inmode
KRNT;Kornit Digital Ltd.;קורנית,kornit
LMND;Lemonade, Inc.;למונייד,lemonade
RDWR;Radware Ltd.;רדוור,radware
SPNS;Sapiens International Corporation N.V.;סאפיינס,ספיינס,sapiens
CEVA;CEVA, Inc.;סיווה,ceva
CGNT;Cognyte Software Ltd.;קוגנייט,cognyte
ZIM;ZIM Integrated Shipping Services Ltd.;צים,zim
CLBT;Cellebrite DI Ltd.;סלברייט,cellebrite
FROG;JFrog Ltd.;ג'יפרוג,ג'י פרוג,jfrog
S;SentinelOne, Inc.;סנטינל וואן,סנטינלוואן,sentinelone
PAYO;Payoneer Global Inc.;פיוניר,פאיוניר,payoneer
TBLA;Taboola.com Ltd.;טאבולה,טבולה,taboola
OB;Outbrain Inc.;אאוטבריין,אווטבריין,outbrain
RSKD;Riskified Ltd.;ריסקיפייד,riskified
ITRN;Ituran Location and Control Ltd.;איתוראן,ituran
GILT;Gilat Satellite Networks Ltd.;גילת,גילת לווינים,gilat
ODD;Oddity Tech Ltd.;אודיטי,oddity
NYAX;Nayax Ltd.;נאייקס,nayax
`;
// אחידות לצורך השוואה: בלי רווחים, גרשיים, נקודות ומקפים, ובלי אותיות סופיות
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
function normName(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[֑-ׇ]/g, '')
    .replace(/[ךםןףץ]/g, c => FINALS[c]).replace(/^(מניית|מניה של|מניה|חברת|החברה)\s+/, '')
    .replace(/^the\s+/, '').replace(/[\s'"`׳״.,\-_&/()]+/g, '');
}
const NAMES = (() => {
  const m = new Map(), rows = [];
  for (const line of NAME_TABLE.split('\n')) {
    const [t, en, al] = line.split(';'); if (!t || !en) continue;
    const row = { s: t.trim(), n: en.trim() }; rows.push(row);
    for (const a of [t, en.replace(/,?\s*(inc|corporation|corp|ltd|plc|co|company|incorporated|limited|n\.v|s\.a|holdings?)\.?$/i, ''), ...(al || '').split(',')]) {
      const k = normName(a); if (k && !m.has(k)) m.set(k, row);
    }
  }
  return { m, rows };
})();
const hasHeb = s => /[א-ת]/.test(s);
// חיפוש בטבלה: התאמה מלאה, ואם אין, שמות שמתחילים במה שנכתב
function lookupName(q) {
  const k = normName(q); if (!k) return { hit: null, alts: [] };
  const raw = k.length > 4 ? k.replace(/^ה/, '') : k;
  for (const key of [k, raw]) if (NAMES.m.has(key)) return { hit: NAMES.m.get(key), alts: [] };
  if (k.length < 3 || !hasHeb(k)) return { hit: null, alts: [] };
  const seen = new Set(), alts = [];
  for (const [a, row] of NAMES.m) if (hasHeb(a) === hasHeb(k) && a.startsWith(k) && !seen.has(row.s)) { seen.add(row.s); alts.push(row); }
  return alts.length === 1 ? { hit: alts[0], alts: [] } : { hit: null, alts: alts.slice(0, 5) };
}
// רשימת בחירה כשיותר מחברה אחת מתאימה
function showPicks(list, lead) {
  const m = $('goMsg'); m.className = 'msg';
  m.innerHTML = `<span>${esc(lead)}</span><span class="picks">${list.map(r => `<button type="button" class="pick" data-sym="${esc(r.s)}">${esc(r.n)} <b dir="ltr">${esc(r.s)}</b></button>`).join('')}</span>`;
  for (const b of m.querySelectorAll('.pick')) b.addEventListener('click', () => { $('q').value = b.dataset.sym; $('goForm').requestSubmit ? $('goForm').requestSubmit() : $('goBtn').click(); });
}

/* ---------- ניתוח אוטומטי לפי שם החברה ---------- */
const SECTOR_CODES = { it: 'טכנולוגיית מידע', comm: 'שירותי תקשורת', health: 'בריאות', financials: 'פיננסים', discretionary: 'צרכנות מחזורית', staples: 'צרכנות בסיסית', industrials: 'תעשייה', energy: 'אנרגיה', utilities: 'תשתיות', realestate: 'נדל״ן', materials: 'חומרי גלם' };
// שמות סקטור נקיים, כמו שמחזירים FMP ותקן GICS
const SECTOR_NAMES = { 'technology': 'it', 'information technology': 'it', 'communication services': 'comm', 'communications': 'comm', 'healthcare': 'health', 'health care': 'health', 'financial services': 'financials', 'financials': 'financials', 'financial': 'financials', 'consumer cyclical': 'discretionary', 'consumer discretionary': 'discretionary', 'consumer defensive': 'staples', 'consumer staples': 'staples', 'industrials': 'industrials', 'energy': 'energy', 'utilities': 'utilities', 'real estate': 'realestate', 'basic materials': 'materials', 'materials': 'materials' };
// לפי הענף, מהספציפי לכללי
const INDUSTRY_RULES = [
  ['realestate', /\breit\b|real estate/],
  ['utilities', /utilit|electric services|electric & other services|cogeneration|water supply|natural gas distribution|gas & other services|independent power|renewable util/],
  ['energy', /oil|gas e&p|petroleum|crude|drilling|\bcoal\b|natural gas transmission|uranium|pipeline/],
  ['health', /pharm|biotech|drug manufacturers|medical|health|diagnostic|surgical|hospital|biological|in vitro|life sciences|dental|ophthalmic|electromedical/],
  ['financials', /\bbank|insurance|capital markets|asset management|credit services|financ|brokers|financial exchanges|savings institution|investment advice|mortgage|state commercial|national commercial/],
  ['comm', /telecom|internet content|interactive media|entertainment|broadcast|advertising|publishing|cable|radiotelephone|telephone|motion picture|television|computer programming, data processing/],
  ['it', /software|semiconductor|computer|electronic|information technology|it services|communication equipment|scientific & technical instruments|consumer electronics|data processing|solar/],
  ['industrials', /machinery|aerospace|defense|airline|railroad|trucking|freight|construction & engineering|engineering & construction|electrical equipment|staffing|waste|security & protection|conglomerate|farm & heavy|tools|integrated freight|marine shipping|air courier|rental & leasing|specialty business|consulting/],
  ['materials', /chemical|steel|metal|mining|gold|silver|copper|aluminum|paper|packaging|containers|building materials|lumber|agricultural inputs|plastics|glass|cement/],
  ['staples', /beverage|food|tobacco|household|personal products|grocery|discount stores|farm products|packaged|confection|bottled|soap|cosmetic|perfume|cigarettes/],
  ['discretionary', /retail|auto|apparel|restaurant|hotel|leisure|travel|furnish|footwear|gambling|gaming|resorts|catalog|mail-order|luxury|recreational|homebuild|home improvement|eating places|motor vehicle|textile|toys/],
  ['industrials', /industrial|transport|shipping/]
];
// סקטורים של Alpha Vantage שאינם חד משמעיים, כשהענף לא עזר
const AV_SECTOR = { 'technology': 'it', 'life sciences': 'health', 'finance': 'financials', 'manufacturing': 'industrials', 'trade & services': 'discretionary', 'energy & transportation': 'energy', 'real estate & construction': 'realestate' };

/* ---------- ענפים ---------- */
// מכפיל רווח של 12 החודשים האחרונים לפי ענף (FullRatio, דצמבר 2026) וצמיחה צפויה ל־5 שנים לפי ענף (דמודרן, ינואר 2026).
// מכפיל הענף באתר = מכפיל הסקטור הצפוי מהטבלה, כפול היחס בין הענף לממוצע הסקטור שלו. כך הרמה נשארת עדכנית, והענף מבדיל בתוך הסקטור.
const IND_SRC = 'FullRatio, מכפיל רווח לפי ענף, דצמבר 2026. צמיחה צפויה לפי ענף: דמודרן, ינואר 2026';
// [שם הענף אצל הספקים, מספר חברות, מכפיל, סקטור, שם בעברית, צמיחה צפויה %, ענף מחזורי]
const INDUSTRIES = [
  ["Advertising Agencies", 25, 15.62, 'comm', "פרסום", 2.3, 0],
  ["Aerospace & Defense", 68, 28.09, 'industrials', "תעופה וביטחון", 18, 0],
  ["Agricultural Inputs", 11, 14.6, 'materials', "דשנים וחומרים לחקלאות", 12, 1],
  ["Airlines", 16, 12.6, 'industrials', "תעופה אזרחית", 15, 1],
  ["Aluminum", 4, 5.53, 'materials', "אלומיניום", 12, 1],
  ["Apparel Manufacturing", 16, 17.35, 'discretionary', "ייצור הלבשה", 13.6, 0],
  ["Apparel Retail", 28, 13.36, 'discretionary', "קמעונאות הלבשה", 8.1, 0],
  ["Asset Management", 90, 12.12, 'financials', "ניהול השקעות", 15, 0],
  ["Auto Manufacturers", 18, 6.55, 'discretionary', "יצרניות רכב", 10.2, 1],
  ["Auto Parts", 42, 13.63, 'discretionary', "חלקי רכב", 16, 1],
  ["Auto & Truck Dealerships", 21, 14.57, 'discretionary', "סוכנויות רכב", 17.8, 0],
  ["Banks - Diversified", 10, 12.74, 'financials', "בנקים גדולים", 13.7, 0],
  ["Banks - Regional", 285, 10.46, 'financials', "בנקים אזוריים", 14, 0],
  ["Beverages - Non-Alcoholic", 13, 30.03, 'staples', "משקאות קלים", 15.4, 0],
  ["Biotechnology", 445, 17.13, 'health', "ביוטכנולוגיה", 20, 0],
  ["Building Materials", 14, 22.48, 'materials', "חומרי בנייה", 10.2, 1],
  ["Building Products & Equipment", 28, 21.76, 'industrials', "מוצרי בנייה", 7.6, 1],
  ["Capital Markets", 63, 12.17, 'financials', "שוק ההון ובנקאות השקעות", 20, 0],
  ["Chemicals", 15, 11.77, 'materials', "כימיקלים", 19.8, 1],
  ["Communication Equipment", 42, 32.47, 'it', "ציוד תקשורת", 20, 0],
  ["Computer Hardware", 31, 26.81, 'it', "חומרת מחשבים", 20, 0],
  ["Conglomerates", 16, 18.9, 'industrials', "קונגלומרטים", 7.6, 0],
  ["Consulting Services", 16, 21.89, 'industrials', "ייעוץ", 12.8, 0],
  ["Copper", 5, 15.18, 'materials', "נחושת", 20, 1],
  ["Credit Services", 42, 10.49, 'financials', "אשראי ותשלומים", 20, 0],
  ["Diagnostics & Research", 41, 37.05, 'health', "אבחון ומחקר", 11, 0],
  ["Discount Stores", 8, 27.05, 'staples', "רשתות הנחות", 11.7, 0],
  ["Drug Manufacturers - General", 13, 32.26, 'health', "תרופות", 17.8, 0],
  ["Drug Manufacturers - Specialty & Generic", 46, 16.87, 'health', "תרופות גנריות ומיוחדות", 17.8, 0],
  ["Education & Training Services", 20, 17.78, 'discretionary', "חינוך והכשרה", 19, 0],
  ["Electrical Equipment & Parts", 39, 22.99, 'industrials', "ציוד חשמלי", 18.9, 0],
  ["Electronic Components", 37, 29.83, 'it', "רכיבים אלקטרוניים", 17.7, 1],
  ["Electronic Gaming & Multimedia", 14, 5.48, 'comm', "משחקי מחשב", 20.6, 0],
  ["Electronics & Computer Distribution", 9, 19.53, 'it', "הפצת אלקטרוניקה", 9.5, 0],
  ["Engineering & Construction", 38, 29.13, 'industrials', "הנדסה ובנייה", 21, 0],
  ["Entertainment", 36, 17.33, 'comm', "בידור", 5.8, 0],
  ["Farm & Heavy Construction Machinery", 20, 23.89, 'industrials', "מכונות כבדות", 13.6, 1],
  ["Farm Products", 14, 24.62, 'staples', "מוצרי חקלאות", 12, 0],
  ["Food Distribution", 9, 27.35, 'staples', "הפצת מזון", 15, 0],
  ["Footwear & Accessories", 9, 11.92, 'discretionary', "הנעלה ואביזרים", 7.3, 0],
  ["Furnishings, Fixtures & Appliances", 22, 16.29, 'discretionary', "ריהוט ומכשירי בית", 12.3, 0],
  ["Gambling", 8, 20.33, 'discretionary', "הימורים", 13.6, 0],
  ["Gold", 37, 14.07, 'materials', "זהב", 20, 1],
  ["Grocery Stores", 10, 12.71, 'staples', "רשתות מזון", 11.1, 0],
  ["Healthcare Plans", 10, 21.75, 'health', "ביטוח בריאות", 15, 0],
  ["Health Information Services", 37, 32.35, 'health', "מידע ותוכנה לבריאות", 11.2, 0],
  ["Home Improvement Retail", 6, 19.53, 'discretionary', "קמעונאות לבית", 17, 0],
  ["Household & Personal Products", 22, 24.24, 'staples', "מוצרי בית וטיפוח", 8, 0],
  ["Industrial Distribution", 17, 25.65, 'industrials', "הפצה תעשייתית", 9.5, 0],
  ["Information Technology Services", 48, 18.9, 'it', "שירותי מחשוב", 12.3, 0],
  ["Insurance Brokers", 15, 20.16, 'financials', "סוכנויות ביטוח", 15, 0],
  ["Insurance - Diversified", 11, 10.41, 'financials', "ביטוח מגוון", 15, 0],
  ["Insurance - Life", 16, 9.88, 'financials', "ביטוח חיים", 8, 0],
  ["Insurance - Property & Casualty", 37, 10.81, 'financials', "ביטוח כללי", 15.3, 0],
  ["Insurance - Reinsurance", 7, 7.96, 'financials', "ביטוח משנה", 10, 0],
  ["Insurance - Specialty", 20, 10.1, 'financials', "ביטוח מיוחד", 15, 0],
  ["Integrated Freight & Logistics", 19, 22.41, 'industrials', "הובלה ולוגיסטיקה", 15.8, 1],
  ["Internet Content & Information", 45, 18.37, 'comm', "תוכן ומידע באינטרנט", 20.9, 0],
  ["Internet Retail", 27, 20.47, 'discretionary', "מסחר מקוון", 20.9, 0],
  ["Leisure", 26, 20.9, 'discretionary', "פנאי", 10, 0],
  ["Lodging", 7, 35.1, 'discretionary', "מלונאות", 13.6, 0],
  ["Luxury Goods", 9, 10.55, 'discretionary', "מוצרי יוקרה", 13.6, 0],
  ["Marine Shipping", 30, 9.63, 'industrials', "ספנות", 16.4, 1],
  ["Medical Care Facilities", 39, 22.92, 'health', "מוסדות רפואיים", 15, 0],
  ["Medical Devices", 105, 25.3, 'health', "מכשור רפואי", 11.1, 0],
  ["Medical Distribution", 4, 26.09, 'health', "הפצה רפואית", 12.6, 0],
  ["Medical Instruments & Supplies", 42, 32.14, 'health', "ציוד ואספקה רפואיים", 11.1, 0],
  ["Metal Fabrication", 15, 23.46, 'industrials', "עיבוד מתכת", 13.6, 1],
  ["Mortgage Finance", 14, 8.26, 'financials', "משכנתאות", 15, 0],
  ["Oil & Gas E&P", 61, 9.96, 'energy', "חיפוש והפקת נפט וגז", 4.9, 1],
  ["Oil & Gas Equipment & Services", 45, 20.68, 'energy', "ציוד ושירותי נפט", 3.5, 1],
  ["Oil & Gas Integrated", 10, 12.55, 'energy', "חברות נפט משולבות", 4.1, 1],
  ["Oil & Gas Midstream", 41, 12.17, 'energy', "הולכת נפט וגז", 12.7, 0],
  ["Oil & Gas Refining & Marketing", 18, 7.68, 'energy', "זיקוק ושיווק דלק", 4.1, 1],
  ["Other Industrial Metals & Mining", 25, 19.54, 'materials', "מתכות וכרייה", 20, 1],
  ["Other Precious Metals & Mining", 14, 13.45, 'materials', "מתכות יקרות", 20, 1],
  ["Packaged Foods", 46, 16.65, 'staples', "מזון ארוז", 2.7, 0],
  ["Packaging & Containers", 20, 22.33, 'materials', "אריזה", 19, 0],
  ["Personal Services", 10, 16.88, 'discretionary', "שירותים אישיים", 12.8, 0],
  ["Pollution & Treatment Controls", 14, 24.67, 'industrials', "טיפול בזיהום", 12.2, 0],
  ["Publishing", 6, 16.82, 'comm', "הוצאה לאור", 9.4, 0],
  ["Railroads", 8, 22.37, 'industrials', "רכבות", 7.7, 0],
  ["Real Estate - Development", 10, 14.46, 'realestate', "ייזום נדל״ן", 5, 1],
  ["Real Estate Services", 25, 35.19, 'realestate', "שירותי נדל״ן", 15, 0],
  ["Recreational Vehicles", 12, 21.37, 'discretionary', "כלי פנאי", 10, 1],
  ["REIT - Diversified", 15, 26.54, 'realestate', "קרן ריט מגוונת", 4.3, 0],
  ["REIT - Healthcare Facilities", 17, 26.17, 'realestate', "קרן ריט לבריאות", 4.3, 0],
  ["REIT - Hotel & Motel", 13, 32.95, 'realestate', "קרן ריט למלונות", 4.3, 0],
  ["REIT - Industrial", 15, 28.28, 'realestate', "קרן ריט לתעשייה", 4.3, 0],
  ["REIT - Mortgage", 35, 22.79, 'realestate', "קרן ריט למשכנתאות", 4.3, 0],
  ["REIT - Office", 20, 28.93, 'realestate', "קרן ריט למשרדים", 4.3, 0],
  ["REIT - Residential", 18, 26.97, 'realestate', "קרן ריט למגורים", 4.3, 0],
  ["REIT - Retail", 24, 31.22, 'realestate', "קרן ריט למסחר", 4, 0],
  ["REIT - Specialty", 17, 35.2, 'realestate', "קרן ריט מיוחדת", 4.3, 0],
  ["Rental & Leasing Services", 19, 21.92, 'industrials', "השכרה וליסינג", 12, 0],
  ["Residential Construction", 17, 13.73, 'discretionary', "בנייה למגורים", 3, 1],
  ["Resorts & Casinos", 17, 16.94, 'discretionary', "אתרי נופש וקזינו", 13.6, 0],
  ["Restaurants", 42, 21.68, 'discretionary', "מסעדות", 3.5, 0],
  ["Scientific & Technical Instruments", 26, 34.52, 'it', "מכשירים מדעיים", 17.7, 0],
  ["Security & Protection Services", 16, 22.35, 'industrials', "אבטחה", 12.8, 0],
  ["Semiconductor Equipment & Materials", 29, 44.43, 'it', "ציוד לייצור שבבים", 18.7, 1],
  ["Semiconductors", 64, 38.86, 'it', "שבבים", 22.9, 1],
  ["Software - Application", 168, 29.06, 'it', "תוכנה יישומית", 22.8, 0],
  ["Software - Infrastructure", 125, 30.2, 'it', "תוכנת תשתית", 22.8, 0],
  ["Solar", 17, 15.96, 'it', "אנרגיה סולארית", 7.8, 1],
  ["Specialty Business Services", 28, 25.39, 'industrials', "שירותים עסקיים", 12.8, 0],
  ["Specialty Chemicals", 52, 23.36, 'materials', "כימיקלים מיוחדים", 8.5, 1],
  ["Specialty Industrial Machinery", 65, 24.99, 'industrials', "מכונות תעשייתיות", 13.6, 0],
  ["Specialty Retail", 33, 17.21, 'discretionary', "קמעונאות מתמחה", 8.1, 0],
  ["Staffing & Employment Services", 20, 20.43, 'industrials', "השמה וכוח אדם", 12.8, 1],
  ["Steel", 13, 15.72, 'materials', "פלדה", 16, 1],
  ["Telecom Services", 34, 14.2, 'comm', "תקשורת", 5.4, 0],
  ["Tobacco", 7, 20.39, 'staples', "טבק", 6.1, 0],
  ["Tools & Accessories", 9, 22.26, 'industrials', "כלי עבודה", 13.6, 0],
  ["Travel Services", 13, 20.97, 'discretionary', "שירותי תיירות", 13.6, 0],
  ["Trucking", 15, 28.74, 'industrials', "הובלה במשאיות", 20, 1],
  ["Utilities - Diversified", 7, 16.22, 'utilities', "תשתיות מגוונות", 6.9, 0],
  ["Utilities - Regulated Electric", 33, 19.18, 'utilities', "חברות חשמל", 6.9, 0],
  ["Utilities - Regulated Gas", 14, 17.62, 'utilities', "חברות גז", 6.9, 0],
  ["Utilities - Regulated Water", 12, 20.59, 'utilities', "חברות מים", 7.7, 0],
  ["Waste Management", 15, 22.5, 'industrials', "פסולת ומחזור", 12.2, 0]
].map(([k, n, pe, sec, he, g, cyc]) => ({ k, n, pe, sec, he, g, cyc: !!cyc }));
const IND_AVG = {};
{ const s = {}; for (const r of INDUSTRIES) { s[r.sec] = s[r.sec] || [0, 0]; s[r.sec][0] += r.n * r.pe; s[r.sec][1] += r.n; } for (const k in s) IND_AVG[k] = s[k][0] / s[k][1]; }
const ALL_AVG = INDUSTRIES.reduce((a, r) => a + r.n * r.pe, 0) / INDUSTRIES.reduce((a, r) => a + r.n, 0);
const IND_BY = Object.fromEntries(INDUSTRIES.map(r => [r.k.toLowerCase(), r]));
const FIN_IND = new Set(INDUSTRIES.filter(r => r.sec === 'financials').map(r => r.he));
const IND_HE = new Set(INDUSTRIES.map(r => r.he));
// שמות ענפים של Alpha Vantage ושל תקן SIC, מהספציפי לכללי
const IND_RULES = [
  [/semiconductor equip|semiconductor machinery|special industry machinery/, 'Semiconductor Equipment & Materials'], [/semiconductor/, 'Semiconductors'],
  [/consumer electronics|household audio & video/, 'Computer Hardware'],
  [/prepackaged software|software/, 'Software - Application'], [/electronic computers|computer storage|computer peripheral|computer terminals|computer hardware/, 'Computer Hardware'],
  [/computer integrated|computer processing|data processing|computer programming services|information technology services|it services/, 'Information Technology Services'],
  [/communications equipment|telephone & telegraph apparatus/, 'Communication Equipment'], [/electronic components|printed circuit/, 'Electronic Components'],
  [/national commercial banks/, 'Banks - Diversified'], [/state commercial banks|savings institution|banks/, 'Banks - Regional'],
  [/life insurance/, 'Insurance - Life'], [/fire, marine|casualty|property & casualty|property and casualty/, 'Insurance - Property & Casualty'], [/insurance agents|insurance brokers/, 'Insurance Brokers'], [/insurance/, 'Insurance - Diversified'],
  [/real estate investment trust|\breit/, 'REIT - Diversified'], [/real estate agents|real estate managers|real estate services/, 'Real Estate Services'], [/subdividers|real estate development|land subdivid/, 'Real Estate - Development'], [/mortgage bankers|mortgage finance|loan correspondents/, 'Mortgage Finance'],
  [/construction machinery|construction, mining & materials handling|farm machinery|mining machinery/, 'Farm & Heavy Construction Machinery'], [/security brokers|investment advice|capital markets/, 'Capital Markets'], [/personal credit|business credit|credit services|finance services/, 'Credit Services'],
  [/pharmaceutical preparations/, 'Drug Manufacturers - General'], [/biological products|in vitro|biotech/, 'Biotechnology'],
  [/surgical|medical instruments|electromedical|orthopedic|medical devices/, 'Medical Devices'], [/hospital & medical service plans|health plans/, 'Healthcare Plans'],
  [/crude petroleum|oil & gas e&p/, 'Oil & Gas E&P'], [/petroleum refining/, 'Oil & Gas Integrated'], [/oil & gas field services|oil and gas field/, 'Oil & Gas Equipment & Services'],
  [/motor vehicles & passenger car|auto manufacturers/, 'Auto Manufacturers'], [/motor vehicle parts|auto parts/, 'Auto Parts'],
  [/retail-catalog|mail-order|internet retail/, 'Internet Retail'], [/services-computer programming, data processing|internet content/, 'Internet Content & Information'],
  [/telephone communications|radiotelephone|telecom/, 'Telecom Services'], [/electric services|electric & other services/, 'Utilities - Regulated Electric'],
  [/aircraft|guided missiles|aerospace/, 'Aerospace & Defense'], [/beverages/, 'Beverages - Non-Alcoholic'], [/railroad/, 'Railroads'], [/steel/, 'Steel'],
  [/retail-variety stores|discount stores/, 'Discount Stores'], [/eating places|restaurant/, 'Restaurants'], [/grocery/, 'Grocery Stores'],
  [/soap|perfume|cosmetic|household/, 'Household & Personal Products'], [/cigarettes|tobacco/, 'Tobacco'], [/trucking/, 'Trucking'], [/air transportation|airlines/, 'Airlines']
];
// שמות הענפים של Financial Modeling Prep, שכתובים לרוב בצורה "תחום - ענף", מול שמות הענפים בטבלה
const IND_ALIAS = {
  'auto - manufacturers': 'Auto Manufacturers', 'auto - parts': 'Auto Parts', 'auto - dealerships': 'Auto & Truck Dealerships', 'auto - recreational vehicles': 'Recreational Vehicles',
  'agricultural - machinery': 'Farm & Heavy Construction Machinery', 'agricultural farm products': 'Farm Products', 'agricultural - commodities/milling': 'Farm Products',
  'industrial - machinery': 'Specialty Industrial Machinery', 'industrial - distribution': 'Industrial Distribution', 'industrial - pollution & treatment controls': 'Pollution & Treatment Controls',
  'industrial - specialties': 'Specialty Industrial Machinery', 'industrial - capital goods': 'Specialty Industrial Machinery', 'industrial materials': 'Other Industrial Metals & Mining',
  'manufacturing - tools & accessories': 'Tools & Accessories', 'manufacturing - metal fabrication': 'Metal Fabrication', 'manufacturing - textiles': 'Apparel Manufacturing', 'manufacturing - miscellaneous': 'Specialty Industrial Machinery',
  'medical - devices': 'Medical Devices', 'medical - healthcare plans': 'Healthcare Plans', 'medical - instruments & supplies': 'Medical Instruments & Supplies', 'medical - diagnostics & research': 'Diagnostics & Research',
  'medical - distribution': 'Medical Distribution', 'medical - care facilities': 'Medical Care Facilities', 'medical - pharmaceuticals': 'Drug Manufacturers - Specialty & Generic', 'medical - specialties': 'Medical Instruments & Supplies',
  'medical - equipment & services': 'Medical Devices', 'medical - healthcare information services': 'Health Information Services', 'drug manufacturers - specialty & generic': 'Drug Manufacturers - Specialty & Generic',
  'chemicals - specialty': 'Specialty Chemicals', 'oil & gas exploration & production': 'Oil & Gas E&P', 'oil & gas drilling': 'Oil & Gas Equipment & Services', 'oil & gas energy': 'Oil & Gas Integrated',
  'hardware, equipment & parts': 'Electronic Components', 'construction': 'Engineering & Construction', 'construction materials': 'Building Materials', 'home builders': 'Residential Construction',
  'financial - credit services': 'Credit Services', 'financial - capital markets': 'Capital Markets', 'financial - data & stock exchanges': 'Capital Markets', 'financial - mortgages': 'Mortgage Finance', 'financial - conglomerates': 'Conglomerates',
  'insurance - brokers': 'Insurance Brokers', 'asset management - income': 'Asset Management', 'asset management - global': 'Asset Management',
  'real estate - services': 'Real Estate Services', 'real estate - development': 'Real Estate - Development', 'real estate - diversified': 'Real Estate Services',
  'software - services': 'Information Technology Services', 'consumer electronics': 'Computer Hardware',
  'apparel - retail': 'Apparel Retail', 'apparel - manufacturers': 'Apparel Manufacturing', 'apparel - footwear & accessories': 'Footwear & Accessories', 'home improvement': 'Home Improvement Retail', 'department stores': 'Specialty Retail',
  'food confectioners': 'Packaged Foods', 'beverages - alcoholic': 'Beverages - Non-Alcoholic', 'beverages - wineries & distilleries': 'Beverages - Non-Alcoholic', 'travel lodging': 'Lodging', 'gambling, resorts & casinos': 'Resorts & Casinos',
  'telecommunications services': 'Telecom Services', 'broadcasting': 'Entertainment', 'airlines, airports & air services': 'Airlines', 'general transportation': 'Integrated Freight & Logistics',
  'silver': 'Other Precious Metals & Mining', 'paper, lumber & forest products': 'Building Materials', 'renewable utilities': 'Utilities - Diversified', 'regulated electric': 'Utilities - Regulated Electric',
  'regulated gas': 'Utilities - Regulated Gas', 'regulated water': 'Utilities - Regulated Water', 'diversified utilities': 'Utilities - Diversified', 'independent power producers': 'Utilities - Diversified',
  'personal products & services': 'Household & Personal Products', 'specialty business services': 'Specialty Business Services'
};
function indFind(raw) {
  const s = String(raw || '').toLowerCase().trim(); if (!s) return null;
  if (IND_BY[s]) return IND_BY[s];
  if (IND_ALIAS[s] && IND_BY[IND_ALIAS[s].toLowerCase()]) return IND_BY[IND_ALIAS[s].toLowerCase()];
  // "תחום - ענף" בסדר הפוך, למשל "Auto - Parts" מול "Auto Parts"
  const m = s.match(/^(.+?) - (.+)$/); if (m) { for (const t of [`${m[1]} ${m[2]}`, `${m[2]} ${m[1]}`, m[2]]) if (IND_BY[t]) return IND_BY[t]; }
  for (const [re, k] of IND_RULES) if (re.test(s)) return IND_BY[k.toLowerCase()];
  return null;
}
// בנקים וחברות ביטוח נמדדים לפי ההון העצמי, וקרנות נדל״ן לפי התזרים מהנכסים
const methodOf = r => !r ? 'pe' : /^banks|^insurance(?! brokers)|^mortgage finance|^reit - mortgage/i.test(r.k) ? 'bank' : /^reit/i.test(r.k) ? 'reit' : 'pe';
function indMult(r) {
  const sec = SECTOR_CODES[r.sec], s = SECT.find(x => x.n === sec);
  // ענפי נדל״ן שאינם קרנות: מכפיל סקטור הנדל״ן מושפע מהפחת של הקרנות, ולכן משווים את הענף לממוצע של כל הענפים ומכפילים במכפיל המדד
  if (r.sec === 'realestate' && methodOf(r) === 'pe') { const rel = Math.max(0.6, Math.min(1.8, r.pe / ALL_AVG)); return { m: r1(T.mktPE * rel), rel: Math.round(rel * 100) / 100, secName: 'המדד', secM: T.mktPE }; }
  if (!s || !pos(s.m) || !IND_AVG[r.sec]) return null;
  const rel = Math.max(0.6, Math.min(1.8, r.pe / IND_AVG[r.sec]));
  return { m: r1(s.m * rel), rel: Math.round(rel * 100) / 100, secName: sec, secM: s.m };
}
const indTxt = (r, im) => `${r.he}: מכפיל ${im.m}, כלומר מכפיל ${im.secName} (${im.secM}) כפול ${im.rel}, היחס בין הענף לממוצע הסקטור (${IND_SRC})`;
function secCode(sector, industry, preferIndustry) {
  const s = String(sector || '').toLowerCase().trim(), ind = String(industry || '').toLowerCase();
  if (SECTOR_CODES[s]) return s;
  if (!preferIndustry && SECTOR_NAMES[s]) return SECTOR_NAMES[s];
  for (const [c, re] of INDUSTRY_RULES) if (ind && re.test(ind)) return c;
  return SECTOR_NAMES[s] || AV_SECTOR[s] || null;
}
// מכפיל סקטור: מהטבלה, אחרת מכפיל שנמצא עם מקור, אחרת הממוצע של המדד
function pickSector(code, rawName, pe) {
  const sec = code && SECTOR_CODES[code], si = sec ? SECT.findIndex(x => x.n === sec) : -1;
  if (si >= 0 && pos(SECT[si].m)) return { m: SECT[si].m, txt: `${sec}, מכפיל ${SECT[si].m} (${SECT[si].src})${code === 'realestate' ? '. בנדל״ן מכפיל רווח הוא מדד חלש, כי פחת על הנכסים מקטין את הרווח, אז כדאי לבדוק את התוצאה בזהירות' : ''}` };
  const nm = rawName ? String(rawName).slice(0, 40) : 'הסקטור';
  if (pe && pos(num(pe.value)) && num(pe.value) < 80) return { m: r1(num(pe.value)), txt: `${nm}, מכפיל ${r1(num(pe.value))} שנמצא ברשת`, source: pe.source, period: pe.period, est: true };
  return { m: SECT[0].m, txt: `לא מצאתי מכפיל ל${nm === 'הסקטור' ? 'סקטור' : `סקטור ${nm}`}, אז השתמשתי בממוצע השוק (${SECT[0].m}). כדאי לתקן בעריכה`, est: true };
}
function parseRevF(arr, key = 'revenue') {
  if (!Array.isArray(arr)) return null;
  const o = {};
  for (const r of arr) { const y = effY(r && r.fiscalYearEnd, parseInt(r && (r.year ?? r.y), 10)), v = num(r && (key === 'revenue' ? r.revenue ?? r.rev : r[key])); if (y >= Y - 2 && y <= Y + 6 && (key === 'revenue' ? pos(v) : has(v))) o[y] = v; }
  return Object.keys(o).length ? o : null;
}
function parseHist(arr) {
  if (!Array.isArray(arr)) return null;
  const rows = arr.map(h => ({ y: effY(h && h.fiscalYearEnd, parseInt(h && (h.year ?? h.y), 10)), rev: num(h && (h.revenue ?? h.rev)), ni: num(h && (h.netIncome ?? h.ni)) }))
    .filter(h => h.y > 1990 && h.y <= Y + 1 && (has(h.rev) || has(h.ni)));
  const seen = new Set(), out = [];
  for (const h of rows.sort((a, b) => a.y - b.y)) if (!seen.has(h.y)) { seen.add(h.y); out.push(h); }
  return out.length ? out.slice(-5) : null;
}

// מצב: claude = חיפוש ברשת דרך Claude, prov = ספק נתונים עם מפתח, none = רק עריכה ידנית
let MODE = window.claude ? 'wait' : 'prov', sampleApi = null, busy = false, RUN = 0, CTRL = null, CLRUN = false;
function setMode(m) {
  MODE = m;
  const intro = $('goIntro');
  if (m === 'claude') intro.textContent = 'Claude מחפש ברשת את הנתונים העדכניים ועונה על השאלות על העסק, עם מקור לכל דבר. לוקח דקה או שתיים, ועובד למי שמחובר ל־Claude, במכסת השימוש שלו.';
  else if (m === 'prov') intro.textContent = 'כותבים שם של חברה, בעברית או באנגלית, או טיקר של מניה שנסחרת בארה״ב. הנתונים מגיעים מספק נתונים, עם מפתח גישה חינמי ששומרים פעם אחת.';
  else if (m === 'none') intro.textContent = 'בדיקה אוטומטית לא זמינה כאן. אפשר להכניס את הנתונים בעריכה, למטה.';
  else intro.textContent = '';
  if (m === 'none') $('editDet').open = true;
  $('goBtn').disabled = m === 'none' || m === 'wait';
  if (m === 'prov') { const k = store.get('sa.key.fmp') || store.get('sa.key.av') || store.get('sa.key'); $('keySaved').hidden = !k; $('keyBox').hidden = !!k; }
  else { $('keySaved').hidden = true; $('keyBox').hidden = true; }
}
setMode(MODE);
if (MODE === 'wait') (async () => {
  try {
    const sm = typeof window.claude.use === 'function' ? await window.claude.use('sample') : null;
    const lim = sm ? await sm.limits() : null;
    if (sm && lim && lim.webSearch) { sampleApi = sm; setMode('claude'); return; }
  } catch (e) { /* נשארים בלי חיפוש */ }
  setMode('none');
})();

function clearSources() { $('srcList').textContent = ''; $('srcDet').hidden = true; }
function addSource(r) {
  const li = document.createElement('li');
  // מספר שלילי נשאר עם הסימן שלו גם בשורה בעברית
  li.append(BT(`${r.label}: ${r.shown}${r.period ? ` (${r.period})` : ''}`));
  if (/^https:\/\//i.test(r.source || '')) {
    li.append(' · ');
    const a = document.createElement('a'); a.href = r.source; a.target = '_blank'; a.rel = 'noopener noreferrer';
    let host = r.source; try { host = new URL(r.source).hostname.replace(/^www\./, ''); } catch (e) {}
    a.textContent = host; li.append(a);
  }
  if (r.why) { const w = document.createElement('span'); w.className = 'w'; w.innerHTML = B(r.why); li.append(w); }
  $('srcList').append(li);
  $('srcDet').hidden = false;
  $('srcCount').textContent = String($('srcList').children.length);
}
function busyMsg(t) { const m = $('goMsg'); m.className = 'msg busy'; m.textContent = t; }
function cleanQuery(s) { return String(s || '').replace(/[\u0000-\u001f<>{}`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
const FY_LAB = { ni: 'רווח נקי צפוי ב־', eps: 'רווח למניה צפוי ב־', rev: 'הכנסות צפויות ב־' };
function relabelFiscal() {
  for (const f of CONFIG.fields) {
    if (!f.fy) continue;
    f.l = FY_LAB[f.k.replace(/\d/g, '')] + fyLab(f.fy);
    const el = document.querySelector(`label[for="f-${f.k}"]`);
    if (el && el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = f.l + (f.u ? ' ' : '');
  }
}
function applyData(data, opts) {
  for (const k of Object.keys(data)) if (!FMAP[k] || data[k] == null || data[k] === '' || (typeof data[k] === 'number' && !isFinite(data[k]))) delete data[k];
  const n = setData(data, true); setQual({}, true);
  for (const el of document.querySelectorAll('.q.est')) el.classList.remove('est');
  $('ticker').value = opts.ticker || ''; $('typeSel').value = 'auto'; syncSectSel(); demoNote('');
  for (const k of Object.keys(data)) $('f-' + k).classList.add('fetched');
  AUTO.on = true; AUTO.sic = typeof opts.sic === 'number' ? opts.sic : null; AUTO.rfSrc = opts.rfSrc || null; AUTO.pyAvail = opts.pyAvail || null; AUTO.fx = opts.fx || null; HIST = opts.hist || null; ANALYST = opts.analyst || null; REVF = opts.revF || null; NIF = opts.niF || null; TTMY = opts.ttmY || null; SECM = opts.secM || null; BASISK = opts.basisK ?? null; FCFNI = opts.fcfNi ?? null; AUTO.light = []; AUTO.low = []; AUTO.qwhy = {}; AUTO.hand = {}; AUTO.qsrc = ''; AUTO.clq = null; AUTO.clf = null; AUTO.clSum = null; AUTO.via = opts.via || ''; AUTO.per = opts.per || null; SANITY = opts.sanity || []; CFOLD = opts.cfOld || null; DIL1 = opts.dil1 ?? null; QTR = opts.qtr || null; REP = opts.rep || null; relabelFiscal();
  for (const n of document.querySelectorAll('.qauto')) n.remove();
  return n;
}
// התוצאה של אותו ניתוח התעדכנה בלי חיפוש חדש: מעדכנים גם את מה שנשמר בהיסטוריה
function sapRefresh() { if (window.SAP && SAP.refresh && AUTO.on && LAST) SAP.refresh(LAST.main, { Y, ver: CONFIG.meta.version, mode: AUTO.via || MODE, raw: AUTO.via === 'claude' ? RAW : null }); }
let RAW = null;
function showResult() { run(); if (window.SAP && AUTO.on && LAST) SAP.saved(LAST.main, LAST.other, { auto: true, Y, ver: CONFIG.meta.version, mode: AUTO.via || MODE, ticker: $('ticker').value, raw: AUTO.via === 'claude' ? RAW : null }); const r = $('report'); r.classList.remove('fresh'); void r.offsetWidth; r.classList.add('fresh'); r.scrollIntoView({ block: 'start' }); }

/* --- Claude: שתי בקשות במקביל, מספרים ותשובות --- */
const FETCH_KEYS = ['name', 'country', 'productRevenue', 'biotech', 'price', 'shares', 'insiderPct', 'revGrowth', 'revGrowth3y', 'profitYears', 'revTTM', 'revPeak', 'niTTM', 'niPeak', 'niRest', 'ni1', 'ni2', 'ni3', 'ni4', 'ni5', 'eps1', 'eps2', 'eps3', 'eps4', 'eps5', 'rev2', 'dilution', 'cash', 'debt', 'debtDue', 'fcfTTM', 'sbcTTM', 'intCov', 'curRatio', 'roic'];
const FETCH_DESC = {
  name: 'company name in English (text)', country: '"us" if headquartered in the US or Canada, "dev" if in another developed market (Western Europe, UK, Ireland, Switzerland, Japan, Australia, New Zealand, Singapore, Hong Kong, Israel, Bermuda), otherwise "em"', productRevenue: '"yes" if it already has revenue from its own product, else "no"', biotech: '"yes" if it is a biotech or drug developer, else "no"',
  price: 'latest share price, USD', shares: 'diluted shares outstanding, millions', insiderPct: 'percent of shares held by insiders (e.g. 8 for 8%)',
  revGrowth: 'revenue growth over the last 12 months vs the 12 months before, percent', revGrowth3y: 'analyst consensus average annual revenue growth for the next 3 years, percent',
  profitYears: 'number of consecutive most recent fiscal years with positive net income', revTTM: 'revenue, trailing 12 months, USD millions', revPeak: 'highest annual revenue ever, USD millions',
  niTTM: 'net income (GAAP), trailing 12 months, USD millions, negative if loss', niPeak: 'highest annual net income ever, USD millions', niRest: 'expected net loss for the rest of the current fiscal year (the one now in progress), USD millions, only if it is losing money now',
  ni1: 'analyst consensus net income for FY1 (see fy1End), USD millions', ni2: 'same for the fiscal year after FY1', ni3: 'same for two fiscal years after FY1', ni4: 'same for three fiscal years after FY1, only if available', ni5: 'same for four fiscal years after FY1, only if available',
  eps1: 'analyst consensus EPS for FY1, USD', eps2: 'same for the fiscal year after FY1', eps3: 'same for two fiscal years after FY1', eps4: 'same for three fiscal years after FY1, only if available', eps5: 'same for four fiscal years after FY1, only if available',
  rev2: 'analyst consensus revenue for the fiscal year after FY1, USD millions', dilution: 'average yearly change in share count over the last 3 years, percent (negative if buybacks shrink it)',
  cash: 'cash, equivalents and short-term investments, latest quarter, USD millions', debt: 'total debt, latest quarter, USD millions', debtDue: 'debt due within the next 12 months: current portion of long-term debt plus short-term borrowings, latest quarter, USD millions',
  fcfTTM: 'free cash flow (operating cash flow minus capital expenditure), last fiscal year, USD millions', sbcTTM: 'stock-based compensation expense, last fiscal year, USD millions',
  intCov: 'operating income divided by interest expense, last fiscal year (times)', roic: 'median return on invested capital over the last 5 fiscal years, percent', curRatio: 'current assets divided by current liabilities, latest quarter (times)'
};
const QEN = {
  oneTime: 'Recent and forecast net income are free of large one-time items (asset sales, big write-downs, legal settlements)',
  noDependence: 'No single customer or contract makes up a large share (over about 20%) of revenue',
  aiSafe: 'No new technology, including AI, credibly threatens to replace the main product',
  founderStays: 'No recent or announced departure of a key CEO or founder who led the success',
  cyclical: 'The business is not cyclical, or current earnings are not at a cyclical peak',
  fcNotWorse: 'Consensus estimates for the next two years were not cut over the last three months',
  predictable: 'Revenue and earnings have been steady and predictable, without large surprises',
  noJump: 'Earnings growth does not come mainly from acquisitions',
  noDivTrap: 'Dividends paid do not exceed earnings (payout ratio under 100%), or it pays no dividend',
  leader: 'It has a clear competitive advantage (brand, technology, cost, network)',
  momentum: 'Revenue growth has not stalled in the last few quarters',
  noInsiderSale: 'No large insider selling in the last six months beyond routine planned sales',
  insiderBuy: 'Insiders bought shares on the open market in the last six months',
  product: 'Its product is expected to reach the market and earn revenue within two years',
  noDilution: 'It has enough funding to reach profit without a large share issuance',
  mgmt: 'Management has a proven track record in this field'
};
const today = () => new Date().toISOString().slice(0, 10);
const fyCut = () => new Date(Date.now() + 91 * DAY).toISOString().slice(0, 10);
function numbersPrompt(q) {
  return `The user typed ${JSON.stringify(q)} to name a publicly traded company (a company name in any language, or a ticker). Identify the company and its main listing; if several match, pick the largest listed one. Search the web for current figures from reliable financial sources (company filings, exchanges, major financial data sites). Today is ${today()}.
Return ONLY a JSON object, no prose:
{"ticker":"<main ticker>","name":"<company name in English>","sector":"<its GICS sector as one of: it, comm, health, financials, discretionary, staples, industrials, energy, utilities, realestate, materials>","sectorName":"<its GICS sector in English>","sectorPE":{"value":<forward 12-month P/E of that sector in the S&P 500>,"source":"<https URL>","period":"<date>"},"history":[{"year":<fiscal year>,"fiscalYearEnd":"<YYYY-MM-DD>","revenue":<USD millions>,"netIncome":<USD millions>,"freeCashFlow":<USD millions>,"operatingCashFlow":<USD millions>,"operatingIncome":<USD millions>,"equity":<shareholders equity at year end, USD millions>,"dilutedEps":<USD>,"pe":<P/E ratio at fiscal year end, trailing>}],"fields":{"<key>":{"value":<number, or text where stated>,"period":"<date or fiscal period>","source":"<https URL of the page it came from>"}},"notes":"<one short sentence in Hebrew on anything uncertain, or empty>"}
history: the last 5 completed fiscal years, oldest first; leave out any item you did not find.
industry: also add "industry":"<the one best match from this list: ${INDUSTRIES.map(r => r.k).join('; ')}>", "depreciation":<depreciation and amortization, last fiscal year, USD millions>, "operatingCashFlow":<operating cash flow, same fiscal year as fcfTTM, USD millions> and "treasury10y":{"value":<current US 10-year Treasury yield, percent>,"date":"<date>","source":"<https URL>"}.
fy1End: also add "fy1End":"<YYYY-MM-DD>", the end date of FY1, the company's first fiscal year that ends after ${fyCut()}. Every forecast below is by the company's own fiscal years, counted from FY1.
reportingCurrency: also add "reportingCurrency":"<ISO code of the currency of its financial statements, e.g. USD or TWD>" and "marketCap":<market capitalization, USD millions>.
revForecast: also add "revForecast":[{"year":<fiscal year>,"fiscalYearEnd":"<YYYY-MM-DD>","revenue":<analyst consensus revenue, USD millions>,"netIncome":<analyst consensus net income, USD millions>}] for every fiscal year after the last completed one that has a consensus, including the current fiscal year if it is not reported yet, up to four years after FY1. For banks and other lenders, give revenue in history and revForecast as the same measure in both: total net revenue (net interest income plus noninterest income), never gross interest income.
analysts: the current Wall Street analyst consensus for the stock, from one reliable source (for example a major financial data site): "analysts":{"rating":"<strong buy|buy|hold|sell|strong sell>","count":<number of analysts>,"strongBuy":<n>,"buy":<n>,"hold":<n>,"sell":<n>,"strongSell":<n>,"target":<average 12-month price target in USD>,"targetLow":<lowest>,"targetHigh":<highest>,"date":"<date>","source":"<https URL>"}. Leave out any part you did not find.
All money in US dollars, except: if the company reports in another currency, give every money field, history and revForecast in that reporting currency (millions), give shares as ordinary shares (millions), leave out eps1 to eps5, and also add "fx":{"usdPerUnit":<US dollars per one unit of the reporting currency, current>,"date":"<date>","source":"<https URL>"} and "adrRatio":{"value":<ordinary shares per US-listed share (ADR), 1 if the US listing is ordinary shares>,"source":"<https URL>"}. price and marketCap are always for the US listing, in US dollars.
Fields (use exactly these keys; leave a key out if you did not find a reliable figure; never invent numbers):
${FETCH_KEYS.map(k => `- ${k}: ${FETCH_DESC[k]}`).join('\n')}
If no listed company matches, return {"error":"not_found"}.`;
}
// משפט על החיפוש עצמו, ולא ראיה על החברה
const Q_GENERIC = /(הערכ(ה|ות)\s+כללי|לא\s+נתון\s+ספציפי|לא\s+מצאתי\s+נתון|אין\s+לי\s+נתון|לדעתי|אני\s+מעריך|ללא\s+מקור|לפי\s+ההיכרות|לא\s+נמצאו\s+נתוני)/;
// תשובה חלשה: לא נענתה, ביטחון נמוך, בלי מקור ספציפי, או שהראיה היא משפט על החיפוש
const qWeak = it => !it || typeof it !== 'object' || !yn(it.a) || it.sure === 'low' || !/^https:\/\//i.test(String(it.source || '').trim()) || Q_GENERIC.test(String(it.why || ''));
// איפה לחפש לכל שאלה בחיפוש החוזר
const RECHECK_HINT = {
  noDependence: 'the latest 10-K or 20-F: the note on concentration of revenue, major customers or segment revenue; also give "maxCustomerPct"',
  fcNotWorse: 'analyst EPS and revenue estimate revisions over the last three months on a major financial data site, and the latest company guidance',
  noInsiderSale: 'Form 4 filings of the last six months on SEC EDGAR or an insider-trading tracker, noting which sales were under Rule 10b5-1 plans',
  aiSafe: 'recent analyst and industry coverage of how AI affects demand for its main products',
  cyclical: 'its revenue and margins through past downturns in its filings, and where the current cycle stands',
  oneTime: 'the latest annual and quarterly filings: one-time gains, write-downs, legal settlements or tax items in net income',
  competence: 'the business description in its latest 10-K or 20-F',
  founderStays: 'recent news and filings on changes of the CEO or founder',
  noJump: 'acquisitions in the last few years in its filings and news',
  noDivTrap: 'its dividend per share against earnings and free cash flow in the latest filings',
  momentum: 'revenue growth in each of the last few quarters in its earnings releases',
  product: 'its products on sale and the revenue from them', noDilution: 'its cash, cash burn and recent share issuance in filings', mgmt: 'its management team in the latest proxy statement and news'
};
function recheckPrompt(name, ticker, ids) {
  return `Re-check a few statements about the publicly traded company ${JSON.stringify(String(name || ticker || '').slice(0, 80))} (ticker ${JSON.stringify(String(ticker || '').slice(0, 15))}). Today is ${today()}. An earlier search answered them without a specific source or with low confidence, so search specifically for each one in the place named, and read the page.
Return ONLY a JSON object, no prose:
{"ticker":"<main ticker>","answers":{"<id>":{"a":"yes|no|unknown","sure":"high|medium|low","why":"<one short sentence in Hebrew: the evidence>","source":"<https URL of the page you relied on>"}}}
"why" must be the specific evidence about this company (names, dates, figures), written as a neutral statement of fact, never about yourself or your search. "a" must follow the statement exactly as written, including any threshold or time window in it. If you did not find a specific page that settles a statement, set "sure":"low" and leave "source" empty; never guess.
When you name a fiscal quarter or fiscal year, give the date it ended. In Hebrew text, join a one-letter prefix to a number or an English word with the Hebrew maqaf (־).
For founderStays answered "no", also add "planned": true or false, as described: true if it is an orderly succession announced in advance.
Statements, and where to look:
${ids.map(k => `- ${k}: ${QEN[k]} (look in: ${RECHECK_HINT[k] || 'its latest filings and reliable news'})`).join('\n')}`;
}
function answersPrompt(q, ids) {
  return `The user typed ${JSON.stringify(q)} to name a publicly traded company (a company name in any language, or a ticker). Identify it; if several match, pick the largest listed one. Today is ${today()}.
Search the web (recent news, filings such as the 10-K and proxy statement, earnings-call remarks, analyst coverage and estimate revisions, insider-trading records such as Form 4) and judge EVERY statement below about this company: "yes" if true, "no" if false. Give your best judgment for each one even when the evidence is partial, and say in "why" what it rests on and how sure you are. Use "unknown" only when you found nothing at all that bears on it.
Return ONLY a JSON object, no prose:
{"ticker":"<main ticker>","answers":{"<id>":{"a":"yes|no|unknown","sure":"high|medium|low","why":"<one short sentence in Hebrew: the evidence>","source":"<https URL of the page you relied on, if any>"}}}
"why" must be the specific evidence about this company (names, dates, figures), not a restatement of the statement, written as a neutral statement of fact: never about yourself or your search (no "I think", "my estimate", "I did not find").
"a" must follow the statement exactly as written, including any threshold in it: "yes" means the statement is true by your evidence. If your evidence shows the statement holds, answer "yes" even when there is a related concern, and mention the concern in "why" (for example, for noDependence: no single customer over about 20% is "yes", even if a few customers together are large).
Respect any time window in the statement (for example "the last six months" or "the last three months"): judge only that period, and say in "why" which period the evidence covers. For noInsiderSale, sales under a pre-arranged trading plan (Rule 10b5-1) are routine planned sales.
For noDependence also add "maxCustomerPct" inside the noDependence object: <the largest share of revenue from one customer or contract, percent>, if you found it. Measure it over the latest full fiscal year, or over the last four reported quarters (or the year to date) if that is newer, as the filing reports it; never a single quarter on its own. Say in "why" which period it covers.
When you name a fiscal quarter or fiscal year, give the date it ended (for example "the quarter that ended on 25.10.2026"), because fiscal years can differ from calendar years.
If no specific page you read supports an answer, set "sure":"low" and leave "source" empty.
For founderStays answered "no", also add "planned": true if it is an orderly succession announced in advance (for example a named successor, and the departing leader stays on as chair or adviser), or "planned": false if the departure was sudden, forced or without a successor ready; and in "why" say who left, who replaced them and when.
In Hebrew text, join a one-letter prefix to a number or an English word with the Hebrew maqaf (־), as in כ־478, ב־13% or ו־iPad, never with a hyphen.
Statements:
${Object.entries(QEN).filter(([k]) => !ids || ids.includes(k)).map(([k, t]) => `- ${k}: ${t}`).join('\n')}
If no listed company matches, return {"error":"not_found"}.`;
}
// חיפוש שני וממוקד, רק לנתונים חיוניים שלא נמצאו בחיפוש הראשון, לפני שנקבעת המסקנה
// גם נתוני הבדיקות שנשארו בלי נתון בהרצות אמיתיות: נזילות, תשואה על ההון, מספר מניות, אחזקת בעלי עניין, תזרים ותגמול במניות
const FILL_KEYS = ['price', 'shares', 'niTTM', 'revTTM', 'cash', 'debt', 'ni1', 'ni2', 'eps1', 'eps2', 'curRatio', 'roic', 'dilution', 'insiderPct', 'fcfTTM', 'sbcTTM'];
const goodField = it => it && typeof it === 'object' && (num(it.value) != null);
function fillNeeds(out, cur) {
  const f = out.fields || {}, foreign = cur && cur !== 'USD';
  const keys = FILL_KEYS.filter(k => !(foreign && /^eps/.test(k)) && !goodField(f[k]));
  // הכנסות בשנה שאחרי השנה הראשונה, לבדיקת שולי הרווח, אם אין אותן גם בתחזית ההכנסות
  const y2 = /^\d{4}-\d{2}-\d{2}$/.test(String(out.fy1End || '')) ? String(+String(out.fy1End).slice(0, 4) + 1) : null;
  const inF = y2 && (Array.isArray(out.revForecast) ? out.revForecast : []).some(r => r && String(r.fiscalYearEnd || '').slice(0, 4) === y2 && pos(num(r.revenue)));
  if (y2 && !inF && !goodField(f.rev2)) keys.push('rev2');
  const peN = (Array.isArray(out.history) ? out.history : []).filter(h => h && pos(num(h.pe))).length;
  // תזרים לאורך השנים, לשתי בדיקות התזרים, כשבחיפוש הראשון נמצאו פחות משתי שנים עם תזרים ורווח
  const cfN = (Array.isArray(out.history) ? out.history : []).filter(h => h && num(h.netIncome) != null && (num(h.freeCashFlow) != null || num(h.operatingCashFlow) != null)).length;
  return { keys, pe: peN < 2, cf: cfN < 2 };
}
function fillPrompt(out, need, cur) {
  const foreign = cur && cur !== 'USD';
  return `Find a few missing figures for the publicly traded company ${JSON.stringify(String(out.name || out.ticker || '').slice(0, 80))} (ticker ${JSON.stringify(String(out.ticker || '').slice(0, 15))}). Today is ${today()}. Search the web for ONLY the items below, from reliable sources: the company's latest filings first (10-K, 10-Q, 20-F, annual report), then major financial data sites.
Return ONLY a JSON object, no prose:
{"ticker":"<main ticker>","fields":{"<key>":{"value":<number>,"period":"<the period of the figure, always with its year: a date for a balance or a trailing figure, the fiscal year end for a forecast>","source":"<https URL of the page it came from>"}}${need.pe ? ',"pe":[{"year":<fiscal year>,"fiscalYearEnd":"<YYYY-MM-DD>","pe":<trailing P/E ratio at that fiscal year end>}]' : ''}${need.cf ? ',"cashHistory":[{"year":<fiscal year>,"fiscalYearEnd":"<YYYY-MM-DD>","netIncome":<USD millions>,"operatingCashFlow":<USD millions>,"freeCashFlow":<USD millions>,"operatingIncome":<USD millions>,"equity":<shareholders equity at year end, USD millions>}]' : ''}}
${out.fy1End ? `FY1 is the company's fiscal year that ends on ${String(out.fy1End).slice(0, 10)}; every forecast is by the company's own fiscal years, counted from FY1.` : ''}
${foreign ? `Give every money field in ${cur} (millions), the currency of its financial statements, and shares as ordinary shares (millions). price is for the US listing, in US dollars.` : 'All money in US dollars.'}
${need.keys.length ? `Fields (use exactly these keys; leave a key out if you did not find a reliable figure; never invent numbers):\n${need.keys.map(k => `- ${k}: ${FETCH_DESC[k]}`).join('\n')}` : ''}
${need.pe ? 'pe: the trailing P/E ratio at the end of each of the last 5 completed fiscal years, oldest first (share price at fiscal year end divided by diluted EPS for that year); leave out a year you did not find.' : ''}
${need.cf ? 'cashHistory: for each of the last 5 completed fiscal years, oldest first, from the annual cash flow statement and balance sheet; leave out any item you did not find.' : ''}
If you cannot identify the company, return {"error":"not_found"}.`;
}
function mergeFill(out, fill, need) {
  const got = [];
  if (!fill || typeof fill !== 'object' || fill.error || (out.ticker && !sameT(fill.ticker, out.ticker))) return got;
  const ff = fill.fields && typeof fill.fields === 'object' ? fill.fields : {};
  out.fields = out.fields || {};
  for (const k of need.keys) if (goodField(ff[k]) && !goodField(out.fields[k])) { out.fields[k] = ff[k]; got.push(k); }
  if (need.cf && Array.isArray(fill.cashHistory)) {
    // משלימים שנים בהיסטוריה: רק שדות חסרים, לפי שנת הכספים
    const H = Array.isArray(out.history) ? out.history : (out.history = []); let n = 0;
    for (const c of fill.cashHistory) {
      if (!c || typeof c !== 'object') continue;
      const y = effY(c.fiscalYearEnd, parseInt(c.year, 10)); if (!(y > 1990)) continue;
      let h = H.find(r => r && effY(r.fiscalYearEnd, parseInt(r.year, 10)) === y);
      if (!h) { h = { year: c.year, fiscalYearEnd: c.fiscalYearEnd }; H.push(h); }
      for (const k of ['netIncome', 'operatingCashFlow', 'freeCashFlow', 'operatingIncome', 'equity']) if (num(h[k]) == null && num(c[k]) != null) { h[k] = num(c[k]); n++; }
    }
    // השנים שנוספו נכנסות לפי הסדר, כי בהמשך השנה האחרונה ברשימה היא השנה האחרונה שדווחה
    H.sort((a, b) => (effY(a && a.fiscalYearEnd, parseInt(a && a.year, 10)) || 0) - (effY(b && b.fiscalYearEnd, parseInt(b && b.year, 10)) || 0));
    if (n) got.push('cashHistory');
  }
  if (need.pe && Array.isArray(fill.pe)) {
    const pe = fill.pe.filter(h => h && pos(num(h.pe))).map(h => ({ y: effY(h.fiscalYearEnd, parseInt(h.year, 10)), pe: num(h.pe) })).filter(h => h.y > 1990);
    if (pe.length >= 2) { out._peFill = pe; got.push('pe'); }
  }
  return got;
}
function alignFY(out) {
  const m = String(out.fy1End || '').match(/^(\d{4})(-\d{2}-\d{2})$/); if (!m) return 0;
  const at = k => `${+m[1] + k}${m[2]}`, cut = fyCut();
  let k = 0; while (at(k) < cut && k < 3) k++;
  if (k === 0 && at(-1) >= cut) k = -1;
  if (!k) return 0;
  const f = out.fields || (out.fields = {});
  for (const p of ['eps', 'ni']) { const v = [1, 2, 3, 4, 5].map(i => f[p + i]); for (let i = 1; i <= 5; i++) { const src = v[i - 1 + k]; if (src) f[p + i] = src; else delete f[p + i]; } }
  // הכנסות בשנה שאחרי השנה הראשונה: מהתחזית לפי תאריך סוף השנה, אם יש
  delete f.rev2;
  const y2 = +m[1] + k + 1, r2 = (Array.isArray(out.revForecast) ? out.revForecast : []).find(r => r && String(r.fiscalYearEnd || '').slice(0, 4) === String(y2) && pos(num(r.revenue)));
  if (r2) f.rev2 = { value: num(r2.revenue), period: String(r2.fiscalYearEnd), source: '' };
  out.fy1End = at(k);
  return k;
}
const sameT = (a, b) => String(a || '').toUpperCase().replace(/^[A-Z]+:/, '').split('.')[0] === String(b || '').toUpperCase().replace(/^[A-Z]+:/, '').split('.')[0];
let PENDING = null;
function fxPrompt(out, cur, need) {
  const t = JSON.stringify(String(out.ticker || out.name || '').slice(0, 40));
  return `Find the current exchange rate between the US dollar and ${cur}${need.mc || need.adr ? `, and a few facts about the US listing of ${t}` : ''}. Today is ${today()}. Use a reliable source, such as a central bank or a major financial data site.
Return ONLY a JSON object, no prose:
{"fx":{"usdPerUnit":<US dollars per one ${cur}>,"unitsPerUsd":<${cur} per one US dollar>,"date":"<date>","source":"<https URL>"}${need.mc ? `,"marketCap":<market capitalization of ${t}, USD millions>` : ''}${need.adr ? `,"adrRatio":{"value":<ordinary shares per US-listed share (ADR) of ${t}, 1 if the US listing is ordinary shares>,"source":"<https URL>"}` : ''}}
Leave out anything you did not find; never invent numbers.`;
}
// בודק את שער ההמרה שבתשובה, הופך שער שהגיע הפוך, ומבקש בנפרד את מה שחסר. מחזיר ok כשיש שער סביר
async function fixForeign(out, cur, forceShares, cp, ask) {
  const T0 = String(out.ticker || '').toUpperCase().split('.')[0];
  const f = out.fx && typeof out.fx === 'object' ? out.fx : (out.fx = {});
  let r = num(f.usdPerUnit);
  if (fxInvertible(cur, r)) { f.usdPerUnit = 1 / r; out._fxNote = `השער בחיפוש הגיע הפוך (${fxFmt(r)} ${cur} לדולר), ולכן הוא הופך ל־${fxFmt(1 / r)} דולר ל־${cur}`; r = 1 / r; }
  const need = { fx: !fxOk(cur, r), mc: !pos(num(out.marketCap)) || !!forceShares, adr: (ADR_RATIO[T0] == null && !(out.adrRatio && pos(num(out.adrRatio.value)))) || !!forceShares };
  if (need.fx || need.mc || need.adr) {
    busyMsg(need.fx ? `מחפש שער המרה עדכני של ${cur} לדולר…` : 'משלים כמה נתונים על היחידה שנסחרת בארה״ב…');
    const a = await ask(fxPrompt(out, cur, need), 'fx').catch(() => null);
    if (RAW) RAW.fx = cp(a);
    if (a && typeof a === 'object' && !a.error) {
      const g = a.fx && typeof a.fx === 'object' ? a.fx : {}, u = num(g.usdPerUnit), pu = num(g.unitsPerUsd);
      // שני הכיוונים מאשרים זה את זה; אחרת לוקחים כיוון אחד שסביר, וגם שער הפוך מתוקן
      let nr = null;
      if (pos(u) && pos(pu) && Math.abs(u * pu - 1) < 0.03 && fxOk(cur, u)) nr = u;
      else if (pos(u) && !pos(pu) && fxOk(cur, u)) nr = u;
      else if (pos(pu) && !pos(u) && fxOk(cur, 1 / pu)) nr = 1 / pu;
      else if (fxInvertible(cur, u) && (!pos(pu) || Math.abs(pu / u - 1) < 0.03)) nr = 1 / u;
      if (need.fx && nr != null) {
        out.fx = { usdPerUnit: nr, date: typeof g.date === 'string' ? g.date.slice(0, 20) : today(), source: /^https:\/\//i.test(g.source || '') ? String(g.source).trim() : '' };
        out._fxNote = `השער לא נמצא בחיפוש הראשון${pos(r) ? ` (שם יצא ${fxFmt(r)}, לא סביר)` : ''}, ונלקח מחיפוש נפרד רק לשער`;
        r = nr;
      }
      if (need.mc && pos(num(a.marketCap))) out.marketCap = num(a.marketCap);
      if (need.adr && a.adrRatio && typeof a.adrRatio === 'object' && pos(num(a.adrRatio.value))) out.adrRatio = a.adrRatio;
    }
  }
  return { ok: fxOk(cur, r) };
}
// ask: איך שואלים את Claude. בדף בקלוד דרך הדף, ובאתר דרך המפתח של המשתמש (k: שאלה לפי סוג, וההודעות של המסלול הזה)
async function goClaude(q0, k) {
  const msg = $('goMsg'), my = RUN, ask = k ? k.ask : p => sampleApi.json(p, { webSearch: true, modelTier: 'default' }), bad = k ? k.err : claudeErr, cost = () => k ? k.cost() : '';
  const nm = lookupName(q0);
  if (!nm.hit && nm.alts.length) return showPicks(nm.alts, 'כמה חברות מתאימות לשם הזה. בחרו אחת:');
  const q = nm.hit ? `${nm.hit.n} (${nm.hit.s})` : q0;
  const cp = o => { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } };
  // ניסיון חוזר אחרי עצירה על המטבע או על יחס היחידה: משלימים רק את מה שחסר, בלי לחפש הכול מחדש (עד שעתיים אחרי הניסיון הקודם)
  const key = String(q0).trim().toUpperCase();
  const P = PENDING && PENDING.q === key && Date.now() - PENDING.at < 2 * 3600e3 ? PENDING : null;
  PENDING = null;
  let out, pAns, fyShift, filled = [], cur;
  if (P) {
    busyMsg(`משלים את מה שחסר בניסיון הקודם על ${q}…`);
    ({ out, pAns, fyShift, filled, cur } = P); RAW = P.raw;
  } else {
    busyMsg(`מחפש נתונים על ${q}. זה לוקח דקה או שתיים…`);
    const pNum = ask(numbersPrompt(q), 'numbers');
    pAns = ask(answersPrompt(q), 'answers', Object.keys(QEN));
    pAns.catch(() => {});
    try { out = await pNum; } catch (e) { return my === RUN ? bad(e) : undefined; }
    // התשובות הגולמיות של החיפוש נשמרות עם הניתוח בהיסטוריה, כדי שאפשר יהיה להריץ אותו שוב בדיוק בבדיקת דיוק
    RAW = { v: 1, at: new Date().toISOString(), q: q0, numbers: cp(out) };
    if (my !== RUN) return;
    if (!out || typeof out !== 'object' || out.error || !out.fields || typeof out.fields !== 'object') return say(msg, hasHeb(q0) ? `לא מצאתי חברה בשם "${q0}". נסו לכתוב את השם באנגלית, או את הטיקר.` : `לא מצאתי חברה בשם "${q0}". נסו שם אחר או טיקר.`, false);
    cur = typeof out.reportingCurrency === 'string' ? out.reportingCurrency.trim().toUpperCase().slice(0, 5) : '';
    fyShift = alignFY(out);
    const need = fillNeeds(out, cur);
    if (need.keys.length || need.pe || need.cf) {
      busyMsg(`חסרים כמה נתונים חיוניים, אז אני מחפש אותם שוב בחיפוש ממוקד…`);
      const fill = await ask(fillPrompt(out, need, cur), 'fill').catch(() => null);
      if (my !== RUN) return;
      filled = mergeFill(out, fill, need);
      RAW.fill = cp(fill);
    }
  }
  // חברה שמדווחת במטבע אחר: שער חסר, הפוך או לא סביר, ושווי שוק או יחס יחידה חסרים, משלימים בבקשה קצרה נפרדת לפני שעוצרים.
  // אם בכל זאת עוצרים, מה שנאסף נשמר, וניסיון חוזר משלים רק את מה שחסר
  const keep = (why, shares) => { PENDING = { q: key, at: Date.now(), out, pAns, fyShift, filled, cur, raw: RAW, shares: !!shares }; return say(msg, why + ' מה שנאסף נשמר, ולחיצה נוספת על ״נתח״ תשלים רק את מה שחסר, בלי לחפש הכול מחדש.', false); };
  if (cur && cur !== 'USD') {
    const fr = await fixForeign(out, cur, P && P.shares, cp, ask);
    if (my !== RUN) return;
    if (!fr.ok) return keep(curStop(out.name || q0, cur, 'לא מצאתי עכשיו שער המרה אמין לדולר, גם בחיפוש נפרד רק לשער.'));
  }
  const fd = fyDate(out.fy1End);
  if (fd) { FISC.m = fd.m; FISC.base = fd.L - 1; }
  // שמות השנים ברשימת המקורות לפי שנת הכספים של החברה הזו, ולא של החברה הקודמת
  relabelFiscal();
  const data = {}; clearSources();
  for (const k of FETCH_KEYS) {
    const it = out.fields[k]; if (!it || typeof it !== 'object') continue;
    const f = FMAP[k]; let v = it.value, shown;
    if (f.t === 'text') { if (typeof v !== 'string' || !v.trim()) continue; v = v.trim().slice(0, 80); shown = v; }
    else if (f.t === 'yn') { v = yn(v); if (!v) continue; shown = v === 'yes' ? 'כן' : 'לא'; }
    else if (f.t === 'sel') { const lv = String(v).toLowerCase(); v = lv === 'us' ? 'us' : lv === 'dev' ? 'dev' : lv === 'em' || lv === 'other' ? 'em' : ''; if (!v) continue; shown = v === 'us' ? 'ארה״ב או קנדה' : v === 'dev' ? 'מדינה מפותחת' : 'שוק מתפתח'; }
    else { v = num(v); if (v == null) continue; shown = String(r1(v)) + (f.u === '%' ? '%' : f.u ? ' ' + f.u : ''); }
    data[k] = v;
    addSource({ label: f.l, shown: shown + (filled.includes(k) ? ' (מהחיפוש הממוקד)' : ''), period: typeof it.period === 'string' ? it.period.slice(0, 40) : '', source: typeof it.source === 'string' ? it.source.trim() : '' });
  }
  if (!data.name && typeof out.name === 'string') data.name = out.name.slice(0, 80);
  if (fyShift) addSource({ label: 'שנות התחזית', shown: `החיפוש נתן תחזיות שמתחילות בשנה ${fyShift > 0 ? 'מוקדמת' : 'מאוחרת'} מדי, ולכן הן הוזזו כך שהשנה הראשונה מסתיימת ב־${out.fy1End}` });
  // שיא שנמוך מהשנה האחרונה הוא נתון ישן: השיא הוא לפחות השנה האחרונה
  if (pos(data.revTTM) && !(data.revPeak >= data.revTTM)) data.revPeak = data.revTTM;
  if (pos(data.niTTM) && !(data.niPeak >= data.niTTM)) data.niPeak = data.niTTM;
  const sc = pickSector(secCode(out.sector, '', false) || secCode(out.sectorName, '', false), typeof out.sectorName === 'string' ? out.sectorName : '', out.sectorPE && typeof out.sectorPE === 'object' ? out.sectorPE : null);
  data.sectorMult = sc.m;
  addSource({ label: 'סקטור', shown: sc.txt, period: sc.period ? String(sc.period).slice(0, 40) : '', source: typeof sc.source === 'string' ? sc.source : '' });
  const ticker = typeof out.ticker === 'string' ? out.ticker.trim().toUpperCase().slice(0, 15) : '';
  const an = parseAnalyst(out.analysts);
  let hist = parseHist(out.history), revF = parseRevF(out.revForecast), niF = parseRevF(out.revForecast, 'netIncome'), mcap = num(out.marketCap), fxNote = null, fxMsg = '', cv0 = null;
  // חברה שמדווחת במטבע אחר: Claude נותן את הסכומים במטבע הדוחות, והאתר ממיר ובודק את יחס המניות
  if (cur && cur !== 'USD') {
    const f = out.fx && typeof out.fx === 'object' ? out.fx : {};
    const fx = pos(num(f.usdPerUnit)) ? { rate: num(f.usdPerUnit), date: typeof f.date === 'string' ? f.date.slice(0, 20) : today(), src: /^https:\/\//i.test(f.source || '') ? String(f.source).replace(/^https:\/\/(www\.)?([^/]+).*$/i, '$2').slice(0, 40) : 'חיפוש ברשת' } : null;
    // רווח למניה בעבר, לפני ההמרה: בעזרתו בודקים אם מספר המניות כבר ביחידות שנסחרות בארה״ב
    const epsH0 = (Array.isArray(out.history) ? out.history : []).map(h => ({ y: effY(h && h.fiscalYearEnd, parseInt(h && h.year, 10)), eps: num(h && h.dilutedEps) })).filter(h => h.y > 1990 && has(h.eps)).sort((a, b) => a.y - b.y);
    const o = { ...data, _cur: cur, _hist: hist, _revF: revF, _niF: niF, _epsH: epsH0, marketCap: mcap, _ordSh: data.shares };
    delete o.shares;
    const cv = toUsd(o, fx, ticker, out.adrRatio && typeof out.adrRatio === 'object' ? out.adrRatio.value : null); cv0 = cv;
    if (!cv.ok) return keep(cv.msg, !/שער המרה/.test(cv.msg));
    hist = o._hist; revF = o._revF || null; niF = o._niF || null; mcap = o.marketCap;
    for (const k of Object.keys(data)) delete data[k];
    for (const [k, v] of Object.entries(o)) if (!k.startsWith('_') && k !== 'marketCap') data[k] = v;
    fxNote = cv.note; fxMsg = ' הסכומים הומרו לדולר.';
    addSource({ label: 'המרת מטבע', shown: fxNote, source: /^https:\/\//i.test(f.source || '') ? String(f.source).trim() : '' });
    if (out._fxNote) addSource({ label: 'שער המרה', shown: out._fxNote });
  }
  // ענף, תזרים, תשואה על ההון ומכפיל בעבר, מהשנים שנאספו ומהמאגר של רשות ניירות הערך (כשאפשר)
  const irC = indFind(typeof out.industry === 'string' ? out.industry : ''), imC = irC && indMult(irC);
  if (imC) { data.sectorMult = imC.m; data.industry = irC.he; data.cyc = irC.cyc ? 'yes' : 'no'; data.indGrowth = irC.g; }
  data.method = irC ? methodOf(irC) : secCode(out.sector, '', false) === 'realestate' ? 'reit' : 'pe';
  const hx = (Array.isArray(out.history) ? out.history : []).map(h => ({ y: effY(h && h.fiscalYearEnd, parseInt(h && h.year, 10)), fcf: num(h && h.freeCashFlow), ocf: num(h && h.operatingCashFlow), ni: num(h && h.netIncome), op: num(h && h.operatingIncome), eq: num(h && h.equity), eps: num(h && h.dilutedEps), pe: num(h && h.pe) })).filter(h => h.y > 1990).sort((a, b) => a.y - b.y);
  const kx = fxNote && cv0 ? cv0.rate : 1;
  // סוף השנה האחרונה שדווחה. שנה שעוד לא נגמרה היא הערכה של החיפוש ולא דוח. כשיש רק שנה בלי תאריך, משווים לפיה
  { const hs = (Array.isArray(out.history) ? out.history : []).filter(h => h && has(num(h.netIncome))), T0 = new Date(Date.now()).toISOString().slice(0, 10), full = h => /^\d{4}-\d{2}-\d{2}$/.test(h.fiscalYearEnd || '');
    const hl = hs.filter(h => full(h) && h.fiscalYearEnd <= T0).map(h => h.fiscalYearEnd).sort().pop(), hy = hs.filter(h => !full(h)).map(h => parseInt(h.year, 10)).filter(y => y > 1990).sort((a, b) => a - b).pop(); if (hl) data._fyHint = hl; else if (hy) data._fyHintY = hy; }
  if (hx.length) {
    data._fcfH = hx.map(h => ({ y: h.y, fcf: h.fcf, ocf: h.ocf, ni: h.ni }));
    data._roeH = hx.map(h => pos(h.eq) && has(h.ni) ? h.ni / h.eq : null).filter(has);
    data._epsH = hx.filter(h => has(h.eps)).map(h => ({ y: h.y, eps: h.eps }));
    data._peH = hx.filter(h => pos(h.pe)).map(h => ({ y: h.y, pe: h.pe }));
    const lastEq = hx.filter(h => pos(h.eq)).pop(); if (lastEq) data._eq = lastEq.eq * kx;
  }
  if ((data._peH || []).length < 2 && Array.isArray(out._peFill)) { data._peH = out._peFill; addSource({ label: 'מכפיל הרווח בעבר', shown: `${out._peFill.length} שנים, מהחיפוש הממוקד` }); }
  if (pos(num(out.depreciation))) data._dna = num(out.depreciation) * kx;
  if (pos(num(out.operatingCashFlow)) && has(data.fcfTTM)) data._ocf = num(out.operatingCashFlow) * kx;
  if (!cur || cur === 'USD') { const ed = await edgarFor(ticker).catch(() => null); if (my !== RUN) return; if (ed) { data._histRef = hist; mergeEdgar(data, ed); delete data._histRef; delete data._fyHintY; } const fl = await filingsFor(ticker).catch(() => null); if (my !== RUN) return; if (fl) mergeFilings(data, fl); }
  const xinfo = finishExtra(data, hist);
  const tr = out.treasury10y && typeof out.treasury10y === 'object' ? out.treasury10y : null, trv = tr && num(tr.value);
  const rfR = trv > 0.5 && trv < 15 ? { v: trv, src: `${typeof tr.date === 'string' ? tr.date.slice(0, 20) : ''}, חיפוש ברשת` } : null;
  if (rfR) data.rf = rfR.v;
  extraSources(xinfo, rfR, irC && imC ? indTxt(irC, imC) : null, true);
  const edEst = (data._est || []).filter(([k]) => ['debt', 'debtDue', 'cash', 'niTTM', 'curRatio', 'intCov', 'ni1', 'ni2', 'ni3'].includes(k) && FMAP[k]);
  let revFNote = null;
  // בנק: תחזית ההכנסות נמוכה ביותר מ־20% מהשנה האחרונה שדווחה, כנראה מדד אחר (נטו מול ברוטו). לא מציגים אותה בגרף
  if (data.method === 'bank' && revF && Array.isArray(hist) && hist.length) {
    const L = hist[hist.length - 1], fy1 = Object.keys(revF).map(Number).filter(y => y > L.y).sort((a, b) => a - b)[0];
    if (pos(L.rev) && fy1 != null && revF[fy1] < 0.8 * L.rev) { revF = null; revFNote = `תחזית ההכנסות לא מוצגת בגרף, כי היא נמוכה בהרבה מההכנסות שדווחו (${Math.round(L.rev).toLocaleString('en-US')} מיליון ב־${L.y}), וכנראה נמדדת אחרת`; }
  }
  const rep = data._rep && data._rep.length ? data._rep : null; delete data._rep;
  const per = data._edT || data._oo || data._ooY ? { end: data._edT && data._edT.ok ? data._edT.end : null, ...(data._edT ? { ed: data._edT } : {}), ...(data._oo ? { oo: data._oo } : {}), ...(data._ooY ? { ooY: data._ooY } : {}) } : null, fcfNi = per && per.end && has(data._fcfNi) ? data._fcfNi : null;
  const n = applyData(data, { via: 'claude', rep, per, fcfNi, sic: data._sic, ticker, hist, analyst: an, revF, niF, fx: fxNote, rfSrc: rfR && rfR.src, sanity: sanity(data, { mcap, hist, an, fd }), secM: imC ? imC.secM : sc.m });
  for (const [k, b] of edEst) addSource({ label: FMAP[k].l, shown: b });
  if (revFNote) addSource({ label: 'תחזית הכנסות', shown: revFNote });
  if (an) addSource({ label: 'המלצות אנליסטים', shown: anSummary(an), period: an.date, source: an.src });
  const note = typeof out.notes === 'string' && out.notes.trim() ? clip(out.notes, 400) : '';
  if (note) addSource({ label: 'הערה', shown: note });
  if (!n) return say(msg, 'לא נמצאו נתונים אמינים. אפשר להכניס אותם בעריכה, למטה.', false);
  showResult();
  busyMsg(`נאספו ${n} נתונים${ticker ? ` על ${ticker}` : ''}. עכשיו בודק את השאלות על העסק…`);
  let ans;
  try { ans = await pAns; } catch (e) { ans = null; }
  if (my === RUN && RAW) RAW.answers = cp(ans);
  if (my !== RUN) return;
  if (!ans || typeof ans !== 'object' || !ans.answers || typeof ans.answers !== 'object' || (ticker && ans.ticker && !sameT(ans.ticker, ticker))) {
    say(msg, `נאספו ${n} נתונים. את השאלות על העסק לא הצלחתי לבדוק, אז המסקנה מבוססת על המספרים.${cost()}`, true); run(); sapRefresh(); if (k) k.deep(q, ticker); else goDeep(q, ticker); return;
  }
  const rechecked = await recheckAnswers((p, w) => ask(p, 'recheck', w), ans, data.name, ticker, my);
  if (!rechecked) return;
  const qa = takeAnswers(ans, rechecked);
  AUTO.qsrc = 'claude';
  setQual(qa, false);
  run(); sapRefresh();
  const qc = qCount(LAST && LAST.main);
  say(msg, `נאספו ${n} נתונים, ו־${qcN(qc)} השאלות נענו לפי הערכה של Claude.${fxMsg}${cost()}`, true);
  if (k) k.deep(q, ticker); else goDeep(q, ticker);
}
// חיפוש ממוקד אחד נוסף, רק לשאלות החשובות (חיוניות או סימני אזהרה) שנענו בביטחון נמוך, בלי מקור או לא נענו.
// תשובה חדשה מחליפה רק כשיש לה מקור ספציפי וביטחון שאינו נמוך. הכלל שביטחון נמוך הוא גבולי לא משתנה.
// משותף לדף בקלוד ולאתר עם מפתח Claude. מחזיר אילו שאלות הוחלפו, או null אם התחיל בינתיים ניתוח אחר
async function recheckAnswers(ask, ans, name, ticker, my, only) {
  // רק שאלות שחלות על סוג החברה, לפי הניתוח שכבר מוצג
  const tcK = LAST && LAST.main && LAST.main.type ? TCODE[LAST.main.type] : 'vgs';
  const keyIds = CONFIG.questions.filter(x => (x.must || x.red) && QEN[x.id] && (!only || only.includes(x.id)) && x.types.split('').some(t => tcK.includes(t))).map(x => x.id);
  const weakIds = keyIds.filter(id => qWeak(ans.answers[id])), rechecked = [];
  if (!weakIds.length) return rechecked;
  busyMsg(`${weakIds.length === 1 ? 'שאלה חשובה אחת נענתה' : `${weakIds.length} שאלות חשובות נענו`} בלי מקור ברור, אז אני מחפש שוב רק אותן…`);
  const rc = await ask(recheckPrompt(name, ticker, weakIds), weakIds).catch(() => null);
  if (my !== RUN) return null;
  if (RAW && (MODE === 'claude' || AUTO.via === 'claude')) { try { RAW.recheck = JSON.parse(JSON.stringify(rc)); } catch (e) { RAW.recheck = null; } }
  if (rc && typeof rc === 'object' && rc.answers && typeof rc.answers === 'object' && !(ticker && rc.ticker && !sameT(rc.ticker, ticker)))
    for (const id of weakIds) { const it = rc.answers[id]; if (!qWeak(it)) { ans.answers[id] = it; rechecked.push(id); } }
  return rechecked;
}
// התשובות של Claude נכנסות לשאלות, עם ההסבר והמקור. מחזיר את התשובות
function takeAnswers(ans, rechecked, only) {
  const qa = {};
  for (const [id, it] of Object.entries(ans.answers)) {
    if (!QEN[id] || !it || typeof it !== 'object' || (only && !only.includes(id))) continue;
    let a = yn(it.a) || 'unk'; if (a === 'unk') continue;
    // התשובה לפי הראיה שלה: לקוח אחד מעל כ־20% מההכנסות. הסף לא משתנה
    const mc = id === 'noDependence' ? num(it.maxCustomerPct ?? ans.answers.maxCustomerPct) : null;
    if (mc != null && mc >= 0 && mc <= 100) a = mc > 20 ? 'no' : 'yes';
    let ev = typeof it.why === 'string' ? it.why.trim() : '';
    // משפט על החיפוש עצמו (״הערכה כללית שלי״) יוצא מהטקסט, והתשובה נחשבת בביטחון נמוך
    const generic = Q_GENERIC;
    const selfy = generic.test(ev);
    if (selfy) ev = ev.split(/(?<=[.!?])\s+/).filter(x => !generic.test(x)).join(' ').trim();
    const noSrc = !/^https:\/\//i.test(typeof it.source === 'string' ? it.source.trim() : '');
    qa[id] = a; if (it.sure === 'low' || selfy || noSrc) AUTO.low.push(id);
    ev = clip(ev, 900);
    if (ev) AUTO.qwhy[id] = ev;
    if (id === 'founderStays' && a === 'no' && typeof it.planned === 'boolean') AUTO.hand[id] = it.planned ? 'planned' : 'unexpected';
    const qq = CONFIG.questions.find(x => x.id === id);
    document.querySelector(`[data-q="${id}"]`)?.classList.add('est');
    addSource({ label: 'שאלה', shown: `${qq.text}: ${a === 'yes' ? 'כן' : 'לא'}`, source: typeof it.source === 'string' ? it.source.trim() : '', why: `${ev ? ev + ' ' : ''}(הערכת Claude${AUTO.low.includes(id) ? ', בביטחון נמוך' : SURE_HE[it.sure] ? `, ${SURE_HE[it.sure]}` : ''}${noSrc ? ', בלי מקור ספציפי' : ''}${rechecked.includes(id) ? ', מהחיפוש החוזר' : ''})` });
  }
  return qa;
}
const SURE_HE = { high: 'בביטחון גבוה', medium: 'בביטחון בינוני', low: 'בביטחון נמוך' };
// ניתוח כתוב מקיף: רק בעמוד שבתוך Claude, אחרי שהאתר כבר חישב את המסקנה שלו
// בדיקות סבירות למספרים שנאספו מהרשת: מספרים שלא מתיישבים זה עם זה מסומנים לבדיקה
function sanity(d, o) {
  const w = [], off = (a, b, k) => pos(a) && pos(b) && (a / b > k || b / a > k);
  if (pos(d.price) && pos(d.shares) && off(d.price * d.shares, o.mcap, 1.25)) w.push(`מחיר המניה כפול מספר המניות (${mil(d.price * d.shares)}) לא מתיישב עם שווי השוק שנמצא (${mil(o.mcap)}). ייתכן שמספר המניות או המחיר שגויים.`);
  if (off((d.eps1 || 0) * (d.shares || 0), d.ni1, 1.35)) w.push(`הרווח למניה הצפוי כפול מספר המניות (${mil(d.eps1 * d.shares)}) רחוק מהרווח הנקי הצפוי (${mil(d.ni1)}). ייתכן שאחד מהם מתואם והשני לפי הדוחות, או שאחד שגוי.`);
  if (pos(d.niTTM) && off(d.ni1, d.niTTM, 3)) w.push(`הרווח הצפוי בשנה הבאה (${mil(d.ni1)}) רחוק מאוד מהרווח בשנה האחרונה (${mil(d.niTTM)}).`);
  const lastH = o.hist && o.hist.length ? o.hist[o.hist.length - 1] : null;
  if (lastH && pos(lastH.rev) && !(d._edT && d._edT.ok) && off(d.revTTM, lastH.rev, 1.8)) w.push(`ההכנסות בשנה האחרונה (${mil(d.revTTM)}) רחוקות מההכנסות בדוח השנתי האחרון (${mil(lastH.rev)}).`);
  if (o.an && pos(o.an.target) && off(o.an.target, d.price, 3)) w.push(`מחיר היעד של האנליסטים (${money(o.an.target)}) רחוק מאוד ממחיר המניה (${money(d.price)}). ייתכן שאחד מהם במטבע אחר או לפני פיצול מניות.`);
  if (o.fd && fyEnd(o.fd.L, o.fd.m) < Date.now()) w.push('שנת התחזית הראשונה שנמצאה כבר הסתיימה, ולכן ייתכן שהתחזיות מיושנות.');
  return w;
}
function deepPrompt(q, s) {
  return `Write a comprehensive investment analysis, in Hebrew (join a one-letter prefix to a number or an English word with the Hebrew maqaf ־, as in כ־478 or ב־13%, never with a hyphen), of the publicly traded company ${JSON.stringify(q)}. Today is ${today()}. Search the web for its latest filings, earnings, guidance and news.
A stock-analysis site already computed the following with its own fixed rules. Do not change these numbers; discuss them:
${JSON.stringify(s)}
Return ONLY a JSON object, no prose:
{"ticker":"<main ticker>","sections":[{"id":"business","text":"..."},{"id":"moat","text":"..."},{"id":"growth","text":"..."},{"id":"risks","text":"..."},{"id":"valuation","text":"..."},{"id":"change","text":"..."},{"id":"bottom","text":"..."}],"sources":[{"title":"<short>","url":"<https URL>"}]}
Sections:
- business: what the company sells, to whom, and how it makes money; main segments and their share of revenue.
- moat: its competitive advantages and how durable they are, with evidence.
- growth: what drives revenue and profit in the next 2-3 years, and how realistic the analysts' forecasts look.
- risks: the 3-5 main risks, most serious first, each with why it matters for this company.
- valuation: compare the site's fair value with the current price; say which assumptions drive it (the profit forecast, the sector multiple, the required return) and whether they look reasonable for this company. Mention the gap between adjusted and reported profit if it matters.
- change: what concrete events or numbers would make the site's verdict better or worse.
- bottom: two or three sentences that sum up, without giving personal investment advice.
Each section: 2-5 plain sentences, no markdown, no lists, no English words inside Hebrew sentences except company and product names. Up to 8 sources, each a page you actually read. If no listed company matches, return {"error":"not_found"}.`;
}
function deepFacts() {
  const d = readData(), r = analyze(d, readQual(), readSet()), v = r.val || {};
  const st = x => ({ pass: 'pass', border: 'borderline', fail: 'fail', na: 'no data' })[x] || x;
  return {
    name: d.name, ticker: d.ticker, price: d.price, verdict: r.verdict && r.verdict.v, score: r.score, companyType: r.type, risk: r.risk,
    fairValueToday: v.fair != null ? Math.round(v.fair * 100) / 100 : null, expectedAnnualReturnPct: v.annual != null ? Math.round(v.annual * 1000) / 10 : null, priceImpliedGrowthPct: v.impl ? Math.round(v.impl.g * 1000) / 10 : null, priceImplied5yGrowthPct: v.impl ? Math.round(v.impl.c5 * 1000) / 10 : null, priceImplied5yGrowthHighPct: v.impl && hasRange(v.impl) && !v.impl.hi.over ? Math.round(v.impl.hi.c5 * 1000) / 10 : null, priceImpliedRangeOpenHigh: !!(v.impl && hasRange(v.impl) && v.impl.hi.over), similarCompanies5yMedianRevenueGrowthPct: v.impl && v.impl.br ? Math.round(v.impl.br.med * 1000) / 10 : null, shareOfSimilarCompaniesThatReachedItPct: v.impl ? (hasRange(v.impl) ? (v.impl.hi.br ? v.impl.hi.br.p : null) : (v.impl.br ? v.impl.br.p : null)) : null, reachedThresholdPct: v.impl && (hasRange(v.impl) ? (v.impl.hi.br && v.impl.hi.br.p != null ? (v.impl.hi.br.above ? 30 : Math.round(v.impl.hi.c5 * 1000) / 10) : null) : (v.impl.br && v.impl.br.p != null ? (v.impl.br.above ? 30 : Math.round(v.impl.c5 * 1000) / 10) : null)), valueRangeBearToBull: v.scen ? [v.scen.bear, v.scen.bull].map(z => z != null ? Math.round(z * 100) / 100 : null) : null,
    requiredAnnualReturnPct: v.h != null ? Math.round(v.h * 1000) / 10 : null, sectorPE: d.sectorMult, netProfitNextYearMillionUSD: d.ni1, netProfitLast12MonthsMillionUSD: d.niTTM, revenueLast12MonthsMillionUSD: d.revTTM,
    checks: r.rows.concat(r.qrows).filter(x => !x.info && x.s !== 'skip').map(x => ({ check: x.name, value: x.v, status: st(x.s) })).slice(0, 40)
  };
}
async function goDeep(q, ticker, ask) {
  if (!ask) { if (!sampleApi) return; ask = p => sampleApi.json(p, { webSearch: true, modelTier: 'default' }); }
  const msg = $('goMsg'), keep = msg.textContent, cls = msg.className, my = RUN;
  DEEP = { ticker, wait: true }; run();
  let out = null;
  try { out = await ask(deepPrompt(q, deepFacts())); } catch (e) { out = null; }
  if (my !== RUN || !DEEP || DEEP.ticker !== ticker) return;
  const ok = out && typeof out === 'object' && Array.isArray(out.sections) && !(ticker && out.ticker && !sameT(out.ticker, ticker));
  DEEP = ok ? {
    ticker, date: today(),
    sections: out.sections.filter(x => x && DEEP_HE[x.id] && typeof x.text === 'string' && x.text.trim()).map(x => ({ id: x.id, text: x.text.trim().slice(0, 1600) })),
    sources: (Array.isArray(out.sources) ? out.sources : []).filter(x => x && typeof x.url === 'string' && /^https:\/\//i.test(x.url.trim())).slice(0, 8).map(x => ({ title: String(x.title || '').trim().slice(0, 80), url: x.url.trim() }))
  } : { ticker, failed: true };
  if (ok && !DEEP.sections.length) DEEP = { ticker, failed: true };
  run(); sapRefresh(); msg.className = cls; msg.textContent = keep;
}

function claudeErr(e) {
  const c = e && e.code, msg = $('goMsg');
  if (c === 'not_granted') { sampleApi = null; setMode('none'); say(msg, 'בלי אישור לחיפוש אי אפשר לאסוף נתונים אוטומטית. אפשר להכניס אותם בעריכה, למטה.', false); }
  // הסיבה מגיעה רק כשנגמרה המכסה (reason). בלי סיבה לא מנחשים, כי אותה שגיאה מגיעה גם מעומס בקשות וגם מחלון נוסף
  else say(msg, c !== 'rate_limited' ? 'החיפוש נכשל. אפשר לנסות שוב.' : e.reason === 'usage_limit' ? 'הגעתם למגבלת השימוש שלכם ב־Claude. אפשר לנסות שוב אחרי שהמכסה תתחדש.'
    : 'Claude לא קיבל את הבקשה כרגע, ולא מסר למה. זה קורה כשנשלחות הרבה בקשות יחד, כשהדף פתוח בעוד חלון או כשהמכסה נגמרה. סגרו חלונות נוספים של הדף ונסו שוב בעוד כמה דקות.', false);
}

/* --- ספק נתונים עם מפתח: מחוץ ל־Claude --- */
// מוציא את המפתח מכל טקסט שהודבק: כתובת מלאה, שורה עם הסבר או המפתח עצמו
function cleanKey(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/api_?key=([^&\s"'<>#]+)/i);
  if (m) { try { return decodeURIComponent(m[1]).trim(); } catch (e) { return m[1].trim(); } }
  const runs = (s.match(/[A-Za-z0-9]{16,}/g) || []).sort((a, b) => b.length - a.length);
  if (runs.length) return runs[0];
  return /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '';
}
const keyTail = k => '…' + String(k).slice(-4);
function guessProv(raw) { return /alphavantage/i.test(raw) ? 'av' : /financialmodelingprep/i.test(raw) ? 'fmp' : null; }
const PROVS = ['fmp', 'av'], PROV_NAME = { fmp: 'Financial Modeling Prep', av: 'Alpha Vantage' };
// מפתח נפרד לכל ספק. גרסאות קודמות שמרו מפתח אחד בשם sa.key
(function migrateKey() {
  const k = cleanKey(store.get('sa.key'));
  if (k) { const p = store.get('sa.prov') === 'av' ? 'av' : 'fmp'; if (!store.get('sa.key.' + p)) store.set('sa.key.' + p, k); }
  store.set('sa.key', null);
})();
const keyOf = p => cleanKey(store.get('sa.key.' + p));
function showKeySaved() {
  const ps = PROVS.filter(keyOf);
  $('keyTail').textContent = ps.length ? ': ' + ps.map(p => `${PROV_NAME[p]} (מסתיים ב־${keyTail(keyOf(p))})`).join(', ') : '';
}
// סוג התקלה: מפתח לא תקין, מניה שלא כלולה בתוכנית החינמית, מכסה יומית, רשת, או אחר
function errKind(e) {
  const st = e && e.status, t = String(e && e.message || e);
  if (st === 402) return 'premium';
  if (st === 429) return 'limit';
  if (st === 401 || st === 403 || /invalid api ?key|apikey is invalid/i.test(t)) return 'auth';
  if (e && e.name === 'TypeError') return 'net';
  return 'other';
}
function keyHint() { const k = keyOf($('prov').value); $('apiKey').placeholder = k ? `שמור מפתח שמסתיים ב־${keyTail(k)}. הדבקה כאן תחליף אותו` : ''; }
function openKeyBox(p) { $('prov').value = p; provLink(); keyHint(); $('keyBox').hidden = false; $('keySaved').hidden = true; $('apiKey').value = ''; $('apiKey').focus(); }
function sayKeyBtn(text, p) {
  const el = $('goMsg'); say(el, text, false);
  const w = document.createElement('span'); w.className = 'picks';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.textContent = `הוספת מפתח חינמי של ${PROV_NAME[p]}`;
  b.addEventListener('click', () => openKeyBox(p));
  w.append(b); el.append(w);
}
// הסבר בעברית כשאף ספק לא החזיר נתונים
function explainFail(sym, fails, keys, err, tp, why = {}) {
  const msg = $('goMsg');
  // התשובה המקורית של הספק, בסוגריים בסוף, כדי שיהיה אפשר להבין מה קרה
  const said = p => why[p] ? ` (התשובה של ${PROV_NAME[p]}: ${redactKeys(why[p])})` : '';
  if (tp && fails[tp] === 'auth') { openKeyBox(tp); return say(msg, `${PROV_NAME[tp]} לא קיבל את המפתח שהודבק (${keyTail(keys[tp])}). בדקו שהעתקתם את המפתח הנכון ושבחרתם את הספק הנכון.`, false); }
  if (fails.fmp === 'premium') {
    const head = `המניה ${sym} לא כלולה בתוכנית החינמית של Financial Modeling Prep, שפתוחה רק לכמה עשרות מניות גדולות.`;
    if (!keys.av) return sayKeyBtn(`${head} Alpha Vantage נותן מפתח חינמי שפתוח לכל המניות האמריקאיות, עד 25 בקשות ביום (בערך 5 ניתוחים). אחרי שמוסיפים אותו, האתר עובר אליו לבד כשצריך.`, 'av');
    if (fails.av === 'limit') return say(msg, `${head} מפתח Alpha Vantage שמור, אבל הוא הגיע למגבלת הבקשות שלו, ולכן אפשר לנסות שוב מחר. בתוכנית החינמית שלו יש 25 בקשות ביום, וכל ניתוח דרכו משתמש ב־5 בקשות.`, false);
    if (fails.av === 'auth') return sayKeyBtn(`${head} מפתח Alpha Vantage השמור לא התקבל, ולכן כדאי להדביק אותו מחדש.${said('av')}`, 'av');
    if (fails.av === 'premium') return say(msg, `${head} גם ב־Alpha Vantage הדוחות של ${sym} פתוחים רק בתוכנית בתשלום, ולכן אי אפשר לנתח אותה כאן אוטומטית. אפשר להכניס את הנתונים בעריכה, למטה.${said('av')}`, false);
    if (fails.av === 'empty') return say(msg, `${head} גם Alpha Vantage לא החזיר נתונים על ${sym}. בדקו שהטיקר נכון, או הכניסו את הנתונים בעריכה, למטה.`, false);
    return say(msg, `${head} מפתח Alpha Vantage שמור, אבל הבקשה אליו נכשלה, ולכן אי אפשר לנתח את המניה כרגע. אפשר לנסות שוב בעוד כמה דקות.${said('av')}`, false);
  }
  const tried = PROVS.filter(p => fails[p]);
  if (tried.length && tried.every(p => fails[p] === 'limit')) {
    const other = PROVS.find(p => !keys[p]);
    const t = `נגמרה המכסה היומית של ${tried.map(p => PROV_NAME[p]).join(' ושל ')}. אפשר לנסות שוב מחר`;
    return other ? sayKeyBtn(`${t}, או להוסיף מפתח חינמי של הספק השני.${tried.map(said).join('')}`, other) : say(msg, t + '.' + tried.map(said).join(''), false);
  }
  const auth = tried.find(p => fails[p] === 'auth');
  if (auth && tried.every(p => fails[p] === 'auth')) { openKeyBox(auth); return say(msg, `${PROV_NAME[auth]} לא קיבל את המפתח השמור (${keyTail(keys[auth])}). הדביקו אותו מחדש, ואז לחצו שוב על נתח.`, false); }
  if (fails.av === 'premium' && !keys.fmp) return say(msg, `המניה ${sym} לא זמינה בתוכנית החינמית של Alpha Vantage.`, false);
  say(msg, 'משיכת הנתונים נכשלה' + (tried.map(said).join('') || `: ${String(err && err.message || err).slice(0, 160)}`), false);
}
const PROV_URL = { fmp: 'https://site.financialmodelingprep.com/developer/docs', av: 'https://www.alphavantage.co/support/#api-key' };
const US_EX = /^(NASDAQ|NYSE|AMEX|NYSE ?AMERICAN|NYSE ?ARCA|BATS|NMS|NGM|NCM|NYQ)/i;
// שם החברה בלי סיומות כמו Inc או Corporation
const baseName = n => normName(String(n || '').replace(/[,.]?\s*\b(inc|incorporated|corporation|corp|company|co|ltd|limited|plc|holdings?|group|n\.?v|s\.?a|class [abc]|platforms|technologies)\b\.?/gi, ' '));
// מחזיר {m} כשיש התאמה אחת ברורה, או {alts} כשכמה חברות מתאימות
function pickMatch(q, list) {
  const Q = q.toUpperCase().trim(), K = normName(q);
  const L = list.filter(r => r && r.s);
  const sym = L.find(r => r.s.toUpperCase() === Q);
  if (sym) return { m: sym };
  const seen = new Set(), U = [];
  for (const r of L) { if (!r.us) continue; const b = baseName(r.n) || r.s; if (seen.has(b)) continue; seen.add(b); U.push(r); }
  if (!U.length) return { m: null };
  const exact = U.filter(r => baseName(r.n) === K);
  if (exact.length === 1) return { m: exact[0] };
  const pre = U.filter(r => baseName(r.n).startsWith(K));
  if (pre.length === 1) return { m: pre[0] };
  const pool = exact.length ? exact : pre.length ? pre : U;
  return pool.length === 1 ? { m: pool[0] } : { m: null, alts: pool.slice(0, 5).map(r => ({ s: r.s, n: r.n || r.s })) };
}
async function resolveTicker(q, prov, key) {
  if (prov === 'av') {
    const j = await avGet(`https://www.alphavantage.co/query?function=SYMBOL_SEARCH&keywords=${encodeURIComponent(q)}&apikey=${encodeURIComponent(key)}`);
    return pickMatch(q, ((j && j.bestMatches) || []).map(r => ({ s: r['1. symbol'], n: r['2. name'], us: r['4. region'] === 'United States' && !/\./.test(r['1. symbol'] || '') })));
  }
  const u = (ep) => `https://financialmodelingprep.com/stable/${ep}?query=${encodeURIComponent(q)}&apikey=${encodeURIComponent(key)}`;
  const rs = await Promise.allSettled([getJSON(u('search-symbol')), getJSON(u('search-name'))]);
  if (rs.every(r => r.status === 'rejected')) throw rs[0].reason;
  const all = rs.flatMap(r => r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : []);
  return pickMatch(q, all.map(r => ({ s: r.symbol, n: r.name, us: US_EX.test(r.exchange || r.exchangeShortName || '') || r.currency === 'USD' })));
}
function parseAnalyst(a) {
  if (!a || typeof a !== 'object') return null;
  const src = typeof a.source === 'string' && /^https:\/\//.test(a.source.trim()) ? a.source.trim() : '';
  const r = normAnalyst({ sb: a.strongBuy, b: a.buy, h: a.hold, s: a.sell, ss: a.strongSell, cons: a.rating, n: a.count, target: a.target, low: a.targetLow, high: a.targetHigh, src, date: typeof a.date === 'string' ? a.date : '' });
  return r;
}
/* --- תשובות אוטומטיות לשאלות העסק, לפי נתוני הספק --- */
// שאלות שאין נתונים שעונים עליהן במסלול הזה: נשארות פתוחות ונחשבות פחות
const LIGHT_PROV = ['competence', 'noDependence', 'aiSafe', 'founderStays', 'mgmt', 'fcNotWorse', 'noInsiderSale', 'insiderBuy'];
const DATA_GAP_Q = ['noJump', 'momentum', 'noDivTrap'];
const CYC_CODES = ['energy', 'materials', 'industrials', 'discretionary', 'financials'];
const CYC_IND = /semiconductor|auto|steel|chemical|airline|homebuild|oil|gas|mining|metal|aluminum|copper|shipping|trucking|paper|lumber/i;
const pc = v => (v * 100).toFixed(0) + '%';
function autoAnswers(f, d, code) {
  const out = {}, put = (id, a, why) => { out[id] = { a, why }; };
  if (!f) return out;
  const niA = f.niA, rev0 = (f.revs || [])[0];
  // רווח חד־פעמי: יחס הרווח הנקי לרווח התפעולי
  if (pos(f.opInc) && has(niA)) {
    const r = niA / f.opInc;
    if (r > 1.1) put('oneTime', 'no', `הרווח הנקי גבוה מהרווח התפעולי (פי ${r.toFixed(1)}), כנראה בגלל רווח חד־פעמי`);
    else if (r < 0.4) put('oneTime', 'no', `הרווח הנקי הוא רק ${pc(r)} מהרווח התפעולי, כנראה בגלל הוצאה חד־פעמית`);
    else put('oneTime', 'yes', `הרווח הנקי הוא ${pc(r)} מהרווח התפעולי, יחס רגיל`);
  }
  // מחזוריות: לפי הסקטור והענף, ואם הרווח האחרון בשיא חריג
  const nis = (f.nis || []).filter(has);
  const cyc = CYC_CODES.includes(code) || CYC_IND.test(f.industry || '');
  if (!cyc) put('cyclical', 'yes', `הענף (${SECTOR_CODES[code] || f.industry || 'לא ידוע'}) לא נחשב מחזורי`);
  else if (nis.length >= 3 && has(niA)) {
    const peak = Math.max(...nis), avg = nis.reduce((a, b) => a + b, 0) / nis.length;
    if (niA > 0 && niA >= 0.9 * peak && avg > 0 && niA > 1.5 * avg) put('cyclical', 'no', `ענף מחזורי, והרווח האחרון בשיא של ${nis.length} השנים, פי ${(niA / avg).toFixed(1)} מהממוצע`);
    else put('cyclical', 'yes', `ענף מחזורי, אבל הרווח האחרון לא בשיא חריג של ${nis.length} השנים`);
  }
  // הכנסות ורווחים צפויים
  const revs = (f.revs || []).filter(pos);
  if (revs.length >= 4) {
    let drop = 0; for (let i = 0; i < revs.length - 1; i++) drop = Math.max(drop, 1 - revs[i] / revs[i + 1]);
    const loss = nis.some(v => v <= 0);
    if (drop <= 0.1 && !loss) put('predictable', 'yes', `ב־${revs.length} השנים האחרונות ההכנסות לא ירדו ביותר מ־10% והיה רווח בכל שנה`);
    else if (drop > 0.2 || loss) put('predictable', 'no', loss ? 'היו שנים של הפסד בשנים האחרונות' : `ההכנסות ירדו ב־${pc(drop)} באחת השנים האחרונות`);
  }
  // צמיחה מרכישות: גידול במוניטין
  if (pos(f.assets) && f.gwY && has(f.gw0) && has(f.gw2)) {
    const g = (f.gw0 || 0) - (f.gw2 || 0);
    if (g > 0.1 * f.assets) put('noJump', 'no', `המוניטין גדל ב־${mil(g)} מאז ${f.gwY}, סימן לרכישות גדולות`);
    else put('noJump', 'yes', `המוניטין כמעט לא גדל מאז ${f.gwY}, אז הצמיחה לא נובעת מרכישות`);
  }
  // דיבידנד מול רווח
  const eps0 = has(niA) && pos(d.shares) ? niA / d.shares : null;
  // בקרן נדל״ן הדיבידנד מושווה לתזרים מהנכסים, כי הפחת מקטין את הרווח הנקי בלי לצאת מהקופה
  const reitP = d.method === 'reit' && pos(f.divPS) && pos(d.ffoPS) ? f.divPS / d.ffoPS : null;
  const payout = reitP != null ? reitP : pos(f.payout) ? f.payout : pos(f.divPS) && pos(eps0) ? f.divPS / eps0 : null;
  if (f.divPS === 0) put('noDivTrap', 'yes', 'החברה לא מחלקת דיבידנד');
  else if (payout != null) put('noDivTrap', payout <= 1 ? 'yes' : 'no', `הדיבידנד הוא ${pc(payout)} ${reitP != null ? 'מהתזרים מהנכסים (רווח ועוד פחת)' : 'מהרווח'}`);
  else if (pos(f.divPS) && has(niA) && niA <= 0) put('noDivTrap', 'no', 'החברה מחלקת דיבידנד בזמן הפסד');
  // יתרון תחרותי: שולי רווח גבוהים וחברה גדולה
  const margin = pos(rev0) && has(niA) ? niA / rev0 : null;
  if (margin != null) {
    const mc = pos(d.price) && pos(d.shares) ? d.price * d.shares : null;
    if (margin >= 0.2 && mc != null && mc >= 10000) put('leader', 'yes', `שולי רווח נקי של ${pc(margin)} ושווי שוק של ${mil(mc)}`);
    else if (margin < 0.05) put('leader', 'no', `שולי רווח נקי של ${pc(margin)} בלבד`);
  }
  // קצב הצמיחה ברבעונים האחרונים
  const q = f.qRev || [];
  if (q.length >= 8 && q.every(pos)) {
    const g1 = (q[0] + q[1]) / (q[4] + q[5]) - 1, g2 = (q[2] + q[3]) / (q[6] + q[7]) - 1;
    put('momentum', g1 >= 0 && g1 >= g2 - 0.1 ? 'yes' : 'no', `בשני הרבעונים האחרונים ההכנסות ${g1 < 0 ? `ירדו ב־${pc(-g1)}` : `עלו ב־${pc(g1)}`} לעומת אשתקד, מול ${g2 < 0 ? `ירידה של ${pc(-g2)}` : `עלייה של ${pc(g2)}`} בשניים שלפניהם`);
  }
  // חברה בשלב מוקדם
  if (has(d.dilution) && d.productRevenue === 'no') {
    const dw = d.dilution < 0 ? `מספר המניות קטן ב־${-d.dilution}% בשנה` : `מספר המניות גדל ב־${d.dilution}% בשנה`;
    if (d.dilution <= 5) put('noDilution', 'yes', dw); else if (d.dilution > 10) put('noDilution', 'no', dw);
  }
  return out;
}
function markAuto(id, why) {
  const el = document.querySelector(`[data-q="${id}"]`); if (!el) return;
  el.classList.add('est');
  let n = el.querySelector('.qauto'); if (!n) { n = document.createElement('small'); n.className = 'qauto'; el.querySelector('span').append(n); }
  n.textContent = 'מוערך אוטומטית: ' + why;
}
$('quals').addEventListener('change', e => { const el = e.target.closest('[data-q]'); if (el && AUTO.qwhy) { const id = el.dataset.q; delete AUTO.qwhy[id]; if (AUTO.hand) delete AUTO.hand[id]; if (AUTO.low) AUTO.low = AUTO.low.filter(x => x !== id); el.classList.remove('est'); el.querySelector('.qauto')?.remove(); } });

async function goProv(q) {
  const msg = $('goMsg'), raw = $('apiKey').value, my = RUN;
  if (raw.trim()) { const g = guessProv(raw); if (g) { $('prov').value = g; provLink(); } }
  const tp = $('prov').value, typed = cleanKey(raw);
  if (raw.trim() && !typed) { $('apiKey').focus(); return say(msg, 'לא מצאתי מפתח בטקסט שהודבק. המפתח הוא רצף ארוך של אותיות ומספרים באנגלית.', false); }
  const keys = {}; for (const p of PROVS) keys[p] = keyOf(p);
  if (typed) keys[tp] = typed;
  // קודם Financial Modeling Prep (250 בקשות ביום), ו־Alpha Vantage כגיבוי למניות שלא בתוכנית החינמית. מפתח שהודבק עכשיו נוסה ראשון
  const avail = (typed ? [tp, ...PROVS.filter(p => p !== tp)] : PROVS).filter(p => keys[p]);
  if (!avail.length) { $('keyBox').hidden = false; $('keySaved').hidden = true; $('apiKey').focus(); return say(msg, 'הדביקו מפתח גישה חינמי מהספק, ואז לחצו שוב על נתח.', false); }
  busyMsg('מחפש את החברה…');
  try {
    const nm = lookupName(q);
    let m = nm.hit;
    if (!m && nm.alts.length) return showPicks(nm.alts, 'כמה חברות מתאימות לשם הזה. בחרו אחת:');
    if (!m && hasHeb(q)) return say(msg, `השם "${q}" לא נמצא ברשימת השמות בעברית. נסו לכתוב אותו באנגלית, או את הטיקר.`, false);
    if (!m) {
      let r = null, lastE = null;
      for (const p of avail) { try { r = await resolveTicker(q, p, keys[p]); break; } catch (e) { if (my !== RUN) return; lastE = e; if (errKind(e) === 'net') throw e; } }
      if (my !== RUN) return;
      if (!r) throw lastE;
      if (r.alts) return showPicks(r.alts, `כמה חברות מתאימות ל־"${q}". בחרו אחת:`);
      m = r.m;
    }
    if (!m) return say(msg, `לא מצאתי מניה אמריקאית בשם "${q}". נסו את השם באנגלית או את הטיקר.`, false);
    const fails = {}, why = {}; let data = null, prov = null, lastErr = null, fmpBase = null;
    // הדוחות מהמאגר של רשות ניירות הערך נטענים לפני הספק, כדי לחסוך בקשות ממנו
    const ed0 = await edgarFor(m.s).catch(e => { if (e && e.name === 'AbortError') throw e; return null; });
    if (my !== RUN) return;
    for (const p of avail) {
      busyMsg(fails.fmp === 'premium' ? `${m.s} לא בתוכנית החינמית של Financial Modeling Prep. מושך מ־Alpha Vantage…` : `מושך נתונים על ${m.s}…`);
      try { data = p === 'av' ? await fetchAV(m.s, keys[p], fmpBase, ed0) : await fetchFMP(m.s, keys[p], ed0); prov = p; break; }
      catch (e) {
        if (my !== RUN) return;
        fails[p] = e && e.noData ? 'empty' : errKind(e); lastErr = e;
        if (e && e.profile) fmpBase = e.profile;
        // התשובה של הספק בלי קישורים ובלי משפטי שיווק, עם שם הנתון שנכשל
        if (e && e.status) why[p] = ((e.fn ? e.fn + ': ' : '') + String(e.message || '').replace(/https?:\/\/\S+/g, '').replace(/Thank you for using Alpha Vantage!\s*/i, '').replace(/You may subscribe[^.]*\.?|Please (visit|subscribe)[^.]*\.?|to instantly unlock[^.]*\.?/gi, '').replace(/\s+/g, ' ').trim()).slice(0, 160);
        if (fails[p] === 'net') throw e;
      }
    }
    if (my !== RUN) return;
    // מפתח שהודבק נשמר אם הספק קיבל אותו, גם אם המניה עצמה לא הייתה זמינה אצלו
    const keyOk = typed && (prov === tp || ['premium', 'limit', 'empty', 'other'].includes(fails[tp]));
    if (keyOk) { store.set('sa.key.' + tp, typed); $('apiKey').value = ''; }
    if (!data) { if (keyOk || (!typed && PROVS.some(keyOf))) { $('keyBox').hidden = true; $('keySaved').hidden = false; showKeySaved(); } explainFail(m.s, fails, keys, lastErr, typed ? tp : null, why); return offerCl(m.s); }
    store.set('sa.prov', prov); $('apiKey').value = ''; $('keyBox').hidden = true; $('keySaved').hidden = false; showKeySaved();
    let fxMsg = '', fxNote = null;
    if (data._cur && data._cur !== 'USD') {
      busyMsg(`${data.name || m.s} מדווחת במטבע אחר (${data._cur}). מושך שער המרה לדולר…`);
      const fx = await getFx(data._cur, keys);
      if (my !== RUN) return;
      const cv = toUsd(data, fx, m.s);
      if (!cv.ok) return say(msg, cv.msg, false);
      fxNote = cv.note; fxMsg = ' הסכומים הומרו לדולר.';
    }
    const isUS = !data._cur || data._cur === 'USD';
    let pyAvail = data._pyAvail; delete data._pyAvail; delete data._ordSh; delete data._cur;
    const fcfNi = has(data._fcfNi) ? data._fcfNi : null; delete data._fcfNi;
    { const fd = fyDate(data._fyEndDate); if (!data._fyM && fd) setFiscal(fd.m); }
    const analyst = data._analyst; delete data._analyst;
    const revF = data._revF || null, niF = data._niF || null; delete data._niF; delete data._revF;
    // הרבעונים האחרונים נחשבים לשנה שלמה רק כשהם נגמרים בסוף שנת הכספים. רבעון שני או שלישי לא סוגר שנה
    const td0 = fyDate(data._ttmEnd), ttmY = td0 && Math.abs(Date.parse(data._ttmEnd) - fyEnd(td0.L, FISC.m).getTime()) <= 35 * DAY ? td0.L : null;
    const secAV = prov === 'av' && data._secAV, avMiss = data._avMiss || [], fromFmp = data._fromFmp; delete data._secAV; delete data._avMiss; delete data._fromFmp; let per = data._edT || data._ttmEnd ? { end: data._ttmEnd || null, ...(data._edT ? { ed: data._edT } : {}) } : null; delete data._ttmEnd; const basisK = data._basisK ?? null; delete data._basisK;
    const hist = data._hist, rawSec = data._sector, rawInd = data._industry, ests = data._est || [], ttm = data._ttm, facts = data._facts; delete data._facts; delete data._hist; delete data._sector; delete data._industry; delete data._est; delete data._ttm;
    const scode = secCode(rawSec, rawInd, secAV);
    const sc = pickSector(scode, rawSec || rawInd, null); data.sectorMult = sc.m; const secM = sc.m;
    // ענף מפורט: מכפיל, צמיחה צפויה, מחזוריות ושיטת הערכה
    const ir = indFind(rawInd), im = ir && indMult(ir);
    if (im) { data.sectorMult = im.m; data.industry = ir.he; data.cyc = ir.cyc ? 'yes' : 'no'; data.indGrowth = ir.g; }
    data.method = ir ? methodOf(ir) : scode === 'realestate' ? 'reit' : 'pe';
    if (!data.productRevenue && has(data.revTTM)) data.productRevenue = data.revTTM > 0 ? 'yes' : 'no';
    // דוחות של עשר שנים מהמאגר של רשות ניירות הערך, לחברות אמריקאיות
    busyMsg(`משלים היסטוריה של ${m.s}…`);
    const ed = isUS ? ed0 : null;
    if (my !== RUN) return;
    if (ed) { data._pyAvail = pyAvail; data._histLastY = Array.isArray(hist) && hist.length ? hist[hist.length - 1].y : null; data._histRef = hist; data._factsRef = facts; mergeEdgar(data, ed); if (data._oo || data._ooY) per = { end: null, ...(per || {}), ...(data._oo ? { oo: data._oo } : {}), ...(data._ooY ? { ooY: data._ooY } : {}) }; delete data._oo; delete data._ooY; delete data._histRef; delete data._factsRef; pyAvail = data._pyAvail; delete data._pyAvail; delete data._histLastY; }
    const fl = isUS ? await filingsFor(m.s).catch(e => { if (e && e.name === 'AbortError') throw e; return null; }) : null;
    if (my !== RUN) return;
    if (fl) mergeFilings(data, fl);
    const xinfo = finishExtra(data, hist);
    // הערות מקור שנוספו מהמאגר ומהדוחות אחרי שהערות הספק נאספו
    // הערה שמחליפה הערה של הספק (תשואה על ההון מהדוחות) מוחקת את הקודמת, כדי ששורת המקור לא תופיע פעמיים
    { const nw = data._est || []; for (const k of ['roic']) if (nw.some(e => e[0] === k)) for (let i = ests.length - 1; i >= 0; i--) if (ests[i][0] === k) ests.splice(i, 1); ests.push(...nw); } delete data._est;
    const rfR = await getRf(keys).catch(e => { if (e && e.name === 'AbortError') throw e; return null; });
    if (my !== RUN) return;
    if (rfR) data.rf = rfR.v;
    clearSources();
    const cfOld = data._cfOld && !has(data.fcfTTM) ? data._cfOld : null, dil1 = data._dil1;
    // רבעונים רק בדולר, כי התחזיות בדולר
    const rep = data._rep && data._rep.length ? data._rep : null; delete data._rep;
    const qtr = isUS && Array.isArray(data._qtr) ? data._qtr : null; delete data._qtr;
    const n = applyData(data, { sic: data._sic, ticker: m.s, hist, analyst, revF, niF, ttmY, pyAvail, fcfNi, per, fx: fxNote, rfSrc: rfR && rfR.src, secM: im ? im.secM : secM, basisK, cfOld, dil1, qtr, rep });
    extraSources(xinfo, rfR, ir && im ? indTxt(ir, im) : null);
    if (fxNote) addSource({ label: 'המרת מטבע', shown: fxNote });
    if (analyst) addSource({ label: 'המלצות אנליסטים', shown: anSummary(analyst) });
    addSource({ label: 'מקור הנתונים', shown: PROV_NAME[prov] + (fails.fmp === 'premium' ? `, כי ${m.s} לא כלולה בתוכנית החינמית של Financial Modeling Prep` : ''), source: prov === 'av' ? 'https://www.alphavantage.co' : 'https://site.financialmodelingprep.com' });
    if (fromFmp) addSource({ label: 'פרטי החברה', shown: 'שם, סקטור ושווי שוק מ־Financial Modeling Prep, כי Alpha Vantage לא נתן אותם בתוכנית החינמית' });
    if (avMiss.length) addSource({ label: 'דולג', shown: `נתונים ש־Alpha Vantage נותן רק בתשלום: ${avMiss.join(', ')}` });
    if (!im) addSource({ label: 'סקטור', shown: sc.txt + (rawInd ? `. הענף ${rawInd} לא ברשימת הענפים, אז נלקח מכפיל הסקטור` : '') });
    addSource({ label: 'הכנסות ורווח היום', shown: ttm ? `ארבעת הרבעונים האחרונים${per && per.ed && per.ed.ok ? ', לפי הדוחות במאגר של רשות ניירות הערך' : ''}` : per && per.ed ? 'הדוח השנתי האחרון' : 'הדוח השנתי האחרון (דוחות רבעוניים לא זמינים בתוכנית הזו)' });
    for (const [k, basis] of ests) if (FMAP[k] && $('f-' + k).value !== '') addSource({ label: 'הערכה', shown: `${FMAP[k].l}: ${basis}` });
    for (const [k, basis] of ests) if (k === 'debtUnk' && $('f-debt').value === '') addSource({ label: 'חוב', shown: basis });
    const aa = autoAnswers(facts, data, scode), qa = {};
    const tl = data.productRevenue === 'no' ? 's' : growthType(data).t === 'growth' ? 'g' : 'v';
    for (const [id, it] of Object.entries(aa)) { const qq = CONFIG.questions.find(x => x.id === id); if (!qq.types.includes(tl)) continue; qa[id] = it.a; AUTO.qwhy[id] = it.why; markAuto(id, it.why); addSource({ label: 'מוערך אוטומטית', shown: `${qq.text}: ${it.a === 'yes' ? 'כן' : 'לא'}. ${it.why}` }); }
    setQual(qa, false);
    // שאלות שהנתונים במסלול הזה לא עונים עליהן (מוניטין, רבעונים, דיבידנד) נשארות פתוחות, אבל לא חוסמות את המסקנה
    AUTO.light = LIGHT_PROV.concat(DATA_GAP_Q.filter(id => !aa[id]));
    const IMPORTANT = ['price', 'shares', 'revGrowth', 'revGrowth3y', 'profitYears', 'niTTM', 'ni1', 'ni2', 'ni3', 'eps1', 'eps2', 'rev2', 'cash', 'debt', 'insiderPct', 'dilution'];
    const miss = IMPORTANT.filter(k => !(fxNote && /^eps/.test(k)) && $('f-' + k).value === '').map(k => FMAP[k].l);
    addSource({ label: 'חסר', shown: (miss.length ? `${miss.join(', ')}. ` : '') + (clOn() ? 'שאלות שהדוחות לא עונים עליהן נשלחו ל־Claude. מה שנשאר פתוח אפשר להשלים בעריכה.' : 'שאלות שרק אדם יכול לענות עליהן, כמו איום טכנולוגי או תלות בלקוח, נשארו פתוחות. אפשר להשלים הכול בעריכה.') });
    const via = fails.fmp === 'premium' ? ` הנתונים הגיעו מ־Alpha Vantage, כי ${m.s} לא כלולה בתוכנית החינמית של Financial Modeling Prep.` : typed && fails[tp] === 'auth' ? ` ${PROV_NAME[tp]} לא קיבל את המפתח שהודבק, ולכן הנתונים הגיעו מ־${PROV_NAME[prov]}.` : '';
    showResult();
    const qc = qCount(LAST && LAST.main);
    say(msg, `נאספו ${n} נתונים, ו־${qcN(qc)} השאלות נענו לפי הדוחות.${fxMsg}${via}`, true);
    if (clOn()) await goKeyClaude({ my, ticker: m.s, name: data.name || m.s, have: Object.keys(qa), n, tail: fxMsg + via });
  } catch (e) {
    if (my !== RUN) return;
    const t = String(e && e.message || e), k = errKind(e);
    if (k === 'auth') { $('keyBox').hidden = false; $('keySaved').hidden = true; return say(msg, 'הספק לא קיבל את המפתח. בדקו שהעתקתם את המפתח הנכון ושבחרתם את הספק הנכון.', false); }
    if (k === 'limit') return say(msg, 'נגמרה המכסה היומית של הספק. אפשר לנסות שוב מחר.', false);
    say(msg, k === 'net' ? 'החיבור לספק נכשל. בדקו את החיבור לרשת ונסו שוב.' : 'משיכת הנתונים נכשלה: ' + t.slice(0, 160), false);
  }
}
$('prov').value = store.get('sa.prov') || 'fmp';
showKeySaved();
const provLink = () => { $('provLink').href = PROV_URL[$('prov').value]; };
provLink(); $('prov').addEventListener('change', () => { provLink(); keyHint(); });
$('keyEdit').addEventListener('click', () => { keyHint(); $('keyBox').hidden = false; $('keySaved').hidden = true; $('apiKey').focus(); });
$('keyDel').addEventListener('click', () => { for (const p of PROVS) store.set('sa.key.' + p, null); store.set('sa.key', null); $('keySaved').hidden = true; $('keyBox').hidden = false; say($('goMsg'), 'המפתחות נמחקו מהדפדפן הזה.', true); });

/* ---------- Claude באתר, עם המפתח של המשתמש ---------- */
// בקשה ישירה מהדפדפן ל־Anthropic, בלי ספרייה: האתר הוא קובץ אחד, וספרייה מאתר אחר הייתה מקבלת גישה למפתח.
// המפתח נשמר רק בדפדפן ונשלח רק בכותרת של הבקשה לכתובת הזו. הוא לא נכנס לכתובות, להיסטוריה, לייצוא או להודעות.
// המחירים בדולר למיליון יחידות טקסט, מהמחירון של Anthropic, 29.12.2026: קלט, פלט, קריאה מהזיכרון, כתיבה לזיכרון, ומחיר לחיפוש אחד
const CL = { key: 'sa.key.claude', off: 'sa.claude.off', url: 'https://api.anthropic.com/v1/', ver: '2026-10-21', model: 'claude-opus-5-6', price: { in: 4, out: 20, cr: 0.2, cw: 5, search: 0.01 }, uses: { numbers: 10, answers: 8, fill: 5, fx: 2, recheck: 4, deep: 5 }, maxTokens: 16000, cap: 3, idle: 120000 };
const clClean = raw => { const m = String(raw || '').match(/sk-ant-[A-Za-z0-9_-]{20,}/); return m && !/^sk-ant-(admin|oat)/.test(m[0]) ? m[0] : ''; };
const clKey = () => clClean(store.get(CL.key));
const clOn = () => MODE === 'prov' && !!clKey() && store.get(CL.off) !== '1';
const clRedact = t => String(t || '').replace(/sk-ant-[A-Za-z0-9_-]+/g, '***').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
const clHead = key => ({ 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': CL.ver, 'anthropic-dangerous-direct-browser-access': 'true' });
const clErr = (kind, said) => Object.assign(new Error(kind), { kind, said: clRedact(said) });
// סוג התקלה לפי קוד התשובה. כשהתשובה לא אומרת מה הסיבה, גם ההודעה לא אומרת
function clKind(st, body) {
  const er = (body && body.error) || {}, t = String(er.message || ''), code = er.details && er.details.error_code;
  if (st === 401) return /^CORS requests are not allowed/i.test(t) ? 'cors' : 'auth';
  if (st === 402 || code === 'enforced_spend_limit_reached' || (st === 400 && /credit balance|spend(ing)? limit|usage limit/i.test(t))) return 'credit';
  if (st === 403) return 'perm';
  if (st === 429) return 'rate';
  if (st >= 500) return 'busy';
  return 'other';
}
const CL_HE = {
  auth: 'Claude לא קיבל את המפתח. אפשר להחליף אותו בתפריט.', cors: 'הגדרה בחשבון ה־Claude שלכם חוסמת פנייה מדפדפן, ולכן המפתח לא יכול לעבוד כאן.',
  credit: 'היתרה בחשבון ה־Claude נגמרה, או שהגעתם לתקרת ההוצאה שלו.', perm: 'למפתח הזה אין הרשאה לבקשה.', rate: 'נשלחו ל־Claude יותר מדי בקשות בזמן קצר. אפשר לנסות שוב בעוד כמה דקות.',
  busy: 'השירות של Claude עמוס או לא זמין כרגע.', net: 'החיבור ל־Claude נכשל.', empty: 'Claude לא החזיר תשובה שאפשר להשתמש בה.', cap: 'הניתוח הגיע לתקרת העלות שלו.', other: 'Claude לא קיבל את הבקשה.'
};
const clSay = e => { const k = CL_HE[e && e.kind] ? e.kind : 'other'; return CL_HE[k] + (['other', 'perm'].includes(k) && e && e.said ? ` (התשובה שלו: ${e.said})` : ''); };
// עלות לפי מה שהתשובות עצמן דיווחו
function clAdd(sum, u) {
  if (!u) return sum;
  const n = k => Math.max(0, Number(u[k]) || 0), p = CL.price, s = Math.max(0, Number(u.server_tool_use && u.server_tool_use.web_search_requests) || 0);
  sum.usd += (n('input_tokens') * p.in + n('output_tokens') * p.out + n('cache_read_input_tokens') * p.cr + n('cache_creation_input_tokens') * p.cw) / 1e6 + s * p.search;
  sum.searches += s; return sum;
}
const clCost = c => `עלות Claude בניתוח הזה: ${c.usd < 0.01 ? 'פחות מ־$0.01' : `כ־$${c.usd.toFixed(2)}`}, עם ${c.searches === 1 ? 'חיפוש אחד' : `${c.searches} חיפושים`}.`;
// קריאת תשובה שמגיעה בחלקים. הבלוקים נבנים כמו שהם, כי תשובה שנעצרה באמצע נשלחת חזרה בלי שינוי
async function clRead(res, signal) {
  const rd = res.body.getReader(), dec = new TextDecoder(), msg = { content: [], usage: {}, stop: null, done: false }, part = {};
  let buf = '';
  const on = ev => {
    if (ev.type === 'message_start') Object.assign(msg.usage, ev.message && ev.message.usage);
    else if (ev.type === 'content_block_start') msg.content[ev.index] = { ...ev.content_block };
    else if (ev.type === 'content_block_delta') {
      const b = msg.content[ev.index], d = ev.delta || {}; if (!b) return;
      if (d.type === 'text_delta') b.text = (b.text || '') + d.text;
      else if (d.type === 'input_json_delta') part[ev.index] = (part[ev.index] || '') + d.partial_json;
      else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking;
      else if (d.type === 'signature_delta') b.signature = d.signature;
      else if (d.type === 'citations_delta') (b.citations = b.citations || []).push(d.citation);
    } else if (ev.type === 'content_block_stop') { if (part[ev.index]) msg.content[ev.index].input = JSON.parse(part[ev.index]); }
    else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.stop_reason) msg.stop = ev.delta.stop_reason; for (const [k, v] of Object.entries(ev.usage || {})) if (v != null) msg.usage[k] = v; }
    else if (ev.type === 'message_stop') msg.done = true;
    else if (ev.type === 'error') msg.err = clErr(ev.error && ev.error.type === 'rate_limit_error' ? 'rate' : 'busy', ev.error && ev.error.message);
  };
  try {
    for (;;) {
      let tm; const quiet = new Promise((_, no) => { tm = setTimeout(() => no(clErr('net', 'timeout')), CL.idle); });
      const { value, done } = await Promise.race([rd.read(), quiet]).finally(() => clearTimeout(tm));
      if (done) break;
      buf = (buf + dec.decode(value, { stream: true })).replace(/\r\n/g, '\n');
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const data = buf.slice(0, i).split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n'); buf = buf.slice(i + 2);
        if (data) on(JSON.parse(data));
      }
    }
  } catch (e) { if (signal && signal.aborted) throw e; msg.err = msg.err || (e && e.kind ? e : clErr('net', e && e.message)); try { rd.cancel(); } catch (x) { /* כבר נסגר */ } }
  if (!msg.done && !msg.err) msg.err = clErr('net', 'cut');
  return msg;
}
// שאלה אחת ל־Claude עם חיפוש ברשת, במבנה תשובה קבוע. sum צובר את העלות, גם כשהתשובה נכשלת
async function clAsk(prompt, schema, uses, sum, signal) {
  if (sum.usd >= CL.cap) throw clErr('cap');
  const messages = [{ role: 'user', content: `${prompt}\nYou can run at most ${uses} web searches in total, so combine related points in one search and then answer with what you found.` }];
  for (let turn = 0; turn < 4; turn++) {
    const body = JSON.stringify({ model: CL.model, max_tokens: CL.maxTokens, stream: true, cache_control: { type: 'ephemeral' }, output_config: { effort: 'medium', ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      // direct: כל חיפוש נספר בתקרה, גם כשהתשובה נמשכת בבקשה נוספת
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: uses, allowed_callers: ['direct'] }], messages });
    let res = null;
    for (let go = 0; ; go++) {
      try { res = await fetch(CL.url + 'messages', { method: 'POST', headers: clHead(clKey()), body, signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); }
      catch (e) { if (signal && signal.aborted) throw e; throw clErr('net', e && e.message); }
      if (res.ok) break;
      const j = await res.json().catch(() => null), kind = clKind(res.status, j), wait = Number(res.headers && res.headers.get && res.headers.get('retry-after')) || 3;
      if (go || !['rate', 'busy'].includes(kind) || wait > 20) throw clErr(kind, j && j.error && j.error.message);
      await new Promise(r => setTimeout(r, wait * 1000)); if (signal && signal.aborted) throw clErr('net');
    }
    const m = await clRead(res, signal); clAdd(sum, m.usage);
    if (m.err) throw m.err;
    if (m.stop === 'pause_turn') { if (sum.usd >= CL.cap) throw clErr('cap'); messages.push({ role: 'assistant', content: m.content.filter(Boolean) }); continue; }
    // סירוב, תשובה שנחתכה או תשובה שלא מתאימה למבנה: לא משתמשים בה
    if (m.stop !== 'end_turn') throw clErr('empty', m.stop);
    if (!schema) return clJson(m.content);
    const last = m.content.filter(b => b && b.type === 'text' && b.text && b.text.trim()).pop();
    if (!last) throw clErr('empty', m.stop);
    try { return JSON.parse(last.text); } catch (e) { throw clErr('empty', 'json'); }
  }
  throw clErr('empty', 'pause');
}
// תשובה בלי מבנה קבוע (המספרים וההשלמה: יש בהן יותר מדי שדות שמותר להשמיט). ציטוטים מהחיפוש מפצלים את הטקסט לכמה חלקים, ולכן מחברים את
// כל מה שבא אחרי החיפוש האחרון, ולוקחים את האובייקט שבתוכו
function clJson(content) {
  const c = content.filter(Boolean), tx = a => a.filter(b => b.type === 'text').map(b => b.text || '').join(''); let i = c.length; while (i > 0 && c[i - 1].type === 'text') i--;
  for (const t of [tx(c.slice(i)), tx(c)]) { const a = t.indexOf('{'), z = t.lastIndexOf('}'); if (a >= 0 && z > a) { try { const o = JSON.parse(t.slice(a, z + 1)); if (o && typeof o === 'object') return o; } catch (e) { /* מנסים את הטקסט כולו */ } } }
  throw clErr('empty', 'json');
}
const clObj = p => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
function clAnsSchema(ids) {
  const base = { a: { type: 'string', enum: ['yes', 'no', 'unknown'] }, sure: { type: 'string', enum: ['high', 'medium', 'low'] }, why: { type: 'string' }, source: { type: 'string' } };
  return clObj({ ticker: { type: 'string' }, answers: clObj(Object.fromEntries(ids.map(id => [id, clObj(id === 'noDependence' ? { ...base, maxCustomerPct: { type: ['number', 'null'] } } : id === 'founderStays' ? { ...base, planned: { type: ['boolean', 'null'] } } : base)]))) });
}
const clDeepSchema = () => clObj({ ticker: { type: 'string' }, sections: { type: 'array', items: clObj({ id: { type: 'string', enum: Object.keys(DEEP_HE) }, text: { type: 'string' } }) }, sources: { type: 'array', items: clObj({ title: { type: 'string' }, url: { type: 'string' } }) } });
// אחרי שהניתוח לפי הדוחות כבר מוצג: Claude עונה על שאלות העסק שהדוחות לא ענו עליהן, בודק שוב תשובות חלשות וכותב ניתוח מקיף.
// המספרים מהספק ומהדוחות, והתשובות שנקבעו לפיהם, לא משתנים. תקלה כאן לא פוגעת בניתוח שכבר מוצג
async function goKeyClaude({ my, ticker, name, have, n, tail }) {
  const msg = $('goMsg'), sum = AUTO.clSum = { usd: 0, searches: 0 }, sg = CTRL && CTRL.signal, q = `${name} (${ticker})`;
  const tcK = LAST && LAST.main && LAST.main.type ? TCODE[LAST.main.type] : 'vgs';
  const ids = CONFIG.questions.filter(x => QEN[x.id] && !have.includes(x.id) && x.types.split('').some(t => tcK.includes(t))).map(x => x.id);
  const end = (t, ok) => say(msg, `נאספו ${n} נתונים. ${t}${sum.usd > 0 ? ` ${clCost(sum)}` : ''}${tail}`, ok);
  CLRUN = true;
  try {
    let done = null, err = null;
    if (ids.length) {
      busyMsg('התוצאה לפי הדוחות מוכנה. עכשיו Claude מחפש ברשת תשובות על העסק, וזה לוקח דקה או שתיים…');
      try {
        const ans = await clAsk(answersPrompt(q, ids), clAnsSchema(ids), CL.uses.answers, sum, sg);
        if (my !== RUN) return;
        if (!ans || !ans.answers || typeof ans.answers !== 'object' || !sameT(ans.ticker, ticker)) throw clErr('empty', 'ticker');
        const re = await recheckAnswers((p, w) => clAsk(p, clAnsSchema(w), CL.uses.recheck, sum, sg), ans, name, ticker, my, ids);
        if (!re) return;
        const qa = takeAnswers(ans, re, ids); done = Object.keys(qa).length;
        AUTO.light = (AUTO.light || []).filter(id => !(id in qa)); AUTO.qsrc = 'claude'; AUTO.clq = Object.keys(qa); // באתר רק חלק מהתשובות של Claude, והשאר לפי הדוחות
        setQual(qa, false); run(); sapRefresh();
      } catch (e) { if (my !== RUN) return; err = e; }
    }
    // תקלה שתחזור גם בבקשה הבאה: לא ממשיכים לניתוח הכתוב
    if (err && err.kind !== 'empty') return end(`Claude לא השלים את החלק שלו: ${clSay(err)} התוצאה למעלה היא לפי הדוחות, וחסרות בה תשובות על העסק.`, false);
    const qc = qCount(LAST && LAST.main), head = err ? `${CL_HE.empty} התוצאה למעלה היא לפי הדוחות.` : done ? `${qcN(qc)} השאלות נענו, לפי הדוחות ולפי הערכה של Claude.` : `${qcN(qc)} השאלות נענו לפי הדוחות.`;
    end(head, !err);
    CLRUN = false;
    // הניתוח הכתוב ממשיך ברקע, כמו בדף בקלוד
    let derr = null;
    goDeep(q, ticker, p => clAsk(p, clDeepSchema(), CL.uses.deep, sum, sg).catch(e => { derr = e; throw e; })).then(() => {
      if (my !== RUN) return;
      if (DEEP) { DEEP.cost = sum.usd > 0 ? clCost(sum) : ''; run(); sapRefresh(); }
      end(derr ? `${head} הניתוח הכתוב לא הושלם: ${clSay(derr)}` : head, !err && !derr); drawFill();
    });
  } finally { if (my === RUN) CLRUN = false; }
}
// ניתוח שלם עם Claude באתר: גם המחיר, המספרים והתחזיות מחיפוש ברשת, באותן בקשות ובאותן בדיקות כמו בדף בקלוד. הדוחות מהמאגר נשארים המקור הראשון
async function goClaudeKey(q) {
  const sum = { usd: 0, searches: 0 }, sg = CTRL && CTRL.signal, my = RUN;
  const ask = (p, kind, ids) => clAsk(p, ids ? clAnsSchema(ids) : null, CL.uses[kind], sum, sg);
  const cost = () => sum.usd > 0 ? ` ${clCost(sum)}` : '';
  await goClaude(q, { ask, cost, err: e => say($('goMsg'), `${clSay(e)}${cost()}`, false),
    deep: (name, ticker) => { const head = $('goMsg').textContent.replace(/ עלות Claude בניתוח הזה:.*$/, ''); let derr = null;
      goDeep(name, ticker, p => clAsk(p, clDeepSchema(), CL.uses.deep, sum, sg).catch(e => { derr = e; throw e; })).then(() => { if (my !== RUN) return; if (DEEP) { DEEP.cost = sum.usd > 0 ? clCost(sum) : ''; run(); sapRefresh(); } say($('goMsg'), (derr ? `${head} הניתוח הכתוב לא הושלם: ${clSay(derr)}` : head) + cost(), !derr); drawFill(); }); } });
  if (my === RUN) { AUTO.clSum = sum; drawFill(); }
}
/* --- השלמת נתונים חסרים עם Claude, אחרי ניתוח עם מפתחות הנתונים --- */
const CLF_KEYS = ['price', 'shares', 'revTTM', 'niTTM', 'cash', 'debt', 'fcfTTM', 'sbcTTM', 'curRatio', 'intCov', 'roic', 'dilution', 'insiderPct', 'revGrowth', 'revGrowth3y', 'ni1', 'ni2', 'ni3', 'eps1', 'eps2', 'rev2', 'debtDue'];
const CLF_PCT = ['curRatio', 'intCov', 'roic', 'dilution', 'insiderPct', 'revGrowth', 'revGrowth3y'];
const fv = k => num($('f-' + k).value);
// מה חסר ואפשר לחפש. בחברה שמדווחת במטבע אחר רק יחסים ואחוזים, כי סכום מהחיפוש עלול להגיע במטבע הלא נכון. בבנק וקרן נדל״ן בלי מדדים שלא חלים עליהם
function clMissing() {
  const d = LAST && LAST.main && LAST.main.d || {}, m = $('f-method') ? $('f-method').value : d.method, fin = m === 'bank' || isFin(d);
  return CLF_KEYS.filter(k => $('f-' + k) && $('f-' + k).value === '' && !(AUTO.fx && !CLF_PCT.includes(k)) && !(fin && ['curRatio', 'intCov', 'debt', 'fcfTTM', 'sbcTTM', 'debtDue', 'roic'].includes(k)) && !(k === 'debtDue' && !(fv('niTTM') < 0 && fv('debt') > 0)));
}
// מספר מהחיפוש נכנס רק עם מקור, ורק כשהוא מסתדר עם מה שכבר ידוע. מחזיר למה לא, או null
function clVet(k, it) {
  const v = num(it && it.value), a = fv, near = (x, y, t) => x > 0 && y > 0 && x / y < t && y / x < t, rev = a('revTTM') > 0 ? a('revTTM') : null, sh = a('shares'), H = HIST && HIST.length ? HIST[HIST.length - 1] : null;
  if (v == null) return 'לא נמצא'; if (!/^https:\/\/[^\s"'<>]+$/i.test(String(it.source || '').trim())) return 'בלי מקור';
  const lim = { curRatio: [0, 60], intCov: [-1000, 5000], roic: [-200, 300], dilution: [-50, 150], insiderPct: [0, 100], revGrowth: [-100, 1000], revGrowth3y: [-60, 300], price: [0.01, 1e6], shares: [0.5, 1e5], revTTM: [0, 2e6], cash: [0, 5e6], debt: [0, 5e6], debtDue: [0, 5e6], sbcTTM: [0, 2e5], rev2: [0, 2e6] }[k] || [-1e6, 1e6];
  const no = 'לא סביר מול שאר הנתונים'; if (v < lim[0] || v > lim[1]) return no;
  // התקופה: תחזית רק לשנת הכספים שלה, ונתון שדווח רק מהשנה וחצי האחרונות. סכום רק בדולרים
  { const per = String(it.period || ''), ys = (per.match(/(?:19|20)\d\d/g) || []).map(Number), fk = (k.match(/^(?:ni|eps|rev)([1-5])$/) || [])[1];
    if (!CLF_PCT.includes(k) && /[€£¥₪]|\b(?:EUR|GBP|CAD|AUD|JPY|CNY|RMB|INR|KRW|CHF|SEK|DKK|NOK|BRL|TWD|HKD|ILS)\b/i.test(per)) return 'במטבע אחר';
    if (fk) { const e = fyEnd(fyL(+fk), FISC.m).getFullYear(); if (!ys.includes(e) && !ys.includes(fyL(+fk))) return 'לא לשנה הנכונה'; }
    else if (!['price', 'insiderPct', 'revGrowth3y'].includes(k) && !(Math.max(0, ...ys) >= new Date(Date.now() - 548 * DAY).getUTCFullYear())) return ys.length ? 'מתקופה ישנה' : 'בלי תקופה'; }
  if (k === 'price' && ANALYST && ANALYST.target > 0 && !near(v, ANALYST.target, 4)) return no;
  if (k === 'shares' && ((a('price') > 0 && (v * a('price') < 5 || v * a('price') > 1.5e7)) || (a('ni1') > 0 && a('eps1') > 0 && !near(v, a('ni1') / a('eps1'), 1.5)))) return no;
  if (k === 'revTTM' && H && H.rev > 0 && !near(v, H.rev, 3)) return no;
  // סכום קטן פי אלפים מההכנסות: כנראה במיליארדים ולא במיליונים
  if (rev >= 2000 && ['cash', 'debt', 'debtDue', 'niTTM', 'fcfTTM', 'sbcTTM', 'ni1', 'ni2', 'ni3'].includes(k) && v !== 0 && Math.abs(v) < 1e-4 * rev) return no;
  if (rev && ['niTTM', 'fcfTTM', 'ni1', 'ni2', 'ni3'].includes(k) && Math.abs(v) > 3 * rev) return no; if (rev && ['cash', 'debt', 'debtDue'].includes(k) && v > 20 * rev && v > 2000) return no;
  if (rev && k === 'sbcTTM' && v > rev && v > 500) return no; if (rev && k === 'rev2' && !(v > 0.3 * rev && v < 5 * rev)) return no; if (k === 'debtDue' && has(a('debt')) && v > 1.03 * a('debt')) return no;
  const i = (k.match(/^(?:ni|eps)([1-3])$/) || [])[1]; if (i && sh > 0) { const ni = k[0] === 'n' ? v : a('ni' + i), ep = k[0] === 'e' ? v : a('eps' + i); if (ni && ep && (ni * ep < 0 || !near(Math.abs(ni), Math.abs(ep * sh), 1.6))) return no; }
  if (/^eps/.test(k) && a('price') > 0 && Math.abs(v) > a('price')) return no;
  return null;
}
// בתוצאה עצמה, וגם בניתוח השמור: אילו נתונים השלים Claude ומאיפה
function clfLine() { return AUTO.on && AUTO.clf ? `<p class="small ck-q" data-clf>הושלמו עם Claude, ולא מהספק או מהדוחות: ${Object.entries(AUTO.clf).map(([k, x]) => `${esc(FMAP[k].l)} ${B(esc(x.shown))} (<a dir="ltr" href="${esc(x.src)}" target="_blank" rel="noopener noreferrer">${esc(x.host || 'מקור')}</a>)`).join(', ')}.</p>` : ''; }
function drawFill() {
  const b = $('clFill'); if (!b) return; const n = !window.claude && AUTO.on && !busy && !CLRUN && !(DEEP && DEEP.wait) && clKey() ? clMissing().filter(k => !(AUTO.clt || []).includes(k)).length : 0;
  b.hidden = !n; if (n) b.innerHTML = `<button type="button" class="link" id="clFillBtn">${n === 1 ? 'השלמת נתון חסר אחד' : `השלמת ${n} נתונים חסרים`} עם Claude</button>`;
}
// הספק לא נתן את החברה (למשל אלי לילי בתוכנית החינמית): אפשר לנתח אותה עם Claude, בלחיצה
function offerCl(sym) {
  if (!clKey()) return; const w = document.createElement('span'); w.className = 'picks'; w.innerHTML = '<button type="button" class="pick">ניתוח עם Claude</button>';
  w.firstChild.addEventListener('click', () => { $('via-cl').checked = true; $('q').value = sym; $('apiKey').value = ''; $('goForm').requestSubmit ? $('goForm').requestSubmit() : $('goBtn').click(); }); $('goMsg').append(w);
}
async function goFill() {
  if (busy || CLRUN) return; const keys = clMissing().filter(k => !(AUTO.clt || []).includes(k)), msg = $('goMsg'); if (!keys.length) return drawFill();
  const my = ++RUN; CTRL = new AbortController(); busy = true; CLRUN = true; busyUI(true); $('clFill').hidden = true;
  // התקרה היא לכל הניתוח, ולכן ההשלמה ממשיכה מהעלות שכבר הייתה בו. השורה מראה רק את העלות של ההשלמה
  const was = AUTO.clSum || { usd: 0, searches: 0 }, sum = AUTO.clSum = { ...was }, tk = $('ticker').value, L = fyEnd(FISC.base + 1, FISC.m), cost = () => sum.usd > was.usd ? ` ${clCost({ usd: sum.usd - was.usd, searches: sum.searches - was.searches }).replace('בניתוח הזה', 'בהשלמה הזו')}` : '';
  busyMsg(`Claude מחפש ${keys.length === 1 ? 'נתון אחד' : `${keys.length} נתונים`} שחסרים. זה לוקח עד דקה…`);
  try {
    const f = await clAsk(fillPrompt({ name: $('f-name').value, ticker: tk, fy1End: new Date(L.getTime() - L.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }, { keys }, 'USD'), null, CL.uses.fill, sum, CTRL.signal);
    if (my !== RUN) return; if (f.error || !f.fields || typeof f.fields !== 'object' || (tk && !sameT(f.ticker, tk))) throw clErr('empty', 'ticker');
    const got = [], odd = []; AUTO.clt = [...(AUTO.clt || []), ...keys]; // מה שכבר חיפשנו בניתוח הזה לא מוצע שוב, כדי שלא ישולם פעמיים
    for (const k of keys) {
      const it = f.fields[k]; if (!it || typeof it !== 'object' || num(it.value) == null || fv(k) != null) continue; const why = clVet(k, it); if (why) { odd.push(`${FMAP[k].l} (${why})`); continue; }
      const v = num(it.value), src = String(it.source).trim(), shown = String(r1(v)) + (FMAP[k].u === '%' ? '%' : FMAP[k].u ? ' ' + FMAP[k].u : ''); let host = ''; try { host = new URL(src).hostname.replace(/^www\./, ''); } catch (e) { /* בלי שם אתר */ }
      setData({ [k]: v }, false); $('f-' + k).classList.add('fetched'); (AUTO.clf = AUTO.clf || {})[k] = { shown, host, src }; got.push(k);
      addSource({ label: `הושלם עם Claude, ${FMAP[k].l}`, shown, period: typeof it.period === 'string' ? it.period.slice(0, 40) : '', source: src });
    }
    run(); sapRefresh(); const left = keys.length - got.length - odd.length;
    say(msg, `${got.length ? `Claude השלים ${got.length === 1 ? 'נתון אחד' : `${got.length} נתונים`}: ${got.map(k => FMAP[k].l).join(', ')}.` : 'Claude לא מצא נתון שאפשר להשלים.'}${odd.length ? ` לא נכנסו: ${odd.join(', ')}.` : ''}${left > 0 && got.length ? ` ${left === 1 ? 'נתון אחד לא נמצא' : `${left} לא נמצאו`}.` : ''}${cost()}`, !!got.length); msg.classList.add('keep');
  } catch (e) { if (my !== RUN) return; say(msg, `ההשלמה לא הצליחה: ${clSay(e)} התוצאה למעלה לא השתנתה.${cost()}`, false); }
  finally { if (my === RUN) { busy = false; CLRUN = false; busyUI(false); drawFill(); } }
}
$('clFill').addEventListener('click', e => { if (e.target.closest('#clFillBtn')) goFill(); });
// במה לנתח: מפתחות הנתונים או Claude. הבחירה מוצגת רק כשיש משניהם, ומתחילה במפתחות הנתונים. כשיש רק מפתח אחד, משתמשים בו בלי לשאול
const provAny = () => PROVS.some(keyOf);
const useClaude = () => MODE === 'prov' && !!clKey() && !$('apiKey').value.trim() && (!provAny() || !!($('via-cl') && $('via-cl').checked));
function drawVia() { if (window.claude) return; $('viaBox').hidden = !(clKey() && provAny()); if ($('viaBox').hidden) $('via-key').checked = true; if (MODE === 'prov' && clKey() && !provAny()) $('keyBox').hidden = true; drawFill(); }
// המפתח בתפריט: הוספה, כיבוי ומחיקה. רק באתר, כי דף בקלוד לא יכול לפנות לרשת
function drawCl(open) {
  if (window.claude) return;
  let b = $('clBox'); if (!b) { b = document.createElement('div'); b.id = 'clBox'; $('menuKeys').append(b); }
  const k = clKey();
  b.innerHTML = k ? `<p class="small">מפתח Claude שמור בדפדפן הזה <span style="white-space:nowrap">(מסתיים ב־${N(esc(keyTail(k)))}).</span> <button type="button" class="link" data-cl="ask">החלפה</button> <button type="button" class="link" data-cl="del">מחיקה</button></p>
    <label class="sw"><input type="checkbox" id="clAuto"${store.get(CL.off) === '1' ? '' : ' checked'}><span>גם בניתוח עם מפתחות הנתונים</span></label>
    <p class="small">כל ניתוח יורד מהיתרה שלכם ב־Claude, והעלות מופיעה בסופו.</p>`
    : '<button type="button" class="link" data-cl="ask" style="padding-inline-start:0">הוספת מפתח Claude</button><p class="small">Claude יחפש ברשת, יענה על שאלות העסק ויכתוב ניתוח מקיף. התשלום הוא מהיתרה שלכם ב־Claude.</p>';
  if (k && !PROVS.some(keyOf)) b.insertAdjacentHTML('beforeend', '<button type="button" class="link" data-cl="prov" style="padding-inline-start:0">הוספת מפתח של ספק נתונים</button>');
  b.insertAdjacentHTML('beforeend', `<form id="clForm" autocomplete="off"${open ? '' : ' hidden'}><label for="clInp" class="small">המפתח נשמר רק בדפדפן הזה ונשלח רק ל־Anthropic.</label><div class="kr"><input id="clInp" class="n" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"><button type="submit" class="main">שמירה</button></div></form><div class="msg" id="clMsg" role="status"></div>`);
}
$('menuKeys').addEventListener('click', e => {
  const b = e.target.closest('[data-cl]'); if (!b) return;
  if (b.dataset.cl === 'ask') { const f = $('clForm'); f.hidden = !f.hidden; if (!f.hidden) $('clInp').focus(); return; }
  if (b.dataset.cl === 'prov') { const m = $('menuKeys').closest('dialog'); if (m && m.close) m.close(); else if (m) m.removeAttribute('open'); return openKeyBox('fmp'); }
  store.set(CL.key, null); store.set(CL.off, null); drawCl(); drawVia(); if (!provAny()) $('keyBox').hidden = false; say($('clMsg'), 'המפתח נמחק מהדפדפן הזה.', true);
});
$('menuKeys').addEventListener('change', e => { if (e.target.id === 'clAuto') store.set(CL.off, e.target.checked ? null : '1'); });
$('menuKeys').addEventListener('submit', async e => {
  if (e.target.id !== 'clForm') return; e.preventDefault();
  const raw = $('clInp').value, k = clClean(raw), m = $('clMsg');
  if (!k) return say(m, /sk-ant-(admin|oat)/.test(raw) ? 'זה מפתח ניהול. צריך מפתח רגיל לשימוש ב־Claude.' : 'לא מצאתי מפתח Claude בטקסט שהודבק. הוא מתחיל ב־sk-ant.', false);
  m.className = 'msg busy'; m.textContent = 'בודק את המפתח…';
  // בקשה לרשימת המודלים, בלי עלות: מפתח שגוי מתגלה כבר עכשיו
  let err = null;
  try { const r = await fetch(CL.url + 'models?limit=1', { headers: clHead(k), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); if (!r.ok) { const j = await r.json().catch(() => null); err = clErr(clKind(r.status, j), j && j.error && j.error.message); } }
  catch (x) { err = clErr('net'); }
  if (err && ['auth', 'cors'].includes(err.kind)) return say(m, err.kind === 'auth' ? 'Claude לא קיבל את המפתח הזה. בדקו שהעתקתם את כולו.' : clSay(err), false);
  store.set(CL.key, k); store.set(CL.off, null); drawCl(); drawVia();
  say($('clMsg'), err ? `המפתח נשמר, אבל לא הצלחתי לבדוק אותו עכשיו. ${clSay(err)}` : 'המפתח נשמר. Claude ישתתף בניתוח הבא.', !err);
});
drawCl(); drawVia();

$('goForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy || MODE === 'none' || MODE === 'wait') return;
  const q = cleanQuery($('q').value);
  if (!q) { $('q').focus(); return say($('goMsg'), 'כתבו שם של חברה או טיקר.', false); }
  const my = ++RUN; if (CTRL) CTRL.abort(); CTRL = new AbortController(); CLRUN = false;
  busy = true; DEEP = null; busyUI(true); setFiscal(12); clearResult();
  try { if (MODE === 'claude') await goClaude(q); else if (useClaude()) await goClaudeKey(q); else await goProv(q); }
  finally { if (my === RUN) { busy = false; busyUI(false); drawVia(); } }
});
// עצירה: כל בקשה שעוד רצה מתבטלת, ותשובה שמגיעה אחרי העצירה לא משנה כלום
function busyUI(on) { $('goBtn').hidden = on; $('stopBtn').hidden = !on; $('goBtn').disabled = MODE === 'none' || MODE === 'wait'; if (!on && document.activeElement === $('stopBtn')) $('q').focus(); drawFill(); }
function stopRun() {
  RUN++; if (CTRL) CTRL.abort(); CTRL = null;
  const wasDeep = DEEP && DEEP.wait, wasCl = CLRUN; CLRUN = false;
  busy = false; busyUI(false);
  if (wasDeep) { DEEP = null; run(); say($('goMsg'), 'הניתוח הכתוב נעצר. התוצאות למעלה נשארו, ואפשר לחפש חברה אחרת.', false); }
  else if (wasCl) say($('goMsg'), 'Claude נעצר. הניתוח לפי הדוחות נשאר למעלה.', false);
  else { clearResult(); say($('goMsg'), 'הניתוח נעצר. אפשר לחפש חברה אחרת.', false); }
  drawFill();
}
// ניתוח חדש או עצירה מנקים את התוצאה הקודמת, כדי שלא תיראה כאילו היא של החברה החדשה
function clearResult() {
  setData({}, true); setQual({}, true); $('ticker').value = '';
  AUTO.on = false; AUTO.fx = null; AUTO.rfSrc = null; AUTO.pyAvail = null; AUTO.light = []; AUTO.low = []; AUTO.qwhy = {}; AUTO.hand = {}; AUTO.qsrc = ''; AUTO.clq = null; AUTO.clf = null; AUTO.clSum = null; AUTO.clt = null; AUTO.per = null; AUTO.via = '';
  HIST = null; ANALYST = null; REVF = null; NIF = null; TTMY = null; SECM = null; BASISK = null; FCFNI = null; setFiscal(12); SANITY = []; CFWARN = []; CFOLD = null; DIL1 = null; QTR = null; REP = null;
  for (const n of document.querySelectorAll('.qauto')) n.remove();
  for (const el of document.querySelectorAll('.q.est')) el.classList.remove('est');
  clearSources(); run();
}
$('stopBtn').addEventListener('click', stopRun);
$('report').addEventListener('click', e => { if (e.target && e.target.id === 'deepStop') stopRun(); });

run();

/* ---------- מניות מובילות ---------- */
// הרשימה מחושבת פעם ביום בגיטהאב (scripts/top-daily.mjs) ונשמרת ב־data/top/list.json. בדף בקלוד אין גישה לרשת, ולכן שם מוצג העותק שנכנס בזמן הבנייה
const TOP_SNAP = null;
const TOP_URLS = f => [`https://raw.githubusercontent.com/neriatsaf/stock-analyze/main/data/top/${f}.json`, `data/top/${f}.json`];
const TOP_SEC = { NoDur: 'מוצרי צריכה', Durbl: 'רכב ומוצרים לבית', Manuf: 'תעשייה', Enrgy: 'אנרגיה', Chems: 'כימיה', BusEq: 'טכנולוגיה', Telcm: 'תקשורת', Utils: 'חשמל, גז ומים', Shops: 'מסחר', Hlth: 'בריאות', Money: 'פיננסים ונדל״ן', Other: 'שירותים ואחר' };
const topDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? `${+m[3]}.${+m[2]}.${m[1].slice(2)}` : null; };
// שם קצר: בלי סיומת משפטית, ובלי אותיות גדולות בלבד
const topName = s => { let n = String(s || '').replace(/\s*\/[a-z ]{2,8}\/?\s*$/i, '').replace(/[\s,]+(inc|incorporated|corp|corporation|co|company|companies|ltd|limited|plc|n\.?v|holdings?|group)\.?$/i, '').replace(/[\s,]+(inc|holdings?|group)\.?$/i, '').replace(/[,.\s&]+$/, '').trim() || String(s || ''); if (n.length > 4 && n === n.toUpperCase()) n = n.toLowerCase().replace(/(^|[\s\-&])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/(^|\s)([B-DF-HJ-NP-TV-Z][b-df-hj-np-tv-z]{1,2})(?=\s|$)/g, m => m.toUpperCase()); return n; };
// שורה אחת: איפה החברה עומדת מול הענף שלה בכל אחד משלושת החלקים
// נתון חסר שאינו קריטי: מה כתוב ליד החברה (המפתחות מ־scripts/top-lib.mjs ומ־top-daily.mjs)
const TOP_GAP = { fcf: 'התזרים החופשי לא ידוע, ולא נתן לה יתרון', px: 'העלייה נמדדה מהמחיר הקרוב ביותר שנמצא', y3: 'נבדקה לפי 3 שנות דוחות בלבד', eq: 'ההון העצמי שלילי, ולכן היא אחרונה ברווחיות' };
function topWhyLine(x, inSec) {
  const p = v => Math.min(99, Math.round(v * 100)), one = (v, best, txt) => v >= 0.995 ? best : `${txt} מ־${p(v)}%`;
  return `${inSec ? '' : `${TOP_SEC[x.sec] || TOP_SEC.Other}: `}${one(x.V, 'הזולה ביותר', 'זולה')}, ${one(x.Q, 'הרווחית ביותר', 'רווחית')}, ${one(x.M, 'עלתה הכי הרבה', 'עלתה יותר')}`;
}
const topRowOk = x => !!(x && /^[A-Z][A-Z.\-]{0,9}$/.test(x.t) && [x.V, x.Q, x.M].every(v => typeof v === 'number' && v >= 0 && v <= 1));
const topOk = j => !!(j && topDay(j.date) && Array.isArray(j.top) && j.top.length && j.top.every(topRowOk));
// הענפים שיש ברשימה: [מפתח, שם, כמה עברו את הכללים, המובילות]. בקובץ ישן בלי ענפים אין סינון
const topSecs = j => Object.entries((j && j.sectors) || {}).filter(([k, s]) => TOP_SEC[k] && s && Array.isArray(s.top) && s.top.every(topRowOk)).map(([k, s]) => [k, TOP_SEC[k], Number(s.n) || 0, s.top]).sort((a, b) => a[1].localeCompare(b[1], 'he'));
// תוצאת המעקב: המחזור הוותיק ביותר שיש לו כבר תוצאה, מול המדד באותם ימים
function topTrack(h) {
  const c = ((h && h.cohorts) || []).map(c => ({ d: c.d, m: Object.entries(c.marks || {}).sort((a, b) => a[0] < b[0] ? -1 : 1).pop() })).filter(c => c.m && c.m[1].every(v => typeof v === 'number'));
  if (!c.length) return h && topDay(h.start) ? `המעקב מול המדד התחיל ב־${topDay(h.start)}, ועדיין אין תוצאה.` : '';
  const avg = i => c.reduce((s, x) => s + x.m[1][i], 0) / c.length;
  return `מעקב מאז ${topDay(c[0].d)}: הרשימות ${pct(avg(0), 1)}, המדד ${pct(avg(1), 1)}, בממוצע על ${c.length === 1 ? 'רשימה אחת' : `${c.length} רשימות חודשיות`} ובלי דיבידנדים.`;
}
// הרשימה הנעולה (scripts/top-fresh.mjs): מוצפנת, ונפתחת רק עם מפתח טיינגו שממנו היא נבנתה. המפתח נשמר רק בדפדפן ולא נשלח לשום מקום
const TOP_KEY = 'sa.key.tiingo', TOP = { pub: null, fresh: null, sec: '' };
async function topOpen(b, key) {
  if (!(b.it >= 1e5 && b.it <= 1e6)) throw new Error('bad file'); // קובץ פגום לא יתקע את הדפדפן
  const bin = x => Uint8Array.from(atob(x), c => c.charCodeAt(0)), k = String(key || '').trim().toLowerCase();
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(k), 'PBKDF2', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bin(b.salt), iterations: b.it }, m, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin(b.iv) }, aes, bin(b.ct))));
}
// חברה שכבר נותחה כאן: גם תוצאת הניתוח המלא שלה, כדי שהמקום ברשימה לא ייקרא כהמלצה
function topSaved(t) {
  const r = window.SAP && SAP.last(t);
  if (!r || !r.verdict) return '';
  const d = new Date(r.at), day = isNaN(d) ? '' : ` מ־${d.getDate()}.${d.getMonth() + 1}.${String(d.getFullYear()).slice(2)}`;
  return `<span class="sv"><i class="${/^v-[a-z]+$/.test(r.vc || '') ? r.vc : ''}"></i><span>${B(`הניתוח המלא${day}: ${r.verdict}${has(r.score) && !SAP.oldRule(r) ? `, ${r.score}` : ''}`)}</span></span>`;
}
function drawTop() {
  const el = $('topSec'), fresh = !!TOP.fresh, X = TOP.fresh || TOP.pub, j = X && X.list, h = X && X.history;
  if (!topOk(j)) { el.hidden = true; el.textContent = ''; return; }
  const open = !!el.querySelector('details[open]'), secs = topSecs(j), cur = secs.find(s => s[0] === TOP.sec) || null, rows = cur ? cur[3] : j.top;
  el.innerHTML = `<div class="top-h"><h2 id="topT">מובילות לפי הכללים</h2><span class="small">${B(topDay(j.prices) ? `מחירי ${topDay(j.prices)}` : `חושב ב־${topDay(j.date)}`)}</span></div>
  <p class="small">לפי ארבעת הרבעונים האחרונים. החברות עברו רק את הכללים שנבדקים מהדוחות. לא הוכח שהרשימה מנבאת עלייה, וזו לא המלצה.</p>
  ${secs.length ? `<button type="button" id="topSel" class="pill${cur ? ' on' : ''}" aria-haspopup="dialog" aria-controls="secDlg" aria-expanded="${$('secDlg').hasAttribute('open')}"><span class="sr">ענף: </span><span>${esc(cur ? cur[1] : 'כל הענפים')}</span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ''}
  ${cur && rows.length < 10 ? `<p class="small few">${B(!rows.length ? 'אף חברה בענף הזה לא עברה את הכללים.' : rows.length === 1 ? 'רק חברה אחת בענף הזה עברה את הכללים.' : `רק ${rows.length} חברות בענף הזה עברו את הכללים.`)}</p>` : ''}
  <ol>${rows.slice(0, 10).map((x, i) => `<li><button type="button" data-t="${esc(x.t)}"><span class="rk">${i + 1}</span><span class="nm"><bdi>${esc(topName(x.name))}</bdi></span><span class="tk">${B(x.t)}</span><span class="wy">${B(topWhyLine(x, !!cur))}</span>${x.nq ? `<span class="wy">בלי נתונים רבעוניים, נבדקה ודורגה רק לפי הדוח השנתי</span>` : ''}${x.m ? `<span class="wy">חלק מהנתונים מהדוח השנתי, כי הם חסרים ברבעונים</span>` : ''}${(Array.isArray(x.g) ? x.g : []).filter(k => Object.hasOwn(TOP_GAP, k)).map(k => `<span class="wy">${B(TOP_GAP[k])}</span>`).join('')}${topSaved(x.t)}</button></li>`).join('')}</ol>
  <details${open ? ' open' : ''}><summary>איך הרשימה נקבעת</summary>
  <p>${B(`נכנסות רק חברות שלא נכשלו באף כלל מספרי, גם לפי הדוח השנתי וגם לפי ארבעת הרבעונים האחרונים. חברה שאין לה נתונים רבעוניים נבדקת רק לפי הדוח השנתי, וכתוב לידה. תחזיות, אירועים חד־פעמיים ושאלות על העסק נבדקים רק בניתוח המלא, ולכן התוצאה שם יכולה להיות שונה.`)}</p>
  <p>${B(`הדירוג עצמו הוא לפי ארבעת הרבעונים האחרונים, או לפי הדוח השנתי כשהוא החדש ביותר, ממוצע של שלושה חלקים, כל אחד מול חברות באותו ענף: מחיר ביחס לרווח ולתזרים, רווחיות העסק, והעלייה ב־12 החודשים בלי האחרון. האחוזים ליד כל חברה: מכמה מחברות הענף היא זולה יותר, רווחית יותר ועלתה יותר.`)}</p>
  <p>${B('חברה שחסר לה נתון לא קריטי מדורגת, אבל החוסר אף פעם לא נותן לה יתרון, וכתוב לידה מה חסר. בלי שווי שוק, רווח, חוב או מחיר קודם היא לא נכנסת.')}</p>
  <p>${B(`הדירוג חושב לאחרונה ב־${topDay(j.date)}. דורגו ${Number(j.scored) || '—'} חברות, ו־${Number(j.pass) || '—'} עברו את הכללים. ${fresh ? `הזול והיקר לפי מחירי הסגירה של ${topDay(j.prices) || '—'}.` : `המחירים בדירוג הם מחירים רשמיים עד ${topDay(j.prices) || '—'}, שמתפרסמים באיחור.`} ${cur ? `בענף הזה עברו ${cur[2]}. ` : ''}בלחיצה על חברה נפתח הניתוח האחרון ששמור שלה. אם אין כזה, נעשה ניתוח חדש במחיר עדכני.`)}</p>
  <p>${B('הדירוג לפי הרבעונים עוד לא נבדק על העבר. הנוסחה הקודמת, לפי הדוחות השנתיים, הניבה ב־2015 עד 2026 11.7% בשנה, והמדד 13.5%.')} ${B(topTrack(h))}</p></details>
  <div class="lk">${fresh ? '<button type="button" class="link" data-lk="off">חזרה למחירים הרשמיים</button>' : '<button type="button" class="link" data-lk="ask" aria-expanded="false" aria-controls="topKeyBox">לפי מחירי הסגירה האחרונים</button>'}
  <form id="topKeyBox" hidden autocomplete="off"><label for="topKey">מפתח טיינגו שלך. הוא נשמר רק בדפדפן הזה.</label><div class="kr"><input id="topKey" class="n" type="password" autocomplete="off" spellcheck="false"><button type="submit" class="main">פתיחה</button></div></form>
  <div class="msg" id="topMsg" role="status"></div></div>`;
  el.hidden = false;
}
// לחיצה על חברה: הניתוח השמור האחרון שלה נפתח מיד, עם התאריך וכפתור לניתוח מחדש. אם אין כזה, נעשה ניתוח חדש
$('topSec').addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('button'); if (!b) return;
  if (b.id === 'topSel') { secPick(); return; }
  if (b.dataset.lk === 'ask') { const f = $('topKeyBox'); f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) $('topKey').focus(); return; }
  if (b.dataset.lk === 'off') { store.set(TOP_KEY, null); TOP.fresh = null; drawTop(); say($('topMsg'), 'המפתח נמחק מהדפדפן הזה.', true); return; }
  const t = b.dataset.t; if (!t || busy) return;
  const back = () => { const r = [...$('topSec').querySelectorAll('button[data-t]')].find(x => x.dataset.t === t); if (r) { r.focus({ preventScroll: true }); if (r.scrollIntoView) r.scrollIntoView({ block: 'center' }); } };
  if (window.SAP && await SAP.openLast(t, back).catch(() => false)) { say($('goMsg'), '', true); return; }
  if (busy) return;
  $('q').value = t; $('goForm').requestSubmit(); window.scrollTo({ top: 0 });
});
// בחירת ענף: גיליון מלמטה בטלפון, וחלונית ליד הכפתור במחשב. הבחירה לא נשמרת בין כניסות
const secPick = (() => {
  const dlg = $('secDlg'), list = $('secList'), opts = () => [...list.querySelectorAll('[role=option]')];
  const focusBtn = () => { const b = $('topSel'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus({ preventScroll: true }); } };
  const ov = overlay(dlg, 'saSec', focusBtn);
  const place = () => {
    dlg.removeAttribute('style'); const b = $('topSel'); if (!b || window.innerWidth <= 600) return;
    const r = b.getBoundingClientRect(), below = window.innerHeight - r.bottom - 22, above = r.top - 22, up = below < dlg.offsetHeight && above > below;
    dlg.style.insetInlineStart = `${document.documentElement.clientWidth - r.right}px`; dlg.style.maxHeight = `${Math.max(200, up ? above : below)}px`;
    dlg.style.top = `${window.scrollY + (up ? r.top - 8 - dlg.offsetHeight : r.bottom + 8)}px`;
  };
  const to = o => { if (!o) return; for (const x of opts()) x.tabIndex = x === o ? 0 : -1; o.focus(); };
  $('secClose').addEventListener('click', ov.close);
  window.addEventListener('resize', () => { if (dlg.open) place(); });
  list.addEventListener('click', e => { const o = e.target.closest('[role=option]'); if (!o) return; TOP.sec = o.dataset.s; ov.close(); drawTop(); focusBtn(); });
  list.addEventListener('keydown', e => {
    const all = opts(), i = all.indexOf(document.activeElement), n = all.length, k = e.key;
    const o = k === 'ArrowDown' ? all[(i + 1) % n] : k === 'ArrowUp' ? all[(i - 1 + n) % n] : k === 'Home' ? all[0] : k === 'End' ? all[n - 1] : k.length === 1 && k !== ' ' && !e.ctrlKey && !e.metaKey ? [...all.slice(i + 1), ...all.slice(0, i + 1)].find(x => x.dataset.n.startsWith(k)) : null;
    if (o) { e.preventDefault(); to(o); }
  });
  return () => {
    const j = (TOP.fresh || TOP.pub).list, secs = topSecs(j), cur = secs.some(s => s[0] === TOP.sec) ? TOP.sec : '';
    list.innerHTML = [['', 'כל הענפים', Number(j.pass) || 0], ...secs].map(([k, n, c]) => `<button type="button" role="option" data-s="${k}" data-n="${esc(n)}" aria-selected="${k === cur}" aria-label="${esc(n)}, ${c === 1 ? 'חברה אחת עברה' : c ? `${c} חברות עברו` : 'אף חברה לא עברה'}" tabindex="${k === cur ? 0 : -1}"><span>${esc(n)}</span><span class="num">${c}</span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3 8.5 3.3 3.3L13 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('');
    list.style.setProperty('--r', Math.ceil(secs.length / 2)); ov.open(); $('topSel').setAttribute('aria-expanded', 'true'); place(); const o = opts().find(x => x.tabIndex === 0); o.focus({ preventScroll: true }); if (o.scrollIntoView) o.scrollIntoView({ block: 'nearest' });
  };
})();
$('topSec').addEventListener('submit', async e => {
  e.preventDefault(); const k = cleanKey($('topKey').value); if (!k) return;
  say($('topMsg'), 'פותח…', true); const r = await topFresh(k);
  if (r === true) { store.set(TOP_KEY, k); drawTop(); } else say($('topMsg'), r === 'none' ? 'הרשימה הזו עוד לא זמינה כאן. נסו שוב מאוחר יותר.' : 'המפתח הזה לא פתח את הרשימה. בדקו שהעתקתם את כולו.', false);
});
async function topGet(f) { for (const u of window.claude ? [`data/top/${f}.json`] : TOP_URLS(f)) { try { const r = await fetch(u); if (r && r.ok) { const j = await r.json(); if (j && !Array.isArray(j)) return j; } } catch (e) {} } return null; }
async function topFresh(key) {
  const b = await topGet('fresh'); if (!b || !b.ct) return 'none';
  try { const o = await topOpen(b, key); if (!topOk(o && o.list)) return 'none'; TOP.fresh = o; return true; } catch (e) { return 'key'; }
}
async function loadTop() {
  if (TOP_SNAP) { TOP.pub = TOP_SNAP; drawTop(); }
  const k = cleanKey(store.get(TOP_KEY)), jobs = [k ? topFresh(k) : null];
  if (!window.claude) jobs.push(Promise.all([topGet('list'), topGet('history')]).then(([j, h]) => { if (topOk(j) && !(TOP_SNAP && TOP_SNAP.list.date > j.date)) TOP.pub = { list: j, history: h }; }));
  await Promise.all(jobs); drawTop();
}
document.addEventListener('sap:change', () => { if (!$('topKeyBox') || $('topKeyBox').hidden) drawTop(); });
loadTop();
