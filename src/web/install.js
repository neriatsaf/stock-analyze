<script>
// התקנה כאפליקציה: שכבת שמירה לעבודה בלי רשת, וכפתור ״התקנה״ כשהדפדפן מציע אותו
(() => {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}); });
  }
  let prompt = null;
  const btn = document.getElementById('installBtn');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; if (btn) btn.hidden = false; });
  addEventListener('appinstalled', () => { prompt = null; if (btn) btn.hidden = true; });
  // באייפון אין כפתור התקנה: שורה אחת בחלון המידע מסבירה איך
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone;
  const hint = document.getElementById('iosHint'); if (hint) hint.hidden = !ios;
  if (btn) btn.addEventListener('click', async () => {
    if (!prompt) return;
    btn.hidden = true; prompt.prompt();
    try { await prompt.userChoice; } catch (e) {}
    prompt = null;
  });
})();
</script>
