"""Chromium check of the live mic (client 2026-12-01): fake mic with a speech-like wav, the meter (MicAura data-level)
and the words while speaking — the recorder path (iPhone Chrome UA, no recogniser, demo dictate) and the recogniser
path (iPhone Safari UA, a scripted fake recogniser). Screenshots 390x844 @2x into OUT."""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:3111')
OUT = sys.argv[1]
WAV = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
UA_IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
UA_IOS_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
EGG = '/kakunin-5798f28713/play?day=2&at=egg'

NO_REC = """
try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch {}
Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
"""
# a recogniser that "hears" a sentence a few characters at a time (interim), then makes it final, then ends like iOS
FAKE_REC = """
(() => {
  const SENT = ['きょうは', 'きょうはうみに', 'きょうはうみにいって', 'きょうは海に行って、'];
  const SENT2 = ['たのしかった', '楽しかった。'];
  class R {
    constructor() { this.lang = ''; this.interimResults = false; this.continuous = false; this.onresult = null; this.onend = null; this.onerror = null; this.timers = []; window.__rec = this; }
    emit(list, i, fin) { this.onresult && this.onresult({ resultIndex: 0, results: [{ isFinal: fin, 0: { transcript: list[i] } }] }); }
    start() {
      const run = (window.__runs = (window.__runs || 0) + 1);
      const list = run === 1 ? SENT : SENT2;
      this.onspeechstart && setTimeout(() => this.onspeechstart(), 200);
      list.forEach((_, i) => this.timers.push(setTimeout(() => this.emit(list, i, i === list.length - 1), 500 + i * 650)));
      if (run === 1) this.timers.push(setTimeout(() => { this.onspeechend && this.onspeechend(); this.onend && this.onend(); }, 500 + list.length * 650 + 700));
    }
    stop() { this.timers.forEach(clearTimeout); setTimeout(() => this.onend && this.onend(), 30); }
    abort() { this.timers.forEach(clearTimeout); }
  }
  Object.defineProperty(window, 'webkitSpeechRecognition', { value: R, configurable: true });
  Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
})();
"""
SEED = """
(() => {
  if (localStorage.getItem('obolo.token')) return;
  const KEY = 'obolo.demo.v2';
  const s = JSON.parse(localStorage.getItem(KEY) || 'null') || { users: {}, sessions: {}, wallets: {}, buddy: {}, posts: [], quota: {}, pendingCodes: {} };
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  s.users[id] = { id, email: 'mic-test@example.com', handle: 'order_mic', displayName: 'ネオ', bio: '', country: 'JP', locale: 'ja', subscriptionStatus: 'demo',
    journeyDay: 9, journeyCompletedAt: null, neoForm: null, avatarUrl: null, bati: null, orderedAt: now, voices: { self: false, bati: false }, look: null,
    puniPic: null, butterfly: null, invitedByName: 'MIKIE', invitedByMessage: null, createdAt: now,
    consent: { version: '2026-11-27.1', at: now, media: true }, birthYear: 2000, mediaOk: true, story: {} };
  s.wallets[id] = { mana: 500, lastActivity: now, entries: [] };
  const token = 'tok' + id.replace(/-/g, '');
  s.sessions[token] = id;
  localStorage.setItem(KEY, JSON.stringify(s));
  localStorage.setItem('obolo.token', token);
  localStorage.setItem('obolo.consent', '2026-11-27.1');
  localStorage.setItem('obolo.consent.year', '2000');
  localStorage.setItem('obolo.mic.notice', '1');
})();
"""
results = []
def check(name, ok, detail=''):
    results.append(ok)
    print(('PASS ' if ok else 'FAIL ') + name + ('  — ' + str(detail) if detail else ''))

def state(page):
    return page.evaluate("""() => {
      const a = [...document.querySelectorAll('[data-testid=mic-aura],[data-testid=mic-ring]')].find(x => x.dataset.active === '1') || document.querySelector('[data-testid=mic-aura]');
      const w = document.querySelector('[data-testid=voice-text]');
      const i = document.querySelector('[data-testid=voice-interim]');
      return { level: a ? Number(a.dataset.level || 0) : -1, words: w ? w.innerText : '', interim: i ? i.innerText : '', dots: !!document.querySelector('[data-testid=voice-transcribing]'), body: document.body.innerText.includes('文字にしています') };
    }""")

def sample(page, secs, every=0.1):
    out = []
    t0 = time.time()
    while time.time() - t0 < secs:
        out.append(state(page))
        time.sleep(every)
    return out

def open_ctx(p, ua, init):
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={WAV}', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, user_agent=ua, permissions=['microphone'])
    ctx.add_init_script(SEED)
    ctx.add_init_script(init)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    return b, page, errs

def to_mic(page, path, sel):
    page.goto(BASE + path, wait_until='domcontentloaded', timeout=240000)
    for _ in range(80):
        if page.locator(sel).count():
            return True
        # tap through lines until the mic is there
        page.mouse.click(195, 300)
        time.sleep(0.8)
    return page.locator(sel).count() > 0

with sync_playwright() as p:
    # ── A. the recorder (iPhone Chrome, an in-app browser, a Safari with dictation off) ──
    b, page, errs = open_ctx(p, UA_IOS_CHROME, NO_REC)
    ok = to_mic(page, EGG, '[data-testid=voice-mic]')
    check('record: the egg answer (Moon water bowl) shows the steady mic', ok)
    page.screenshot(path=f'{OUT}/01-record-idle.png')
    box0 = page.locator('[data-testid=voice-mic]').bounding_box()
    page.click('[data-testid=voice-mic]')
    time.sleep(0.9)
    page.screenshot(path=f'{OUT}/02-record-listening-meter.png')
    s1 = sample(page, 2.6)
    page.screenshot(path=f'{OUT}/03-record-partial-words.png')
    lv = [x['level'] for x in s1]
    check('record: the light swells with the voice (level range)', max(lv) - min(lv) > 0.25, f'min {min(lv):.2f} max {max(lv):.2f}')
    check('record: words appear while speaking (a partial, before any stop)', any(x['interim'] or x['words'] for x in s1), next((x['interim'] or x['words'] for x in s1 if x['interim'] or x['words']), ''))
    s2 = sample(page, 3.0)
    page.screenshot(path=f'{OUT}/04-record-after-pause.png')
    check('record: the light settles in the pause', min(x['level'] for x in s2) < 0.15, f"min {min(x['level'] for x in s2):.2f}")
    check('record: a pause writes the words (final, not lighter)', any(x['words'] and not x['interim'] for x in s2), s2[-1])
    time.sleep(1.0)
    page.click('[data-testid=voice-mic]')
    t = time.time()
    dots = state(page)['dots']
    page.screenshot(path=f'{OUT}/05-record-tail-dots.png')
    end = None
    while time.time() - t < 6:
        st = page.evaluate("() => document.querySelector('[data-testid=voice-mic]')?.getAttribute('aria-label')")
        if st == '話してみよう':
            end = time.time() - t
            break
        time.sleep(0.05)
    page.screenshot(path=f'{OUT}/06-record-done.png')
    check('record: only small dots while the last piece is on its way (no 「文字にしています」)', not any(x['body'] for x in s1 + s2), f'dots seen: {dots}')
    check('record: the take is over soon after the stop', end is not None and end < 2.0, f'{end}')
    box1 = page.locator('[data-testid=voice-mic]').bounding_box()
    check('record: the mic never moved', abs(box0['y'] - box1['y']) < 0.5 and abs(box0['x'] - box1['x']) < 0.5, f'{box0} {box1}')
    check('record: no page errors', not errs, errs)
    b.close()

    # ── B. the recogniser (iPhone Safari) ──
    b, page, errs = open_ctx(p, UA_IOS_SAFARI, FAKE_REC)
    ok = to_mic(page, EGG, '[data-testid=voice-mic]')
    page.click('[data-testid=voice-mic]')
    s = sample(page, 1.6, 0.05)
    page.screenshot(path=f'{OUT}/07-speech-interim.png')
    s += sample(page, 2.4, 0.05)
    first_interim = next((i for i, x in enumerate(s) if x['interim']), None)
    check('speech: the not-final words show at once, lighter (voice-interim)', first_interim is not None, s[first_interim]['interim'] if first_interim is not None else s[-1])
    check('speech: the light follows the recogniser', max(x['level'] for x in s) > 0.5, max(x['level'] for x in s))
    page.screenshot(path=f'{OUT}/08-speech-final.png')
    check('speech: the final words are written (iOS-style end and restart kept them)', '海に行って' in s[-1]['words'] or '海に行って' in page.inner_text('body'), s[-1])
    time.sleep(2.0)
    page.click('[data-testid=voice-mic]')
    time.sleep(0.4)
    page.screenshot(path=f'{OUT}/09-speech-done.png')
    body = page.inner_text('body')
    check('speech: both runs’ words are in the field', '楽しかった' in body and '海に行って' in body, body[-200:])
    check('speech: no page errors', not errs, errs)
    b.close()

    # ── C. the talk composer (Moon, {bati}) on the recorder ──
    b, page, errs = open_ctx(p, UA_IOS_CHROME, NO_REC)
    ok = to_mic(page, '/moon', '[data-testid=talk-mic]')
    if ok:
        page.click('[data-testid=talk-mic]')
        time.sleep(3.0)
        page.screenshot(path=f'{OUT}/10-talk-listening.png')
        st = state(page)
        check('talk: words while speaking in the composer', bool(st['interim'] or st['words']), st)
        page.click('[data-testid=talk-mic]')
        time.sleep(1.5)
        page.screenshot(path=f'{OUT}/11-talk-done.png')
    else:
        check('talk: composer reachable', False)
    b.close()
print(json.dumps({'passed': sum(results), 'total': len(results)}))
sys.exit(0 if all(results) else 1)
