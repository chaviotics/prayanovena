#!/usr/bin/env python3
"""Build the novena library.

  python3 tools/build.py                 # builds site/ (library + every published novena)
  python3 tools/build.py --artifact SLUG # one self-contained HTML file (images inlined) in out/ (SLUG about: the About page; learn or learn/dogma-and-doctrine: a Learn the Faith page; 404: the wrong-address page)

Each novena lives in novenas/<slug>/ as novena.json plus img/<id>.jpg (portrait, 480x600)
and img/<id>_face.jpg (round avatar, 112x112) for every saint and litany image. Those JPGs stay the source (print and
link previews use them); the site serves WebP copies from site/img/ (see site_img).
"""
import base64, hashlib, html, json, os, re, shutil, sys

import datetime
import subprocess
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_URL = "https://prayanovena.com"
ICON_DIRS = [os.path.join(ROOT, "tools", "icons")]
BASE_ICONS = ["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "check", "calendar-check", "caret-down", "footprints", "hands-praying", "arrow-left", "arrow-right", "book-open", "paper-plane-tilt", "printer",
              "brand-messenger", "brand-whatsapp", "brand-viber", "brand-telegram", "brand-facebook", "envelope-simple", "chat-circle-text", "link-simple", "share-network", "arrow-square-out", "users"]   # the share sheet (users: the "Pray it with them" note)
NUMWORD = {1: "The Intercessor", 2: "The 2 Intercessors", 3: "The 3 Intercessors"}
PRAYERS = json.load(open(os.path.join(ROOT, "novenas", "prayers.json"), encoding="utf-8"))  # fixed prayers every novena shares (see its "_how")
MARIAN_MEMORARE = PRAYERS["memorare"]
TELL_APART = json.load(open(os.path.join(ROOT, "novenas", "tell_apart.json"), encoding="utf-8"))  # similar novenas told apart (see its "_how")
SEASONS = json.load(open(os.path.join(ROOT, "novenas", "seasons.json"), encoding="utf-8"))  # novenas tied to a time of year (see its "_how")
SEASON_JS = open(os.path.join(ROOT, "templates", "season.js"), encoding="utf-8").read().rstrip("\n")
RANK_JS = open(os.path.join(ROOT, "templates", "rank.js"), encoding="utf-8").read().rstrip("\n")  # which novenas a search finds, for the home page and search.js
SEARCH_WORDS = json.load(open(os.path.join(ROOT, "novenas", "search_words.json"), encoding="utf-8"))  # extra words search matches (see its "_how")


GOOGLE_FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
                '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
                '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500'
                '&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Crimson+Pro:ital,wght@1,400..600&display=swap" rel="stylesheet">')
PAGE_TIMEOUT_MS = 4000  # how long a page reloaded by hand waits for the network before showing the saved copy

# Library filters. Each novena.json names one "category"; a chip shows only when a published novena uses it.
CATEGORIES = [
    ("exams-school", "School & exams"),
    ("work-money", "Work & money"),
    ("healing", "Health & healing"),
    ("family", "Family"),
    ("love-friendship", "Love & friendship"),
    ("decisions-growth", "Wisdom & decisions"),
    ("spiritual-life", "Spiritual life"),
    ("travel", "Travel & abroad"),
    ("hard-times", "Hard times"),
    ("departed", "The departed"),
    ("seasons", "Seasons & feasts"),
]
# the blessing on the closing screen after Day 9 (Chav, Dec 5 2026), on every novena page. RSV-CE word for word, the same
# text check_verses.py passed in the unrequited-love novena (Day 9); " / " starts a new line as in a day's verse
CLOSING_BLESSING = {"ref": "Numbers 6:24–26", "text": "The LORD bless you and keep you: / The LORD make his face to shine upon you, and be gracious to you: / The LORD lift up his countenance upon you, and give you peace."}
START_HINT = "Begin on any day. Each day takes about 10 minutes."  # hero line before Day 1; "startHint" in novena.json overrides it
CHIPS_MIN = 4    # show the filter chips once this many novenas are published
# The search box's hint shows these one after another ("Try \u201cboard exam\u201d"), once, then rests on the plain hint;
# tapping the box offers SEARCH_SUGGEST (label, search, icon) and the saints with SAINT_PILLS_MIN+ novenas (at most
# SAINT_PILLS_MAX). build.py warns if a hint or suggestion finds no novena, so each always leads somewhere.
SEARCH_HINTS = ["board exam", "job search", "surgery", "heartbreak", "sick dog", "debt", "grief", "flight", "St. Jude"]
SEARCH_SUGGEST = [("Exam", "exam", "exam"), ("Money", "money", "hand-coins"), ("Sickness", "sick", "heartbeat"), ("Grief", "grief", "heart-break"),
                  ("Work", "work", "briefcase"), ("Lonely", "lonely", "users"), ("A big decision", "decision", "compass")]
SAINT_PILLS_MIN, SAINT_PILLS_MAX = 3, 7
SEARCH_MIN = 10  # show the search box once this many are published (chips are enough below that)
SAVED_KEY = "novenas-saved"  # the novenas someone saved on this device: a list of slugs, newest first (cleared with the rest on /privacy/)
# Save on a novena page's top bar (site only: the library is where saved novenas come first). One label, "Save this
# novena", with aria-pressed for the state; the visible word turns to "Saved" from 601px, where words show.
SAVE_BTN = ('<button class="iconbtn barsave" type="button" id="saveBtn" aria-pressed="false" aria-label="Save this novena" title="Save this novena">'
            '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-bookmark-simple"/></svg><span id="saveLabel" aria-hidden="true">Save</span></button>\n    ')


def saint_key(s):
    """a saint's address in the library (?saint=joseph): from the name, since ids are per novena ("john" is both
    John the Baptist and John of the Cross)"""
    import unicodedata
    t = unicodedata.normalize("NFKD", re.sub(r"^Sts?\. ", "", s["name"])).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


_SAINTS = None
def saint_novenas():
    """saint key -> the published novenas that ask their prayers, in library order"""
    global _SAINTS
    if _SAINTS is None:
        _SAINTS = {}
        for n in load_novenas():
            if n.get("status") == "published":
                for s in n["saints"]:
                    _SAINTS.setdefault(saint_key(s), []).append(n)
    return _SAINTS


def candle(cls="candle"):
    """the site's quiet mark: a lit candle (a day prayed, all 9 prayed, an empty search). Line art in the theme's wine
    and gold; the flame (and the small rays) can light up once, see .litmark.lit in templates/novena.html"""
    return ('<svg class="%s" viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">'
            '<path class="rays" style="stroke:var(--gold)" stroke-width="2" d="M14 18.5l3 1.5M50 18.5l-3 1.5M17 10l3 3M47 10l-3 3"/>'
            '<path class="flame" style="fill:var(--gold);stroke:var(--gold)" stroke-width="2" d="M32 7c4.6 5.4 6.2 9.6 4.4 13.2-1 2-2.6 3.1-4.4 3.1s-3.4-1.1-4.4-3.1C25.8 16.6 27.4 12.4 32 7z"/>'
            '<path style="stroke:var(--wine)" stroke-width="2.4" d="M32 23.3v4.2"/><rect style="stroke:var(--wine)" stroke-width="2.6" x="25" y="27.5" width="14" height="25" rx="2"/>'
            '<path style="stroke:var(--wine)" stroke-width="2.6" d="M18 56.5h28"/></svg>' % cls)


# the 9 arcs of the app icon's ring (site/favicon.svg), clockwise from the top
RING_ARCS = ["M35.05 7.19A25 25 0 0 1 45.62 11.03", "M50.28 14.95A25 25 0 0 1 55.91 24.69", "M56.97 30.69A25 25 0 0 1 55.01 41.77",
             "M51.97 47.05A25 25 0 0 1 43.35 54.28", "M37.62 56.36A25 25 0 0 1 26.38 56.36", "M20.65 54.28A25 25 0 0 1 12.03 47.05",
             "M8.99 41.77A25 25 0 0 1 7.03 30.69", "M8.09 24.69A25 25 0 0 1 13.72 14.95", "M18.38 11.03A25 25 0 0 1 28.95 7.19"]


def ring_candle(cls="ringmark"):
    """all 9 days prayed: the app icon's ring of 9 gold arcs around the lit candle. On the closing screen the arcs
    draw in one by one and then the flame lights (dialog.closing in templates/novena.html; the delays ride on each arc)"""
    arcs = "".join('<path class="seg" style="animation-delay:%.2fs" d="%s"/>' % (0.15 + i * 0.09, d) for i, d in enumerate(RING_ARCS))
    return ('<svg class="%s" viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round" stroke-linejoin="round">'
            '<g style="stroke:var(--gold)" stroke-width="3.4">%s</g><g transform="translate(12.8 14.2) scale(.6)">'
            '<path class="flame" style="fill:var(--gold);stroke:var(--gold)" stroke-width="2" d="M32 7c4.6 5.4 6.2 9.6 4.4 13.2-1 2-2.6 3.1-4.4 3.1s-3.4-1.1-4.4-3.1C25.8 16.6 27.4 12.4 32 7z"/>'
            '<path style="stroke:var(--wine)" stroke-width="3.6" d="M32 23.3v4.2"/><rect style="stroke:var(--wine)" stroke-width="3.8" x="25" y="27.5" width="14" height="25" rx="2"/></g></svg>' % (cls, arcs))

def local_fonts(up):
    """the site's own copies of the fonts (site/fonts), so pages look right offline"""
    return ('<link rel="preload" href="{0}fonts/eb-garamond.woff2" as="font" type="font/woff2" crossorigin>\n'
            '<link rel="preload" href="{0}fonts/cormorant-garamond.woff2" as="font" type="font/woff2" crossorigin>\n'
            '<link rel="stylesheet" href="{0}fonts/fonts.css?v=3">').format(up)


def home_fonts():
    """local_fonts for the home page, with fonts.css written into it: a first visit on a slow signal shows its words without
    waiting for that one small file"""
    css = read(os.path.join(ROOT, "site", "fonts", "fonts.css")).replace("url(", "url(fonts/")
    head, link = local_fonts("").rsplit("\n", 1)
    assert "fonts.css" in link, link
    return head + "\n<style>\n" + css + "</style>"


def drop_notes(t):
    """a page without the CSS and JS comments that fill whole lines: they stay in the template, phones don't download them"""
    return re.sub(r"^[ \t]*/\*(?:(?!\*/).)*\*/[ \t]*\n", "", t, flags=re.S | re.M)


# Cloudflare Web Analytics (Chav, 2026-11-26): cookieless page counts. The site is DNS-only at Cloudflare and served by
# Netlify, so the beacon is added by hand; netlify.toml's CSP allows its two hosts and the Privacy page says what it sees.
# "spa": false so the library's filter chips (they rewrite the address) don't count as extra page views. Empty = no beacon.
CF_ANALYTICS_TOKEN = "679f03b6bba14b3f9eec5d3d4714f4b8"


def analytics():
    """the Cloudflare Web Analytics beacon (site pages only). The service worker ignores other sites' requests, so it
    never caches or blocks it; a page opened offline simply isn't counted"""
    if not CF_ANALYTICS_TOKEN:
        return ""
    return ('\n<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" '
            'data-cf-beacon=\'{"token": "%s", "spa": false}\'></script>' % CF_ANALYTICS_TOKEN)


# Finished novenas (Chav, 2026-12-15): marking Day 1 and marking all 9 days each count once, anonymously; since Dec 2026 so
# do a round's 2nd to 8th marked day (day2..day8, to see where people stop) and opening the PDF (print). The novena page
# (tally() and sendCount() in templates/novena.html) opens /tally/<kind>/<slug>/ in a hidden frame; _redirects
# serves every such address from site/tally/index.html, whose beacon reports that path like any page view. Cloudflare
# keeps paths but not query strings, so the novena rides in the path. Never precached, and the service worker leaves it alone.
def tally_page():
    """site/tally/index.html: a near-empty page that only carries the beacon (no service worker, not for search)"""
    return ('<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">'
            '<title>Pray a Novena</title></head>\n<body><p>This address counts one novena begun, continued, finished or printed, '
            'with nothing about who. See <a href="/privacy/#counts">Privacy</a>.</p>%s\n</body></html>\n' % analytics())


def sw_register(up, count=True):
    """register the service worker, and say so once the library is saved on this device; then the analytics beacon (count)"""
    return ('<script>\nif ("serviceWorker" in navigator && window.isSecureContext){\n'
            '  try{ navigator.serviceWorker.register("%ssw.js").then(function(){ return navigator.serviceWorker.ready; })'
            '.then(function(){ var n = document.getElementById("offlineNote"); if (n) n.hidden = false; }).catch(function(){}); }catch(e){}\n}\n</script>') % up + (analytics() if count else "")


RSV_NOTICE = ("Scripture quotations are from The Catholic Edition of the Revised Standard Version of the Bible, copyright © 1965, 1966 "
              "National Council of the Churches of Christ in the United States of America. Used by permission. All rights reserved worldwide.")
CCC_NOTICE = "Catechism quotations are from the <i>Catechism of the Catholic Church</i>, 2nd edition, © Libreria Editrice Vaticana."
FOOT_NAV = [("index.html", "All novenas"), ("about/index.html", "About"), ("learn/index.html", "Learn"), ("privacy/index.html", "Privacy")]
# one footer for every page (styles in FOOTER_CSS): site links, the offline note, a can't-save warning (novena pages), credits, and a closing line
FOOTER_CSS = """
/* ---- site footer (shared by every page; built by tools/build.py) ---- */
.site-foot{margin-top:40px;border-top:1px solid var(--rule);text-align:center;color:var(--muted)}
.site-foot .wrap{padding-top:22px;padding-bottom:calc(56px + env(safe-area-inset-bottom))}
.foot-nav{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;column-gap:4px;margin:0 0 8px}
.foot-nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 9px;color:var(--wine);font-weight:600;font-size:calc(16px * var(--scale));text-underline-offset:3px}
.foot-nav a[aria-current="page"]{text-decoration:none;color:var(--muted)}
.foot-gift{font-size:calc(14.5px * var(--scale));line-height:1.5;color:var(--muted);margin:2px auto 18px}
.foot-gift a{display:inline-block;padding:6px 2px;color:var(--wine);text-underline-offset:3px}
.foot-gift svg{width:1.25em;height:1.25em;margin-right:.35em;vertical-align:-.22em;fill:currentColor;color:var(--gold)}
.fnote{font-size:calc(13.5px * var(--scale));line-height:1.5;color:var(--muted);max-width:62ch;margin:0 auto 10px}
.fnote a{color:inherit;text-underline-offset:2px}
.foot-move a{display:inline-block;padding:6px 2px;color:var(--wine)}
.fnote.warn{font-size:calc(15px * var(--scale));color:var(--ink)}
.fnote.credits{font-size:calc(13px * var(--scale))}
.amdg{display:flex;align-items:center;justify-content:center;gap:14px;margin:30px 0 0;font-family:var(--display);font-style:italic;font-weight:500;font-size:calc(20px * var(--scale));line-height:1.3;color:var(--wine)}
.amdg::before,.amdg::after{content:"";flex:none;width:32px;height:1px;background:var(--gold)}
/* ---- "Add to home screen" (one button for the footer, the FAQ and the offer under "Come back tomorrow"; built by tools/build.py) ---- */
[data-inst][hidden]{display:none}
.inst-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:8px 18px;border:1.5px solid var(--gold);border-radius:999px;background:var(--sheet);color:var(--wine);font:inherit;font-weight:600;font-size:calc(16px * min(var(--scale),1.15));line-height:1.2;text-decoration:none;cursor:pointer}
.inst-btn:hover{background:var(--wash)}
/* footer: "Add to home screen" and Share side by side; Share shortens to "Share" while the other shows (Chav, Dec 2) */
.foot-acts{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:4px 0 0}
.foot-acts:has(.foot-inst:not([hidden])) .fs-long{display:none}
.foot-inst button{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:6px 18px 6px 7px;border:1px solid var(--rule);border-radius:999px;background:var(--sheet);color:var(--wine);font:inherit;font-weight:600;font-size:calc(15.5px * min(var(--scale),1.15));line-height:1.2;cursor:pointer}
.foot-inst button:hover{background:var(--wash)}
.foot-share{display:inline-flex;align-items:center;gap:9px;min-height:44px;padding:6px 18px 6px 14px;border:1px solid var(--rule);border-radius:999px;background:var(--sheet);color:var(--wine);font:inherit;font-weight:600;font-size:calc(15.5px * min(var(--scale),1.15));line-height:1.2;cursor:pointer}
.foot-share:hover{background:var(--wash)}
.foot-share .i{width:18px;height:18px;color:var(--gold)}
.fs-note{margin:4px 0 6px;min-height:1.4em;font-size:calc(14px * var(--scale));color:var(--muted);word-break:break-all}
.foot-inst img,.inst-offer img{display:block;border-radius:22%;box-shadow:0 0 0 1px var(--rule)}
.foot-inst img{width:30px;height:30px}
.inst-offer{display:flex;gap:14px;align-items:flex-start;margin:14px 0 0;padding:14px 16px;border:1px solid var(--rule);border-radius:12px;background:var(--wash);text-align:left}
.inst-offer img{flex:none;width:46px;height:46px}
.io-t{margin:0;font-weight:600;color:var(--ink);font-size:calc(17px * var(--scale));line-height:1.3}
.io-s{margin:2px 0 0;color:var(--muted);font-size:calc(15.5px * var(--scale));line-height:1.4}
.io-btns{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin-top:10px}
.io-later{min-height:44px;padding:0 6px;border:0;background:none;color:var(--muted);font:inherit;font-size:calc(15.5px * min(var(--scale),1.15));text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.io-later:hover{color:var(--ink)}
dialog.isheet{border:0;margin:auto auto 0;width:100%;max-width:460px;max-height:92vh;overflow:auto;padding:22px 18px calc(16px + env(safe-area-inset-bottom));background:var(--paper);color:var(--ink);border-radius:20px 20px 0 0;box-shadow:0 -10px 30px rgb(0 0 0 / .18);text-align:left}
dialog.isheet[open]{animation:isUp .22s ease-out}
@keyframes isUp{from{transform:translateY(24px);opacity:.4}to{transform:none;opacity:1}}
dialog.isheet::backdrop{background:rgb(8 10 16 / .5)}
.isheet .is-icon{display:block;width:56px;height:56px;margin:0 auto;border-radius:22%;box-shadow:0 0 0 1px var(--rule)}
.isheet h2:focus{outline:none}
.isheet h2{margin:12px 0 0;text-align:center;font-family:var(--display);font-weight:700;color:var(--wine);font-size:calc(22px * min(var(--scale),1.15));line-height:1.2}
.isheet .is-sub{margin:4px auto 0;max-width:34ch;text-align:center;color:var(--muted);font-size:calc(15px * min(var(--scale),1.15));line-height:1.4;text-wrap:balance}
.is-steps{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:12px}
.is-steps li{display:flex;gap:12px;align-items:flex-start;font-size:calc(16.5px * min(var(--scale),1.15));line-height:1.45}
.is-steps .is-n{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--wash);color:var(--gold-text);font-weight:700;font-size:15px;box-shadow:0 0 0 1px var(--rule) inset}
.is-steps b{color:var(--ink);font-weight:600}
.is-key{display:inline-grid;place-items:center;vertical-align:-6px;width:26px;height:26px;margin:0 2px;border-radius:7px;background:var(--sheet);color:#0A7CFF;box-shadow:0 0 0 1px var(--rule-strong) inset}
.is-key svg{width:17px;height:17px;fill:currentColor}
.is-nw{white-space:nowrap}
.isheet .is-open{display:flex;width:100%;min-height:50px;margin:18px 0 0;border-color:var(--cta,var(--wine));background:var(--cta,var(--wine));color:var(--on-cta,var(--paper))}
.isheet .is-open:hover{background:var(--cta,var(--wine));filter:brightness(1.1)}
.isheet .is-open svg{width:20px;height:20px;fill:currentColor}
.isheet .is-open[hidden],.isheet .is-note[hidden]{display:none}
.isheet .is-note{margin:16px 0 0;padding:10px 12px;border-radius:12px;background:var(--wash);font-size:calc(14.5px * min(var(--scale),1.15));line-height:1.45}
.isheet .is-done{display:block;width:100%;min-height:48px;margin:18px 0 0;border:1px solid var(--rule-strong);border-radius:999px;background:var(--sheet);color:var(--ink);font:inherit;font-size:calc(16px * min(var(--scale),1.15));cursor:pointer}
@media (min-width:601px){dialog.isheet{margin:auto;border-radius:20px;padding-bottom:18px}}
@media (prefers-reduced-motion:reduce){dialog.isheet[open]{animation:none}}
/* the bar at the bottom of phone pages (templates/install.js says when): docked edge to edge like the phone's own banners,
   X first and Add last (the order iPhone app banners use), so nothing peeks out under it */
.ibar{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;align-items:center;gap:10px;padding:8px max(14px,calc((100% - 560px) / 2)) calc(8px + env(safe-area-inset-bottom)) max(4px,calc((100% - 580px) / 2));border-top:1px solid var(--rule);background:var(--sheet);color:var(--ink);box-shadow:0 -6px 18px rgb(0 0 0 / .08);animation:ibUp .3s cubic-bezier(.2,.8,.2,1)}
.ibar[hidden],.ibar-space[hidden]{display:none}
.ibar.out{transform:translateY(100%);transition:transform .25s ease-in}
@keyframes ibUp{from{transform:translateY(100%)}to{transform:none}}
.ibar img{flex:none;width:40px;height:40px;border-radius:22%;box-shadow:0 0 0 1px var(--rule)}
.ib-txt{flex:1;min-width:0;margin:0;line-height:1.25}
.ib-t{display:block;font-weight:600;font-size:calc(16px * min(var(--scale),1.15))}
.ib-s{display:block;margin-top:2px;color:var(--muted);font-size:calc(14.5px * min(var(--scale),1.15))}
.ibar .inst-btn{flex:none;padding:8px 20px}
@media (max-width:359px){.ib-s{display:none}}
.ib-x{flex:none;display:grid;place-items:center;width:40px;height:44px;margin-right:-4px;padding:0;border:0;border-radius:50%;background:none;color:var(--muted);cursor:pointer}
.ib-x:hover{color:var(--ink)}
.ib-x svg{width:16px;height:16px;fill:currentColor}
@media (prefers-reduced-motion:reduce){.ibar{animation:none}.ibar.out{transition:none}}
@media print{.foot-acts,.fs-note,.inst-offer,dialog.isheet,.ibar,.ibar-space{display:none}}
"""


def site_footer(up, current=None, credits=(), store_id=False, scripture=True, install=False):
    """the footer every page shares. up: path to the site root; current: this page's FOOT_NAV href; credits: notes (HTML);
    install: the "Add to home screen" button, its guide and script (site pages only)
    The gift line sits under Share, after everything else, so the site never opens with an ask (Chav, Dec 4 2026)."""
    links = []
    for href, label in FOOT_NAV:
        cur = ' aria-current="page"' if href == current else ""
        links.append('<a href="%s%s"%s>%s</a>' % (up, href, cur, label))
    notes = "".join('\n    <p class="fnote credits">%s</p>' % c for c in credits)
    # "Add to home screen" (shown by templates/install.js only where this browser can add the site) beside Share: the site,
    # through the phone's share sheet or a copied link, mostly for people who opened it from their home screen (site pages only)
    share = ('    <div class="foot-acts"><span class="foot-inst" data-inst hidden><button type="button" data-install><img src="%sicon-192.png" alt="" width="30" height="30">'
             '<span data-inst-label>Add to home screen</span></button></span>'
             '<button type="button" class="foot-share" id="footShare" aria-label="Share Pray a Novena"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-paper-plane-tilt"/></svg>'
             '<span>Share<span class="fs-long"> Pray a Novena</span></span></button></div>\n'
             '    <p class="fs-note" id="footShareNote" role="status"></p>\n'
             '<script>\n(function(){\n  var b = document.getElementById("footShare"), n = document.getElementById("footShareNote"), t = null;\n'
             '  var S = {title: "Pray a Novena", text: "Catholic novenas for every intention", url: %s};\n'
             '  function say(m){ n.textContent = m; clearTimeout(t); t = setTimeout(function(){ n.textContent = ""; }, 3000); }\n'
             '  b.addEventListener("click", function(){\n'
             '    if (navigator.share){ navigator.share(S).catch(function(){}); return; }\n'
             '    var p = navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(S.url) : Promise.reject();\n'
             '    p.then(function(){ say("Link copied"); }, function(){ say(S.url); });\n'
             '  });\n})();\n</script>\n' % (up, json.dumps(SITE_URL + "/"))) if install else ""
    if install and current != "support/index.html":
        share += '    <p class="foot-gift">Every novena is free. <a href="%ssupport/index.html"><svg aria-hidden="true" focusable="false"><use href="#i-hand-heart"/></svg>Ways to support this site</a></p>\n' % up
    # under "Saved on this device", because that line is what raises the question (Chav, Dec 25 2026)
    move = ('\n    <p class="fnote foot-move">Changing devices? <a href="%smove/index.html">Move your novena progress</a></p>' % up
            if install and current != "move/index.html" else "")
    return ('<footer class="site-foot">\n  <div class="wrap">\n'
            '    <nav class="foot-nav" aria-label="Site">%s</nav>\n'
            '%s%s'
            '    <p class="fnote" id="offlineNote" hidden>Saved on this device, so it opens even without signal.</p>%s\n'
            '%s'
            '    <p class="amdg">To God be the glory</p>\n'
            '  </div>\n</footer>%s') % (''.join(links), share, '    <p class="fnote warn" id="storeFoot" hidden></p>\n' if store_id else "", move + notes,
                                       '    <p class="fnote credits">%s</p>\n' % RSV_NOTICE if scripture else "", install_kit(up) if install else "")


# the offer under "Come back tomorrow" on a novena page (shown by templates/install.js once the browser can add the site)
INSTALL_OFFER = ('<div class="inst-offer" id="instOffer" data-inst="offer" hidden><img src="../icon-192.png" alt="" width="46" height="46">'
                 '<div><p class="io-t" data-inst-title>Keep it on your home screen</p>'
                 '<p class="io-s" data-inst-sub>Tomorrow’s prayer will be one tap away, even without signal.</p>'
                 '<div class="io-btns"><button class="inst-btn" type="button" data-install><span data-inst-label>Add to home screen</span></button>'
                 '<button class="io-later" type="button" id="instLater">Not now</button></div></div></div>')
INSTALL_ICONS = ["export", "plus-square", "dots-three", "dots-three-vertical", "list", "arrow-square-out", "x", "hand-heart"]   # the guide's step icons, the bar's X and the footer's gift line (add to every page's sprite)


def install_kit(up):
    """the guide sheet and the script behind every [data-install] button: the browser's own install box where it offers one
    (Chrome, Edge, Samsung Internet), otherwise short steps (iPhone and iPad, Mac Safari, in-app browsers like Messenger)"""
    return ('\n<dialog class="isheet" id="instSheet" aria-labelledby="instTitle">\n'
            '  <img class="is-icon" src="%sicon-192.png" alt="" width="56" height="56">\n'
            '  <h2 id="instTitle" tabindex="-1" autofocus>Add to your home screen</h2>\n'
            '  <p class="is-sub" id="instSub"></p>\n'
            '  <ol class="is-steps" id="instSteps"></ol>\n'
            '  <a class="inst-btn is-open" id="instOpen" hidden><svg aria-hidden="true" focusable="false"><use href="#i-arrow-square-out"/></svg>Open in Chrome</a>\n'
            '  <p class="is-note" id="instNote" hidden></p>\n'
            '  <button class="is-done" type="button" id="instDone">Got it</button>\n'
            '</dialog>\n'
            # the bar at the bottom of phone pages, from the second visit (when and where: templates/install.js)
            '<div class="ibar-space" id="ibarSpace" hidden></div>\n'
            '<aside class="ibar" id="ibar" aria-label="Add to home screen" hidden>'
            '<button class="ib-x" type="button" id="ibarX" aria-label="Not now"><svg aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button>'
            '<img src="%sicon-192.png" alt="" width="40" height="40">'
            '<p class="ib-txt"><span class="ib-t">Pray a Novena, one tap away</span><span class="ib-s">Add it to your home screen.</span></p>'
            '<button class="inst-btn" type="button" data-install>Add</button></aside>\n'
            '<script>\n%s</script>') % (up, up, read(os.path.join(ROOT, "templates", "install.js")))


# Saint portraits and faces on the site: WebP copies in site/img/, portraits 300 px wide (shown at 92x115 css px, so sharp
# at 3x), faces as they are (112 px). Named <name>-<hash>.webp from the source bytes and these settings, so a saint shared by
# several novenas is one file, a changed picture gets a new name, and a file already in site/img/ is never redone.
PORTRAIT_W, IMG_Q = 300, 80
SITE_IMGS = {}   # "img/<name>-<hash>.webp" -> source JPG, filled while pages are built, written by write_site_imgs()


def site_img(slug, name):
    """path under site/ of novenas/<slug>/img/<name>.jpg as the site serves it (see PORTRAIT_W)"""
    src = os.path.join(ROOT, "novenas", slug, "img", name + ".jpg")
    with open(src, "rb") as f:
        h = hashlib.sha256(f.read() + ("%d %d" % (PORTRAIT_W, IMG_Q)).encode()).hexdigest()[:10]
    rel = "img/%s-%s.webp" % (name, h)
    SITE_IMGS[rel] = src
    return rel


def write_site_imgs(site):
    """make the WebP copies the pages point at, and drop ones no page uses any more"""
    from PIL import Image
    d = os.path.join(site, "img")
    os.makedirs(d, exist_ok=True)
    made = 0
    for rel, src in sorted(SITE_IMGS.items()):
        out = os.path.join(site, rel)
        if os.path.exists(out):
            continue
        im = Image.open(src).convert("RGB")
        if im.width > PORTRAIT_W:
            im = im.resize((PORTRAIT_W, round(im.height * PORTRAIT_W / im.width)), Image.LANCZOS)
        im.save(out, "WEBP", quality=IMG_Q, method=6)
        made += 1
    keep = set(os.path.basename(r) for r in SITE_IMGS)
    for f in os.listdir(d):
        if f not in keep:
            os.remove(os.path.join(d, f))
    print("built img/: %d saint pictures (%d new)" % (len(keep), made))


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def esc(t):
    return html.escape(t, quote=True)


def icon_symbol(name):
    if name == "logo":   # the 9 days mark, same source as the favicon; cross takes currentColor, ring the theme gold
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from app_icons import ring, cross
        return ('<symbol id="i-logo" viewBox="0 0 64 64"><path fill="none" style="stroke:var(--gold,#94702A)" stroke-width="4" '
                'stroke-linecap="round" d="%s"/><path d="%s"/></symbol>' % (ring(), cross()))
    for d in ICON_DIRS:
        p = os.path.join(d, name + ".svg")
        if os.path.exists(p):
            svg = read(p)
            body = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1).strip()
            vb = re.search(r'<svg[^>]*viewBox="([^"]+)"', svg)   # Phosphor icons are 256 wide, the brand-* logos (Simple Icons, CC0) 24
            return '<symbol id="i-%s" viewBox="%s">%s</symbol>' % (name, vb.group(1) if vb else "0 0 256 256", body)
    raise SystemExit("icon not found: " + name)


def sprite(names):
    seen, out = set(), []
    for n in names:
        if n not in seen:
            seen.add(n); out.append(icon_symbol(n))
    return '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">' + "".join(out) + "</svg>"


def load_novenas():
    out = []
    base = os.path.join(ROOT, "novenas")
    for slug in sorted(os.listdir(base)):
        p = os.path.join(base, slug, "novena.json")
        if os.path.exists(p):
            n = json.loads(read(p))
            assert n["slug"] == slug, (slug, n["slug"])
            validate(n)
            out.append(n)
    out.sort(key=lambda n: n.get("order", 99))
    return out


def validate(n):
    req = ["slug", "storageKey", "category", "title", "barTitle", "barShort", "kicker", "card", "description", "epigraph",
           "closingVerse", "saints", "litany", "openingPrayer", "closingPrayer", "memorare", "tips", "icons", "credits", "days"]
    miss = [k for k in req if k not in n]
    assert not miss, (n.get("slug"), "missing", miss)
    assert n["category"] in dict(CATEGORIES), (n["slug"], "unknown category", n["category"])
    assert len(n["days"]) == 9 and len(n["icons"]) == 9, n["slug"]
    assert 1 <= len(n["saints"]) <= 3, n["slug"]
    for d in n["days"]:
        for k in ("title", "ref", "verse", "refl", "more", "prayer", "step"):
            assert d.get(k), (n["slug"], d.get("title"), k)
        assert "--" not in d["ref"] and "-" not in d["ref"].split(" ")[-1], ("use an en dash in refs", d["ref"])
    imgdir = os.path.join(ROOT, "novenas", n["slug"], "img")
    for s in n["saints"]:
        for f in (s["id"] + ".jpg", s["id"] + "_face.jpg"):
            assert os.path.exists(os.path.join(imgdir, f)), (n["slug"], "missing image", f)
    for l in n["litany"]:
        if l.get("img"):
            assert os.path.exists(os.path.join(imgdir, l["img"] + "_face.jpg")), (n["slug"], "missing face", l["img"])
    a = art_data(n["slug"])
    if a:
        check_art(n["slug"], a)


def art_data(slug):
    """novenas/<slug>/art.json: the day pictures (app only; see tools/art.py), or None"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from art import load
    return load(slug)


def check_art(slug, a):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from art import check
    return check(slug, a)


EXPAND = '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrows-out-simple"/></svg>'

# the painting viewer: day pictures on novena pages, paintings on About. Zoom (pinch, double-tap, the + button) is in
# templates/viewer.js; the hint's words are set there too, by device.
VIEWER_CSS = """/* a lightbox (Chav, Dec 19 2026): the whole screen, the page dimmed and blurred behind it; the dark around the picture
   closes it. Always dark, like a museum wall. Words under the picture on tall screens, beside it on wide ones. */
html.viewing{overflow:hidden}
dialog.viewer{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;color:#ECE6DA;overflow:hidden;--d:0}
dialog.viewer::backdrop{background:rgb(6 8 12 / calc(.86 * (1 - var(--d,0))));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.vbox{position:absolute;inset:0;display:grid;grid-template-rows:minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
/* the stage is all the room the picture has; only it takes pinch, drag and swipe (templates/viewer.js) */
.vstage{position:relative;overflow:hidden;touch-action:none;display:flex;align-items:center;justify-content:center;padding:14px;cursor:pointer}
.vstage img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;flex:none;transform-origin:50% 50%;cursor:zoom-in;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.vstage.zoomed img{cursor:grab}
.vstage.dragging img{cursor:grabbing}
.vx,.vzoom{position:absolute;z-index:2;border:1px solid rgb(255 255 255 / .22);border-radius:999px;background:rgb(10 13 20 / .62);transition:opacity .2s,visibility .2s}
.vx{top:calc(10px + env(safe-area-inset-top));right:calc(10px + env(safe-area-inset-right));width:44px;height:44px;display:grid;place-items:center;padding:0;color:#fff;cursor:pointer}
.vzoom{right:10px;bottom:10px;display:flex;flex-direction:column;overflow:hidden}
.vzoom button{width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;background:none;color:#EBCF95;cursor:pointer}
.vzoom button+button{border-top:1px solid rgb(255 255 255 / .18)}
.vzoom button:disabled{color:rgb(255 255 255 / .3);cursor:default}
.vx:focus-visible,.vzoom button:focus-visible{outline:2px solid #EBCF95;outline-offset:-3px}
@media (hover:hover){.vx:hover,.vzoom button:not(:disabled):hover{background:rgb(255 255 255 / .1)}}
.vx .i,.vzoom .i{font-size:20px}
.vhint{position:absolute;left:50%;top:14px;transform:translateX(-50%);width:max-content;max-width:calc(100% - 128px);margin:0;padding:6px 14px;border-radius:999px;background:rgb(20 16 14 / .74);color:#fff;font-size:14.5px;line-height:1.3;text-align:center;pointer-events:none;opacity:0;transition:opacity .5s;z-index:2}
.vhint.on{opacity:1}
.vtext{max-height:40vh;max-height:40dvh;overflow:auto;padding:12px 18px calc(16px + env(safe-area-inset-bottom))}
.viewer .vlook{margin:0 0 8px;color:#EBCF95;font-style:italic;font-size:calc(17px * var(--scale));line-height:1.5}
.viewer .vcap{margin:0;font-size:calc(15.5px * min(var(--scale),1.15));line-height:1.4;color:#A7B0C2}
.viewer .vcap cite{color:#ECE6DA}
/* one tap on the picture hides the words and buttons, for the picture alone */
.vbox.bare .vtext{display:none}
.vbox.bare .vx,.vbox.bare .vzoom{opacity:0;visibility:hidden;pointer-events:none}
/* wide screens (computers, tablets and phones held sideways): the words beside the picture, centred */
@media (min-width:640px) and (min-aspect-ratio:1/1){
  .vbox{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr) clamp(260px,28vw,360px)}
  .vbox.bare{grid-template-columns:minmax(0,1fr)}
  .vstage{padding:36px}
  .vzoom{bottom:calc(10px + env(safe-area-inset-bottom))}
  .vtext{max-height:none;display:flex;flex-direction:column;padding:72px 24px calc(72px + env(safe-area-inset-bottom)) 8px}
  .vtext::before,.vtext::after{content:"";flex:1 0 0}   /* centred, with or without a "Look again" line; long words scroll from the top */
}
@media (prefers-reduced-motion:reduce){.vhint,.vx,.vzoom{transition:none}}"""
VIEWER_ICONS = ["plus", "minus", "x"]


def viewer_dialog(look):
    """the viewer's markup and script; look: room for a novena day's "Look again" line above the caption"""
    return ('<dialog class="viewer" id="viewer" aria-labelledby="vCap"><div class="vbox"><div class="vstage"><img id="vImg" alt="" draggable="false">'
            '<p class="vhint" aria-hidden="true"></p><div class="vzoom" role="group" aria-label="Zoom">'
            '<button type="button" class="vin" aria-label="Zoom in" title="Zoom in"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-plus"/></svg></button>'
            '<button type="button" class="vout" aria-label="Zoom out" title="Zoom out" disabled><svg class="i" aria-hidden="true" focusable="false"><use href="#i-minus"/></svg></button></div></div>'
            '<div class="vtext">' + ('<p class="vlook" id="vLook" hidden></p>' if look else '') + '<p class="vcap" id="vCap"></p></div>'
            '<button class="vx" type="button" id="vClose" aria-label="Close" title="Close"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button></div></dialog>\n'
            '<script>\n%s</script>\n' % read(os.path.join(ROOT, "templates", "viewer.js")))


def art_parts(n, mode):
    """the day picture's figure, the "Look again" callout, the viewer and the data the page script reads"""
    a = art_data(n["slug"])
    if not a:
        return {"ART": "[]", "ART_FIGURE": "", "ART_LOOK": "", "ART_VIEWER": "", "HOW_PICTURE": ""}
    d = os.path.join(ROOT, "novenas", n["slug"], "art")

    def src(f):
        if mode == "artifact":
            with open(os.path.join(d, f), "rb") as fh:
                return "data:image/webp;base64," + base64.b64encode(fh.read()).decode()
        return "art/" + f

    data = []
    for i, x in enumerate(a["days"], 1):
        if not x:
            data.append(None); continue
        cap = "%s, <cite>%s</cite>%s%s" % (esc(x["artist"]), esc(x["title"]), " (%s)" % esc(x["passage"]) if x.get("passage") else "",
                                           ", " + esc(x["year"]) if x.get("year") else "")
        data.append({"d": src("day%d.webp" % i), "f": src("day%d_full.webp" % i), "alt": x["alt"], "look": x["look"], "cap": cap,
                     "info": cap + (". " + esc(x["place"]) if x.get("place") else "") + "."})
    figure = ('        <figure class="art" id="dArt" hidden><div class="art-frame"><img class="art-img" id="dArtImg" alt="" width="720" height="540">'
              '<button class="art-btn" id="dArtBtn" type="button" aria-label="See the whole picture">%s</button></div>'
              '<figcaption class="art-cap" id="dArtCap"></figcaption></figure>\n' % EXPAND)
    look = ('        <div class="lookagain" id="dLook" hidden><p class="rubric" id="dLookText"></p>'
            '<button class="lookbtn" id="dLookBtn" type="button">%s<span>See the whole picture</span></button></div>\n' % EXPAND)
    viewer = viewer_dialog(look=True)
    how = " If the day has a picture, take a moment to look at it; it is there to help you see the passage."
    return {"ART": json.dumps(data, ensure_ascii=False).replace("</script", "<\\/script"), "ART_FIGURE": figure, "ART_LOOK": look,
            "ART_VIEWER": viewer, "HOW_PICTURE": how}


def web_path(n):
    """a novena's place on the site: <slug>, or preview/<slug> while it is on hold (status "held"): made, but waiting for a
    reader ("heldFor"), so it is in no list, search or sitemap and only its link opens it (Chav, 2026-12-25)"""
    return ("preview/" if n.get("status") == "held" else "") + n["slug"]


def phone_links(t):
    """the site's words with each Philippine mobile number ("0917-899-8727") as a link a phone can call, kept on one line.
    Done here, not in novena.json, so the print stays plain and no PDF goes stale"""
    return re.sub(r"(?<![\d+-])0(9\d\d)-(\d{3})-(\d{4})(?![\d-])", r'<a class="tel" href="tel:+63\1\2\3">\g<0></a>', t)


# shown with the results when a search may mean someone is in danger (needsHelp in templates/rank.js); the words of the
# question box in anxiety and grieving
HELP_NOW = phone_links('If you might harm yourself, please don\u2019t wait. Tell someone now, or call a crisis helpline. In the Philippines: 0917-899-8727 '
                       '(NCMH, any time). Elsewhere: <a href="https://findahelpline.com" rel="noopener noreferrer" target="_blank">findahelpline.com</a>.')
HOW_TIPS = re.compile("Praying |If you are praying|How to pray|Naming your|Short on time|Alone or|Together, alone|If (the date|your event) comes")   # tips that stay under How to Pray
HELP_TIP = re.compile(r"helpline|hotline|emergency", re.I)
URGENT_NOTE = re.compile(r"helpline|emergency|official warnings")   # see "heroNote" in page()


def tell_apart(n, mode):
    """for a novena easily mixed up with another (novenas/tell_apart.json): who it is for, then each other novena as a small
    card (its library picture, the question that sends a reader there, its title), so it reads as a different novena and not
    as a step on this page (Dec 2026). After the today card on phones and tablets, under the title on desktop."""
    t = TELL_APART.get(n["slug"])
    if not t:
        return ""
    assert t["for"].startswith("For "), (n["slug"], "tell_apart: a 'for' line starts with 'For '")
    alts = []
    for a in t["see"]:
        other = json.loads(read(os.path.join(ROOT, "novenas", a["slug"], "novena.json")))
        back = any(b["slug"] == n["slug"] for b in TELL_APART.get(a["slug"], {}).get("see", []))
        assert back or a.get("oneWay"), (n["slug"], "tell_apart: link both ways", a["slug"])
        if other.get("status") != "published":  # on hold: its card comes back when it does
            continue
        href = ("../%s/index.html" if mode == "site" else SITE_URL + "/%s/") % a["slug"]
        card = os.path.join(ROOT, "novenas", a["slug"], "art", "card.webp")
        pic = ""
        if os.path.exists(card):
            if mode == "artifact":
                with open(card, "rb") as f:
                    csrc = "data:image/webp;base64," + base64.b64encode(f.read()).decode()
            else:
                csrc = "../%s/art/card.webp" % a["slug"]  # the library card's picture, so usually already cached
            pic = '<img src="%s" alt="" width="60" height="60" decoding="async">' % csrc
        # the space between the two spans keeps the link's spoken name "question? Novena for ..." apart
        alts.append('<a class="fit-alt" href="%s">%s<span class="fit-txt"><span class="fit-ask">%s</span> <span class="fit-name">%s</span></span>'
                    '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow-right"/></svg></a>'
                    % (href, pic, esc(a["ask"]), esc(other["title"])))
    if not alts:
        return ""
    head = "Another novena may fit better" if len(alts) == 1 else "Other novenas may fit better"
    return ('  <div class="fit" id="fit"><p class="fit-for">This novena is f%s</p><p class="fit-h">%s</p>%s</div>'
            % (esc(t["for"][1:]), head, "".join(alts)))


def scripture(t):
    """escape, and show the divine name LORD in small caps as the RSV prints it"""
    return esc(t).replace("LORD", '<span class="sc">Lord</span>')


def saint_line(saints):
    # each name (and the "&" before the last) stays on one line; the line breaks only between names
    names = [esc(s["name"]) for s in saints]
    if len(names) > 1:
        names[-1] = "&amp; " + names[-1]
    names = ['<span class="nb">%s</span>' % x for x in names]
    if len(names) <= 2:
        return " ".join(names)
    return ", ".join(names[:-1]) + " " + names[-1]


def page(n, mode):
    """mode 'site' -> image files next to the page; mode 'artifact' -> inlined images, no library links."""
    slug = n["slug"]
    imgdir = os.path.join(ROOT, "novenas", slug, "img")

    def src(name):
        if mode == "artifact":
            with open(os.path.join(imgdir, name + ".jpg"), "rb") as f:
                return "data:image/jpeg;base64," + base64.b64encode(f.read()).decode()
        return "../" + site_img(slug, name)

    faces = "".join('<img src="%s" alt="">' % src(s["id"] + "_face") for s in n["saints"])
    # the cover: the library card's painting across the top of the page, the saints' faces on its lower edge (app only)
    card = os.path.join(ROOT, "novenas", slug, "art", "card.webp")
    a = art_data(slug)
    if a and a.get("card") and os.path.exists(card):
        if mode == "artifact":
            with open(card, "rb") as f:
                csrc = "data:image/webp;base64," + base64.b64encode(f.read()).decode()
        else:
            csrc = "art/card.webp"  # the same file as the library card, so it is usually already cached
        cover = ('    <div class="cover" aria-hidden="true"><img class="cover-img" src="%s" alt="" width="720" height="360" fetchpriority="high"%s>'
                 '<div class="faces">%s</div></div>\n' % (csrc, strip_style(a["card"]), faces))
    else:
        cover = ""
    faces_row = '    <div class="faces" aria-hidden="true">%s</div>\n' % faces  # hidden while the cover shows
    litany = "\n".join(
        '          <p>%s%s, <span class="resp">%s</span></p>' % (
            ('<img class="av" src="%s" alt="">' % src(l["img"] + "_face")) if l.get("img") else
            '<span class="av av-none" aria-hidden="true"><svg class="i" focusable="false"><use href="#i-cross"/></svg></span>', esc(l["text"]),
            esc(l.get("resp", "pray for us.")))  # "resp": only for a line addressed to the Lord ("have mercy on us.")
        for l in n["litany"])
    def also(s):
        # a saint who prays in other novenas too: one quiet link to the library showing just theirs (in the guide, never in the day's prayer)
        k = len([x for x in saint_novenas().get(saint_key(s), []) if x["slug"] != slug])
        if not k or n.get("status") != "published":
            return ""
        home = SITE_URL + "/" if mode == "artifact" else "../"
        return ('<a class="also" href="%s?saint=%s">Also in %s<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow-right"/></svg></a>'
                % (home, saint_key(s), "1 other novena" if k == 1 else "%d other novenas" % k))
    saints = "\n".join(
        '      <article class="saint"><img class="portrait" src="%s" alt="%s" width="92" height="115"><div><h3>%s</h3>'
        '<p class="meta">%s · %s</p><p class="pat">%s</p><p>%s</p>%s</div></article>' % (
            src(s["id"]), esc(s["alt"]), esc(s["name"]), esc(s["dates"]), esc(s["feast"]), esc(s["patron"]), esc(s["bio"]), also(s))
        for s in n["saints"])
    # "heroNote": {"q": a question a reader may have before Day 1, "a": its short answer (HTML)}, or a list of up to 2
    # such questions; app only, never print. It sits under the today card with "who it's for", except one that gives a
    # helpline or an emergency step (URGENT_NOTE): that stays above "Pray Day 1", where someone in danger sees it first
    hn = n.get("heroNote") or []
    def whole_end(q):   # the line fills up, but a question never ends on a scrap like "Day 9?": its last words (12+ letters) stay together
        w = q.split(" ")
        k = next((i for i in range(1, len(w)) if len(" ".join(w[-i:])) >= 12), 1)
        return " ".join(w[:-k] + ["\u00a0".join(w[-k:])])
    def note_html(urgent):
        return "".join('    <details class="heronote"><summary>%s <svg class="i" aria-hidden="true" focusable="false"><use href="#i-caret-down"/></svg></summary>'
                       '<p>%s</p></details>\n' % (esc(whole_end(h["q"])), phone_links(h["a"]))
                       for h in ([hn] if isinstance(hn, dict) else hn) if bool(URGENT_NOTE.search(h["a"])) == urgent)
    hero_note, before = note_html(True), note_html(False) + tell_apart(n, mode)
    if hero_note or before:
        before = '\n  <div class="before" id="before">\n%s\n  </div>' % before.strip("\n")
    held = ('    <p class="held"><b>Preview.</b> This novena is on hold until %s can read it. If you are already praying it, you can go on.</p>\n'
            % esc(n["heldFor"])) if n.get("status") == "held" else ""
    # tips on praying itself go under How to Pray; the rest (sacraments, care, helplines) under Care & Help, higher up, with any
    # helpline or emergency step first
    def tip_html(ts):
        return "\n".join('      <div class="tip"><h3>%s</h3><p>%s</p></div>' % (esc(t["h"]), phone_links(t["p"])) for t in ts)
    care = sorted((t for t in n["tips"] if HELP_TIP.search(t["p"]) or "get help" in t["p"] or not HOW_TIPS.match(t["h"])), key=lambda t: not HELP_TIP.search(t["p"]))
    tips = [t for t in n["tips"] if t not in care]
    mem = n["memorare"]
    mem_text = MARIAN_MEMORARE if mem.get("to") == "Mary" and not mem.get("text") else mem["text"]
    mem_title = "Memorare" if mem.get("to") == "Mary" else "Memorare to " + mem["to"]
    how_mem = "<strong>Memorare</strong>" + ("" if mem.get("to") == "Mary" else " to " + esc(mem["to"]))

    url = "%s/%s/" % (SITE_URL, web_path(n))
    if mode == "site":
        head = "\n".join([
            '<meta name="description" content="%s">' % esc(n["description"]),
            '<meta name="theme-color" content="#FFFDF9" media="(prefers-color-scheme: light)">',
            '<meta name="theme-color" content="#0E1524" media="(prefers-color-scheme: dark)">',
            '<meta property="og:type" content="website">',
            '<meta property="og:site_name" content="Pray a Novena">',
            '<meta property="og:url" content="%s">' % url,
            '<meta property="og:title" content="%s">' % esc(og_title(n)),
            '<meta property="og:description" content="%s">' % esc(n.get("ogDescription") or n["description"]),
            '<meta property="og:image" content="%sog.jpg?v=%s">' % (url, og_ver(os.path.join(ROOT, "novenas", slug, "og.jpg"))),
            '<meta property="og:image:alt" content="%s">' % esc(n["barTitle"] + ": " + n["kicker"]),
            '<meta property="og:image:type" content="image/jpeg">',
            '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
            '<meta name="twitter:card" content="summary_large_image">',
            '<link rel="canonical" href="%s">' % url,
            '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
            '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
            '<link rel="manifest" href="../manifest.webmanifest">',
            breadcrumbs(n["title"], url),
        ] + ([] if n.get("status") == "published" else ['<meta name="robots" content="noindex">']))
        back = ('    <a class="back" href="../index.html"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow-left"/></svg>'
                'All novenas</a>\n')
        # the full title ("Novena for Healing of the Sick | Pray a Novena") is what people search for; "searchTitle" replaces it for Google only
        title_tag = esc(og_title({"title": n.get("searchTitle") or n["title"]}))
        back = ""  # the top bar reads "← All novenas › <title>" on every size, so the hero needs no back link of its own
        home = ('href="../index.html"', '<svg class="i back-ic" aria-hidden="true" focusable="false"><use href="#i-arrow-left"/></svg>')
    else:
        home = ('href="#top" aria-label="Back to top"', "")
        head, back, title_tag = "", "", esc(n["barTitle"])
        home = ('href="#top" aria-label="Back to top"', "")

    # a rubric for "N." wherever a prayer asks for a name, so nobody stumbles over it when praying aloud
    texts = [n["openingPrayer"], n["closingPrayer"]] + [d["prayer"] for d in n["days"]]
    # "nameHint" replaces the usual words, when "N." is not the person prayed for, or may have no name (grieving, after-a-miscarriage)
    name_rubric = (" " + esc(n.get("nameHint", "Where you see N., say the name of the person you are praying for."))
                   if any(re.search(r"\bN\.", t) for t in texts) else "")
    # "afterDay9": {"trust", "nextHead", "keepHead", "keep"} replaces the closing screen's words about waiting for an answer, where there
    # is none to wait for (a death); its first "What now?" item then has no Thanksgiving link
    after9 = n.get("afterDay9") or {}
    thanks_link = "" if after9 or slug in ("thanksgiving", "dying-loved-one") else ' The <a href="%s">Novena of Thanksgiving</a> can help.' % (
        "../thanksgiving/index.html" if mode == "site" else SITE_URL + "/thanksgiving/")
    printing = print_link(n, mode)
    vals = {
        "TITLE_TAG": title_tag, "HEAD_META": head, "BAR_TITLE": esc(n["barTitle"]), "BAR_SHORT": esc(n["barShort"]),
        "BACK_LINK": back, "NAME_RUBRIC": name_rubric, "HOME_LABEL": "All novenas" if mode == "site" else "",
        "FOOTER": site_footer("../" if mode == "site" else SITE_URL + "/", credits=[n["credits"]], store_id=True, install=mode == "site"), "FOOTER_CSS": FOOTER_CSS, "HOME_ATTRS": home[0], "HOME_ARROW": home[1], "SEARCH_HREF": ("../index.html" if mode == "site" else SITE_URL + "/") + "?search", "SEARCH_JS": '<script src="../search.js" defer></script>' if mode == "site" else "", "KICKER": esc(n["kicker"]), "TITLE": esc(n["title"]),
        "SAINT_LINE": saint_line(n["saints"]), "EPI_TEXT": scripture(n["epigraph"]["text"]), "EPI_REF": esc(n["epigraph"]["ref"]),
        "COVER": cover, "HERO_CLASS": " has-cover" if cover else "", "FACES_ROW": faces_row, "BEFORE": before, "DAY1_TITLE": esc(n["days"][0]["title"]),
        # Day 1 is written into the HTML (the script swaps in the chosen day), so search engines see a full day of prayer
        "DAY1_VERSE": verse_html(n["days"][0]["verse"]), "DAY1_REF": esc(n["days"][0]["ref"]), "DAY1_REFL": esc(n["days"][0]["refl"]),
        "DAY_LIST": "\n".join(
            '      <li><a href="#day-%d" data-day="%d"><span class="di" aria-hidden="true"><svg class="i" focusable="false"><use href="#i-%s"/></svg></span>'
            '<span class="dn">Day %d<span class="st"></span></span><span class="dt">%s</span><span class="dr">%s</span></a></li>' % (
                i, i, n["icons"][i - 1], i, esc(d["title"]), esc(d["ref"])) for i, d in enumerate(n["days"], 1)),
        "DAY1_MORE": esc(n["days"][0].get("more", "")), "DAY1_PRAYER": esc(n["days"][0]["prayer"]), "DAY1_STEP": esc(n["days"][0].get("step", "")), "OPENING_PRAYER": esc(n["openingPrayer"]),
        "INTENT_PH": esc(n.get("intentionPlaceholder", "Write the intention you are praying for.")),
        # "startHint": a novena tied to dates (Christmas, Dec 16–24) says when to begin instead of "Begin on any day."
        "START_HINT": esc(n.get("startHint", START_HINT)).replace(" 10 minutes", " 10&nbsp;minutes"),
        "START_HINT_JS": json.dumps(n.get("startHint", START_HINT), ensure_ascii=False),
        "SEASON": json.dumps({k: v for k, v in SEASONS.get(slug, {}).items() if k not in ("pic", "crop")} or None, ensure_ascii=False), "SEASON_JS": SEASON_JS,
        "ENDS_ON": json.dumps(n.get("endsOn")),   # "MM-DD": a dated novena's fixed last day (christmas "12-24"); the page offers a way to still end on it
        "LITANY": litany, "CLOSING_PRAYER": esc(n["closingPrayer"]), "MEMORARE_TITLE": esc(mem_title),
        "MEMORARE_TEXT": esc(mem_text), "HOW_MEMORARE": how_mem, "TIPS": tip_html(tips), "HELP": tip_html(care), "HERO_NOTE": hero_note, "HELD": held,
        "SIGN_OF_THE_CROSS": esc(PRAYERS["signOfTheCross"]), "COME_HOLY_SPIRIT": esc(PRAYERS["comeHolySpirit"]),
        "OUR_FATHER": esc(PRAYERS["ourFather"]), "HAIL_MARY": esc(PRAYERS["hailMary"]), "GLORY_BE": esc(PRAYERS["gloryBe"]),
        "SAINTS_HEAD": NUMWORD[len(n["saints"])], "SAINTS": saints, "CANDLE": candle("candle"), "CLOSE_TEXT": scripture(n["closingVerse"]["text"]),
        "CLOSE_REF": esc(n["closingVerse"]["ref"]),
        # once all 9 days are prayed: the closing screen (blessing) and the "What now?" list under the Mark button
        "RING": ring_candle(), "BLESS_TEXT": verse_html(CLOSING_BLESSING["text"]), "BLESS_REF": esc(CLOSING_BLESSING["ref"]),
        "LIBRARY_HREF": "../index.html" if mode == "site" else SITE_URL + "/",
        "THANKS_LINK": thanks_link,
        "CL_TRUST": esc(after9.get("trust", "God heard every day of your prayer. Trust him with the answer, in his time and in his way.")),
        "CL_NEXT_HEAD": esc(after9.get("nextHead", "What now?")),
        "CL_KEEP_HEAD": esc(after9.get("keepHead", "Keep trusting and thanking")),
        "CL_KEEP": esc(after9.get("keep", "God hears every prayer and answers in his time and in his way. Keep bringing this intention to him, and thank him for each grace you see.")),
        "ICONS": json.dumps(n["icons"]), "KEY": json.dumps(n["storageKey"] + ("-artifact" if mode == "artifact" else "")),
        "DAYS": json.dumps(n["days"], ensure_ascii=False),
        "SPRITE": sprite(BASE_ICONS + n["icons"] + (["arrows-out-simple"] + VIEWER_ICONS if art_data(slug) else []) + (["arrow-right"] if slug in TELL_APART else []) + ["hand-heart", "chalice", "gift", "x"]
                         + (INSTALL_ICONS + ["bookmark-simple", "bookmark-simple-fill"] if mode == "site" else [])),
        "INSTALL_OFFER": INSTALL_OFFER if mode == "site" else "",
        "VIEWER_CSS": VIEWER_CSS,
        "FONTS": local_fonts("../") if mode == "site" else GOOGLE_FONTS,
        "SW": sw_register("../") if mode == "site" else "",
        "SHARE": json.dumps(share(n), ensure_ascii=False), "CAL": json.dumps(calendar_words(n), ensure_ascii=False),
        "PRINT_HOW": printing[0], "PRINT_SIDE": printing[1], "PRINT_NAV": printing[2],
        "SAVE_BTN": SAVE_BTN if mode == "site" else "", "SLUG": json.dumps(slug if mode == "site" else ""),
    }
    vals.update(art_parts(n, mode))
    t = read(os.path.join(ROOT, "templates", "novena.html"))
    for k, v in vals.items():
        t = t.replace("{{%s}}" % k, v)
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def pdf_path(n):
    """the printable PDF made by tools/print_pdf.py (novenas/<slug>/<slug>-novena.pdf), or None; warns when it is out of date"""
    p = os.path.join(ROOT, "novenas", n["slug"], n["slug"] + "-novena.pdf")
    if not os.path.exists(p):
        return None
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from print_pdf import print_version, VERSIONS
    made = json.loads(read(VERSIONS)).get(n["slug"]) if os.path.exists(VERSIONS) else None
    if n.get("status") == "held":  # remade when it goes live
        return p
    if made != print_version(n["slug"]) and n["slug"] not in STALE_PDFS:  # once per novena (this runs 3 times per page)
        STALE_PDFS.add(n["slug"])
        print("WARNING: %s PDF is out of date; run python3 tools/print_pdf.py %s" % (n["slug"], n["slug"]))
    return p


STALE_PDFS = set()


def print_link(n, mode):
    """the "Print or download (PDF)" link: its own last section, the desktop sidebar, and its name in the section bar"""
    p = pdf_path(n)
    if not p:
        return "", "", ""
    name = os.path.basename(p)
    href = name if mode == "site" else "%s/%s/%s" % (SITE_URL, n["slug"], name)
    kb = os.path.getsize(p) // 1024
    pages = len(re.findall(rb"/Type\s*/Page[^s]", open(p, "rb").read()))  # 3 to 5 (tools/print_pdf.py)
    sec = ('\n  <section class="printsec" aria-labelledby="printHead">\n    <h2 class="h2" id="printHead" tabindex="-1">Print or Download</h2>\n    <div class="printcard">\n'
           '      <p>Prefer to pray from paper, or praying as a group? The PDF has the whole novena: all 9 days, with every prayer and reflection.</p>\n'
           '      <a class="printlink" href="%s" type="application/pdf" target="_blank" rel="noopener"><svg class="i" aria-hidden="true" focusable="false">'
           '<use href="#i-printer"/></svg>Print or download (PDF)</a>\n'
           '      <p class="printmeta">%d pages, A4 · %d KB</p>\n    </div>\n  </section>\n' % (href, pages, kb))
    nav = '    <li><a href="#printHead">Print</a></li>\n'
    # opens in a new tab: an installed (home-screen) app has no back button, so a PDF in the same view would trap the reader
    side = ('  <p class="side-pdf"><a class="printlink" href="%s" type="application/pdf" target="_blank" rel="noopener"><svg class="i" aria-hidden="true" focusable="false">'
            '<use href="#i-printer"/></svg>Print or download (PDF)</a></p>' % href)
    return sec, side, nav


def share(n):
    """what the Share button sends: the novena's public link (never the page's own address, so no day, intention
    or progress can ride along), its title and a short message. The one exception is opt-in: the share sheet's
    "Pray it with them" switch adds ?start=<Day 1> and its own message (templates/novena.html)"""
    return {"url": "%s/%s/" % (SITE_URL, web_path(n)), "title": n["title"],
            "text": "Sharing this novena with you: %s. 9 days of prayer, one day at a time." % n["title"]}


def calendar_words(n):
    """what a calendar reminder says about the novena: its title, and its saints for the notes ("The Good Thief" after a comma is dropped)"""
    names = ["Our Lady"] + [s["name"].split(",")[0] for s in n["saints"]]
    words = {"title": n["title"], "saints": ", ".join(names[:-1]) + " and " + names[-1]}
    if n.get("calPrivate"):  # the reminder starts without the novena's name, which others could read on a lock screen
        words["private"] = True
    return words


def og_title(n):
    """a fuller link-preview title: add the site name when it still fits in 60 characters"""
    t = n["title"] + " | Pray a Novena"
    return t if len(t) <= 60 else n["title"]


def og_ver(path):
    """short content hash, so chat apps fetch a changed og.jpg instead of their cached copy"""
    import hashlib
    if not os.path.exists(path):
        return "0"
    with open(path, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()[:8]


def verse_html(t):
    """a Scripture verse as the page script shows it (small-caps LORD, " / " starts a new poetry line), for the Day 1 text in the HTML"""
    h = scripture(t)
    parts = h.split(" / ")
    return "".join('<span class="ln">%s</span>' % l for l in parts) if len(parts) > 1 else h


def json_ld(data):
    """a schema.org block for search engines (data only: the CSP never runs it)"""
    return '<script type="application/ld+json">%s</script>' % json.dumps(data, ensure_ascii=False).replace("</", "<\\/")


def breadcrumbs(name, url):
    """Home > this page, so Google can show the site's name and path above the result"""
    return json_ld({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Pray a Novena", "item": SITE_URL + "/"},
        {"@type": "ListItem", "position": 2, "name": name, "item": url}]})


def last_changed(*paths):
    """YYYY-MM-DD of the last commit touching these paths (today when they have uncommitted changes), for the sitemap"""
    rel = [os.path.relpath(p, ROOT) for p in paths]
    try:
        if subprocess.run(["git", "status", "--porcelain", "--"] + rel, cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip():
            return datetime.date.today().isoformat()
        d = subprocess.run(["git", "log", "-1", "--format=%cs", "--"] + rel, cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        return d or datetime.date.today().isoformat()
    except (OSError, subprocess.CalledProcessError):
        return None


def build_seo(novenas, site):
    """site/sitemap.xml (published pages only), site/robots.txt pointing to it, site/_headers giving each PDF its page
    as canonical (so search results send people to the prayer page, which links the PDF), and site/_redirects
    sending the free netlify.app address to prayanovena.com (one address in search results) and each renamed novena's
    old slugs ("oldSlugs" in novena.json) to its new address"""
    pub = [n for n in novenas if n.get("status") == "published"]
    held = [n for n in novenas if n.get("status") == "held"]
    nov = lambda n: os.path.join(ROOT, "novenas", n["slug"])
    tmpl = lambda name: os.path.join(ROOT, "templates", name)
    # the calendar reminder's words, for the one server function (netlify/functions/remind.mjs)
    with open(os.path.join(ROOT, "netlify", "novenas.mjs"), "w", encoding="utf-8") as f:
        f.write("/* written by tools/build.py (calendar_words); don't edit */\nexport default %s;\n"
                % json.dumps({n["slug"]: calendar_words(n) for n in pub + held}, ensure_ascii=False, indent=1))
    pages = [(SITE_URL + "/", last_changed(tmpl("library.html"), *[nov(n) for n in pub]))]
    pages += [("%s/%s/" % (SITE_URL, n["slug"]), last_changed(nov(n))) for n in pub]
    pages += [(SITE_URL + "/about/", last_changed(tmpl("about.html"), ABOUT_DIR)),
              *[("%s/%s/" % (SITE_URL, path), last_changed(tmpl(name))) for path, (name, _, _) in LEARN_PAGES.items()],
              (SITE_URL + "/privacy/", last_changed(tmpl("privacy.html")))]
    xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, mod in pages:
        xml.append("  <url><loc>%s</loc>%s</url>" % (loc, "<lastmod>%s</lastmod>" % mod if mod else ""))
    xml.append("</urlset>")
    with open(os.path.join(site, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write("\n".join(xml) + "\n")
    with open(os.path.join(site, "robots.txt"), "w", encoding="utf-8") as f:
        f.write("# Pray a Novena: every page may be crawled.\nUser-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n" % SITE_URL)
    heads = ["# Made by tools/build.py (build_seo); netlify.toml holds the site-wide headers."]
    for n in pub:
        p = pdf_path(n)
        if p:
            heads += ["/%s/%s" % (n["slug"], os.path.basename(p)), '  Link: <%s/%s/>; rel="canonical"' % (SITE_URL, n["slug"])]
    heads += ["/preview/*", "  X-Robots-Tag: noindex"]  # novenas on hold, their PDFs and pictures too
    with open(os.path.join(site, "_headers"), "w", encoding="utf-8") as f:
        f.write("\n".join(heads) + "\n")
    moves = []  # a renamed novena lists its old slugs in "oldSlugs"; old links (page, PDF, images) forward to the new address
    for n in pub:
        for old in n.get("oldSlugs", []):
            moves += ["/%s/%s-novena.pdf /%s/%s-novena.pdf 301!" % (old, old, n["slug"], n["slug"]),
                      "/%s /%s/ 301!" % (old, n["slug"]), "/%s/* /%s/:splat 301!" % (old, n["slug"])]
    for n in held:  # its usual address leads to the preview (302: it comes back), so saved links and calendar reminders still open
        moves += ["/%s /preview/%s/ 302!" % (n["slug"], n["slug"]), "/%s/* /preview/%s/:splat 302!" % (n["slug"], n["slug"])]
    for n in pub:  # live again (its "heldFor" stays in novena.json): links given to its readers lead home
        if n.get("heldFor"):
            moves += ["/preview/%s /%s/ 301!" % (n["slug"], n["slug"]), "/preview/%s/* /%s/:splat 301!" % (n["slug"], n["slug"])]
    with open(os.path.join(site, "_redirects"), "w", encoding="utf-8") as f:
        f.write("# Made by tools/build.py (build_seo): the free Netlify address forwards to the real domain,\n"
                "# renamed novenas forward from their old slugs (\"oldSlugs\" in novena.json), and novenas on hold to /preview/.\n"
                "https://prayanovena.netlify.app/* %s/:splat 301!\n" % SITE_URL + "".join(m + "\n" for m in moves) +
                "# one anonymous count of a novena begun, continued, finished or printed (tally_page)\n/tally/* /tally/index.html 200\n")
    print("built sitemap.xml (%d pages), robots.txt, _headers, _redirects" % len(pages))


def strip_style(c):
    """the cover shows a short strip of the card picture: "strip" (0 top to 1 bottom, default the middle) keeps faces in it"""
    return ' style="object-position:50%% %d%%"' % round(c["strip"] * 100) if "strip" in c else ""


def search_first(n):
    """the words that mean this novena before any other ("_first" in search_words.json)"""
    return SEARCH_WORDS.get("_first", {}).get(n["slug"], [])


def search_text(n, title):
    """what the search box matches: title, card, saints, Marian title, category and keywords"""
    parts = [title, n["title"], n["card"], dict(CATEGORIES)[n["category"]]]
    parts += [x["name"] for x in n["saints"]] + [l["text"] for l in n["litany"]] + n.get("keywords", []) + SEARCH_WORDS.get(n["slug"], [])
    t = " ".join(parts).lower().replace("\u2019", "'")
    return re.sub(r"\s+", " ", t)


def search_words(text):
    """search_text for the home page's cards, each word once: the box looks for typed words one at a time, anywhere in this
    text, so a repeated word, or one that starts a longer word ("exam" in "exams"), finds nothing more"""
    ws = list(dict.fromkeys(text.split()))
    return " ".join(w for w in ws if not any(w != x and x.startswith(w) for x in ws))


def saint_list(pub):
    """every saint in the published novenas, most novenas first: key, name, id and slug of their first novena, count,
    label ("St. Rita" for St. Rita of Cascia, only when no other saint shares it) and pill (one of the "Pray with a
    saint" suggestions: SAINT_PILLS_MIN+ novenas, at most SAINT_PILLS_MAX)"""
    by = {}
    for n in pub:
        for x in n["saints"]:
            by.setdefault(saint_key(x), {"key": saint_key(x), "name": x["name"], "id": x["id"], "slug": n["slug"], "count": 0})["count"] += 1
    short = lambda nm: re.sub(r" of .*$", "", nm)
    shorts = [short(v["name"]) for v in by.values()]
    out = sorted(by.values(), key=lambda v: (-v["count"], v["name"]))
    for i, v in enumerate(out):
        v["label"] = short(v["name"]) if shorts.count(short(v["name"])) == 1 else v["name"]
        v["pill"] = v["count"] >= SAINT_PILLS_MIN and i < SAINT_PILLS_MAX
    return out


def search_index(novenas):
    """site/search.json: what the top bar's search panel on a novena, About or Privacy page needs (templates/search.js):
    the suggestions, the saints and each novena's card line and search words. Paths are from the site's root."""
    pub = [n for n in novenas if n.get("status") == "published"]
    nov = []
    for n in pub:
        title = n.get("cardTitle") or re.sub(r"^Novena for (the )?", "", n["title"])
        names = [x["name"] for x in n["saints"]]
        a = art_data(n["slug"])
        nov.append({"slug": n["slug"], "title": title, "through": "through " + (names[0] if len(names) == 1 else ", ".join(names[:-1]) + " & " + names[-1]),
                    "pic": n["slug"] + "/art/card.webp" if a and a.get("card") else "", "icon": n.get("icon", "cross"), "search": search_text(n, title), "first": search_first(n)})
    icons = sorted(set([ic for _, _, ic in SEARCH_SUGGEST] + [x["icon"] for x in nov] + ["magnifying-glass", "x", "arrow-right"]))
    return {"sugg": [[l, v, ic] for l, v, ic in SEARCH_SUGGEST],
            "saints": [{"key": x["key"], "name": x["name"], "label": x["label"], "count": x["count"], "face": site_img(x["slug"], x["id"] + "_face"),
                        "slug": x["slug"], "pill": x["pill"]} for x in saint_list(pub)],
            "novenas": nov, "help": HELP_NOW, "sprite": "".join(icon_symbol(i) for i in icons)}


def card(n, labels, first=False, path=None, up="", waiting=False):
    """one novena's card, on the home page and on /preview/. labels: saint_list's short names. path and up: the way to the
    novena's folder and to the site's root. waiting (/preview/): an "On hold" pill and who it waits for, no progress or Save"""
    path = web_path(n) if path is None else path
    # the first card is on the first screen: its painting loads at once, and the other cards' pictures wait their turn
    faces = "".join('<img src="%s%s" alt="" width="36" height="36"%s>' % (up, site_img(n["slug"], s["id"] + "_face"), "" if first else ' loading="lazy"') for s in n["saints"])
    a = art_data(n["slug"])
    if a and a.get("card"):
        # the card picture (tools/art.py card) with the saints' faces on its edge; the icon then shows only under Continue praying
        top = ('<span class="pic" aria-hidden="true"><img src="%s/art/card.webp" alt="" width="720" height="360" %s>'
               '<span class="faces">%s</span></span>' % (path, 'fetchpriority="high"' if first else 'loading="lazy" decoding="async"', faces))
    else:
        top = ('<div class="top"><span class="ic" aria-hidden="true"><svg class="i"><use href="#i-%s"/></svg></span>'
               '<div class="faces" aria-hidden="true">%s</div></div>' % (n.get("icon", "cross"), faces))
    title = n.get("cardTitle") or re.sub(r"^Novena for (the )?", "", n["title"])
    # each name is kept whole, together with its comma, "&" or dot, so none of those starts or ends a line alone
    names = [esc(x["name"]) for x in n["saints"]]
    k = len(names)
    through = " ".join('<span class="nb">%s</span>' % (("&amp;&nbsp;" if k > 1 and i == k - 1 else "") + x + ("," if i < k - 2 else "")) for i, x in enumerate(names))
    # List view's line instead: the short names ("St. Rita"), dot-separated, wrapping so none is cut off
    short = " ".join('<span class="nb">%s</span>' % (esc(labels.get(saint_key(x), x["name"])) + ("&nbsp;·" if i < k - 1 else "")) for i, x in enumerate(n["saints"]))
    blurb = re.sub(r"(\d) ", r"\1&nbsp;", esc(n["card"]))
    sl = n["slug"]
    # Save sits beside the card's link, not inside it (a button can't live in a link)
    save = ('<button type="button" class="save" aria-pressed="false" aria-label="Save %s" title="Save this novena">'
            '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-bookmark-simple"/></svg></button>' % esc(title))
    return (
        '<li class="card" data-key="%s" data-slug="%s" data-cat="%s" data-icon="%s" data-saints="%s" data-search="%s"%s><a href="%s/index.html" aria-labelledby="t-%s p-%s g-%s">'
        '%s<h3 id="t-%s">%s</h3><p class="through">through %s</p><p class="saints">%s</p>'
        '<p class="blurb">%s</p>'
        '<div class="foot"><p class="prog" id="p-%s">%s</p>'
        '<span class="go" aria-hidden="true"><span id="g-%s">%s</span><svg class="i"><use href="#i-arrow-right"/></svg></span></div></a>'
        '%s</li>' % (
            esc(n["storageKey"]), sl, n["category"], n.get("icon", "cross"), " ".join(saint_key(x) for x in n["saints"]), esc(search_words(search_text(n, title))), ' data-first="%s"' % esc(" ".join(search_first(n))) if search_first(n) else "", path, sl, sl, sl, top, sl, esc(title), through, short, blurb, sl,
            '<span class="onhold">On hold</span> Waiting for %s' % esc(n["heldFor"]) if waiting else "", sl, "Open" if waiting else "Pray", "" if waiting else save))


def library(novenas, search=None):
    t = read(os.path.join(ROOT, "templates", "library.html"))
    cards, icons = [], []
    pub = [n for n in novenas if n.get("status") == "published"]
    labels = {v["key"]: v["label"] for v in saint_list(pub)}
    # novenas on hold: their cards wait in a <template>, and the page's script adds one only for a person who has begun it
    held = [n for n in novenas if n.get("status") == "held"]
    for n in pub + held:
        icons.append(n.get("icon", "cross"))
        cards.append(card(n, labels, first=not cards))
    used = [n["category"] for n in pub]
    chips = ""
    if len(pub) >= CHIPS_MIN and len(set(used)) > 1:
        btn = '<button type="button" class="chip" data-cat="%s" aria-pressed="%s">%s<span class="n"><span class="sr">, </span>%d<span class="sr"> novenas</span></span></button>'
        # "Saved" shows only once something is saved on this device (the page's script reveals it and fills the count)
        saved = ('<button type="button" class="chip chip-saved" data-cat="saved" aria-pressed="false" hidden>'
                 '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-bookmarks-simple"/></svg>'
                 '<span class="lbl">Saved</span><span class="n"><span class="sr">, </span><span class="cnt">0</span><span class="sr"> novenas</span></span></button>')
        # "Prayed" likewise, once a novena has been prayed through on this device (the ring of 9 from the closing screen)
        saved += ('<button type="button" class="chip chip-prayed" data-cat="prayed" aria-pressed="false" hidden>'
                  '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-prayed"/></svg>'
                  '<span class="lbl">Prayed</span><span class="n"><span class="sr">, </span><span class="cnt">0</span><span class="sr"> novenas</span></span></button>')
        chips = ('<div class="chips" id="chips" role="group" aria-label="Filter by intention"><span class="ch" aria-hidden="true">Intentions</span>' + btn % ("all", "true", "All", len(pub)) + saved
                 + "".join(btn % (k, "false", esc(v), used.count(k)) for k, v in CATEGORIES if k in used) + "</div>")
    if search is None:
        search = len(pub) >= SEARCH_MIN
    box = ""
    texts = [search_text(n, n.get("cardTitle") or n["title"]) for n in pub]
    for w in SEARCH_HINTS + [v for _, v, _ in SEARCH_SUGGEST]:   # each hint and suggestion must lead to a novena
        if not any(all(x in h for x in w.lower().split()) for h in texts):
            print("WARNING: the search hint/suggestion %r finds no novena" % w)
    for n in pub:
        for w in search_first(n):
            if w not in search_text(n, n.get("cardTitle") or n["title"]):
                print("WARNING: search_words.json _first %r isn't in %s's own search words" % (w, n["slug"]))
    sugg = "".join('<button type="button" class="pill" data-q="%s"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-%s"/></svg>%s</button>'
                   % (esc(v), ic, esc(l)) for l, v, ic in SEARCH_SUGGEST)
    spills = "".join('<button type="button" class="pill face" data-saint="%s" aria-label="%s, %d novenas"><img src="%s" alt="" width="32" height="32" loading="lazy">%s<span class="n" aria-hidden="true">%d</span></button>'
                     % (x["key"], esc(x["name"]), x["count"], site_img(x["slug"], x["id"] + "_face"), esc(x["label"]), x["count"]) for x in saint_list(pub) if x["pill"])
    if search:
        # the hint over the box (.ph) is drawn by the script; the real placeholder stays for screen readers, unseen
        box = ('<div class="search" role="search"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-magnifying-glass"/></svg>'
               '<label class="sr" for="q">Search novenas</label>'
               '<input id="q" type="search" placeholder="Search by intention or saint" autocomplete="off" enterkeyhint="search">'
               '<span class="ph" id="qHint" aria-hidden="true">Search by intention or saint</span>'
               '<button type="button" class="clear" id="qClear" aria-label="Clear search" hidden><svg class="i" aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button></div>'
               # tapped and empty: intentions and saints (.sg-idle); typing: matching saints and novenas (#sgLive, filled by the script)
               '<div class="sugg" id="sugg"><div class="sg-idle"><div class="sg-sec"><p class="sg-h" id="sgH1">What are you praying for?</p>'
               '<div class="pills" role="group" aria-labelledby="sgH1">%s</div></div>%s</div>'
               '<div class="sg-live" id="sgLive" role="listbox" aria-label="Suggestions"></div><p class="sg-foot" id="sgFoot" aria-hidden="true"></p></div>'
               % (sugg, '<div class="sg-sec"><p class="sg-h" id="sgH2">Pray with a saint</p><div class="pills" role="group" aria-labelledby="sgH2">%s</div></div>' % spills if spills else ""))
    # phones: the chips fold into a Filter button that opens a sheet (built by the script from the chips); every size
    # gets the Cards / List switch
    bar = ('<div class="tools">' + ('<span class="fwrap"><button type="button" class="fbtn" id="fBtn" aria-haspopup="dialog" aria-expanded="false" aria-controls="fSheet">'
           '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-sliders-horizontal"/></svg><span class="lbl" id="fLbl">All intentions</span>'
           '<svg class="i car" aria-hidden="true" focusable="false"><use href="#i-caret-down"/></svg></button>'
           # an intention picked: an x on the button clears it in one tap
           '<button type="button" class="fclear" id="fClear" aria-label="Clear filter" title="Clear filter" hidden>'
           '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button></span>' if chips else '')
           + '<div class="view" role="group" aria-label="View"><button type="button" data-view="cards" aria-pressed="true" aria-label="Show as cards" title="Cards">'
           '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-rows"/></svg></button><button type="button" data-view="list" aria-pressed="false" aria-label="Show as a list" title="List">'
           '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-list-thumbs"/></svg></button></div></div>')
    tools = ""
    if chips or box:
        tools = ('<div class="filters">%s%s<p class="count" id="count" hidden></p></div>\n  <p class="sr" id="filterStatus" role="status" aria-live="polite"></p>'
                 % (chips, bar))
    # the search box sits in the hero, under the tagline (its suggestions open under it); the filters stay with the cards
    t = t.replace("{{SEARCH}}", '<div class="finder">%s<p class="helpnow" id="helpNow" role="status" hidden></p></div>' % box if box else "")
    t = t.replace("{{FILTERS}}", tools)
    seasons = {}
    for n in pub:
        s = SEASONS.get(n["slug"])
        assert bool(n.get("endsOn")) == bool(s and s.get("end")), (n["slug"], "a dated novena needs endsOn in novena.json and an 'end' in novenas/seasons.json")
        if s:
            assert os.path.exists(os.path.join(ROOT, "novenas", n["slug"], "art", s.get("pic", "card") + ".webp")), (n["slug"], "novenas/seasons.json: no such picture")
            seasons[n["slug"]] = dict({k: v for k, v in s.items() if k not in ("pic", "after")}, img="%s/art/%s.webp" % (n["slug"], s.get("pic", "card")))
    t = t.replace("{{SEASONS}}", json.dumps(seasons, ensure_ascii=False)).replace("{{SEASON_JS}}", SEASON_JS)
    t = t.replace("{{RANK_JS}}", RANK_JS).replace("{{HELP_NOW}}", json.dumps(HELP_NOW, ensure_ascii=False))
    names = {saint_key(x): x["name"] for n in pub for x in n["saints"]}
    t = t.replace("{{CANDLE}}", candle("candle")).replace("{{SUGG}}", sugg if search else "").replace("{{SEARCH_HINTS}}", json.dumps(SEARCH_HINTS))
    t = t.replace("{{SAINT_NAMES}}", json.dumps(names, ensure_ascii=False, sort_keys=True))
    # WebSite tells Google the site's name ("Pray a Novena", not the domain) for search results
    t = t.replace("{{JSON_LD}}", json_ld({"@context": "https://schema.org", "@type": "WebSite", "name": "Pray a Novena",
                                          "alternateName": ["prayanovena.com", "Pray a Novena: Catholic novenas for every intention"],
                                          "url": SITE_URL + "/", "inLanguage": "en"}))
    t = t.replace("{{CARDS}}", "\n".join(cards[:len(pub)])).replace("{{HELD_CARDS}}", "\n".join(cards[len(pub):]))
    t = t.replace("{{OG_VER}}", og_ver(os.path.join(ROOT, "site", "og.jpg")))
    t = t.replace("{{FONTS}}", home_fonts()).replace("{{SW}}", sw_register(""))
    t = drop_notes(t.replace("{{FOOTER_CSS}}", FOOTER_CSS))   # before the footer: its script is a file shared with the other pages, so it must stay word for word
    t = t.replace("{{FOOTER}}", site_footer("", current="index.html", install=True, credits=["Card pictures: details of public-domain paintings, via Wikimedia Commons." + "".join(
        " The %s card is a photograph: %s, %s." % (n["barShort"], c["artist"].replace(", photograph", ""), c["license"].split(" (")[0])
        for n in pub for c in [(art_data(n["slug"]) or {}).get("card") or {}] if c.get("file"))]))  # a credited photo (art.py card "file")
    # the first screen's icons come first; the rest wait until after the cards, so the words at the top arrive sooner
    first = ["logo", "sun", "moon", "sliders-horizontal", "magnifying-glass", "x", "bookmarks-simple", "bookmark-simple", "caret-down", "rows", "list-thumbs", "arrow-right"]
    rest = ["cross", "hands-praying", "calendar-check", "church", "bookmark-simple-fill", "prayed", "check", "paper-plane-tilt"] + [ic for _, _, ic in SEARCH_SUGGEST] + icons + INSTALL_ICONS
    t = t.replace("{{SPRITE}}", sprite(first)).replace("{{SPRITE_REST}}", sprite([i for i in rest if i not in first]))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


ABOUT_DIR = os.path.join(ROOT, "pages", "about")
ABOUT_IMAGES = ("Images: El Greco, <i>Pentecost</i>, Museo del Prado; Jean-François Millet, <i>The Angelus</i>, Musée d’Orsay; "
                "Hubert and Jan van Eyck, <i>Ghent Altarpiece</i>, St. Bavo’s Cathedral; Rembrandt, <i>The Apostle Paul</i>, "
                "Kunsthistorisches Museum, Vienna; Philippe de Champaigne, <i>Saint Augustine</i>, Los Angeles County Museum of Art; Carlo Crivelli, "
                "<i>Saint Thomas Aquinas</i>, National Gallery, London; Cristóbal Lozano, <i>Ecstasy of Saint Camillus de Lellis</i>; "
                "Placido Costanzi, <i>A Miracle of Saint Joseph of Cupertino</i>, Metropolitan Museum of Art; photograph of Bartolo Longo; El Greco, <i>Saint Peter in Tears</i>, Bowes Museum; "
                "Peter Paul Rubens, <i>Saint Ignatius of Loyola</i>, Norton Simon Museum; Sassoferrato, <i>The Virgin in Prayer</i>. "
                "Public domain, via Wikimedia Commons. Portrait of St. John Bosco via ius-sdb.com; painting of St. Dominic Savio via "
                "anastpaul.com (artists unknown). Shrine of St. Carlo Acutis, Corpus Christi Church, Covent Garden: photo by AndyScott via Wikimedia Commons, "
                "<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\">CC BY-SA 4.0</a>, cropped.")


def about(novenas, mode="site"):
    """the About page: how novenas began, how to pray one, the saints (the short "What is a novena?" answer is a LEARN_PAGES entry). mode 'artifact' inlines images and links to the live site."""
    t = read(os.path.join(ROOT, "templates", "about.html"))
    pub = [n for n in novenas if n.get("status") == "published"]
    live = SITE_URL + "/"
    up = "../" if mode == "site" else live

    def img(rel):  # rel: path under site/ (about images are 'about/img/x.jpg')
        if mode == "artifact":
            src = os.path.join(ABOUT_DIR, "img", rel.split("/")[-1]) if rel.startswith("about/") else \
                os.path.join(ROOT, "novenas", rel.split("/")[0], "img", rel.split("/")[-1])
            with open(src, "rb") as f:
                return "data:image/jpeg;base64," + base64.b64encode(f.read()).decode()
        if rel.startswith("about/"):
            return rel[len("about/"):]
        slug, _, name = rel.split("/")
        return "../" + site_img(slug, name[:-len(".jpg")])

    t = re.sub(r"\{\{IMG:([a-z0-9-]+)\}\}", lambda m: img("about/img/%s.jpg" % m.group(1)), t)

    # each saint once, with every novena that asks their prayers
    people, order = {}, []
    for n in pub:
        for s in n["saints"]:
            k = saint_key(s)   # by name: ids repeat across novenas for different saints ("john")
            if k not in people:
                people[k] = {"s": s, "faceof": n["slug"], "novenas": []}; order.append(k)
            people[k]["novenas"].append(n)

    def card_title(n):
        return n.get("cardTitle") or re.sub(r"^Novena for (the )?", "", n["title"])

    def pray(m):
        p = people.get(m.group(1))
        if not p:
            return ""
        n = p["novenas"][0]
        return ('<a class="pray" href="%s%s/index.html">Pray with him: %s<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow-right"/></svg></a>'
                % (up, n["slug"], esc(card_title(n))))
    t = re.sub(r"\{\{PRAY:([a-z0-9-]+)\}\}", pray, t)

    rows = []
    for key in order:
        p = people[key]; s = p["s"]; first = p["novenas"][0]; k = len(p["novenas"])
        # up to 3 novenas by name; more: the first 2 and how many others. A saint in several opens the library showing
        # just theirs; a saint in one opens it
        shown = p["novenas"] if k <= 3 else p["novenas"][:2]
        names = " · ".join(esc(card_title(n)) for n in shown) + (" · and %d more" % (k - 2) if k > 3 else "")
        nm = esc(s["name"] + ("" if re.search(r"\d", s["dates"]) else " the " + s["dates"]))
        href, more = "%s%s/index.html" % (up, first["slug"]), ""
        if k > 1:
            href = "%s?saint=%s" % (up, key)
            more = '<span class="all">See all %d novenas<svg class="i" aria-hidden="true" focusable="false"><use href="#i-arrow-right"/></svg></span>' % k
        rows.append('      <li><a href="%s"><img src="%s" alt="" width="56" height="56" loading="lazy"><span><span class="nm">%s</span>'
                    '<span class="pt">%s</span><span class="nv">%s</span>%s</span></a></li>' % (
                        href, img("%s/img/%s_face.jpg" % (p["faceof"], s["id"])), nm, esc(s["patron"]), names, more))
    t = t.replace("{{PEOPLE}}", "\n".join(rows))

    url = SITE_URL + "/about/"
    if mode == "site":
        head = "\n".join([
            '<meta property="og:type" content="website">',
            '<meta property="og:site_name" content="Pray a Novena">',
            '<meta property="og:url" content="%s">' % url,
            '<meta property="og:title" content="About novenas and the saints | Pray a Novena">',
            '<meta property="og:description" content="Where novenas began, how to pray one well, and why Catholics ask the saints to pray for us.">',
            '<meta property="og:image" content="%sog.jpg?v=%s">' % (live, og_ver(os.path.join(ROOT, "site", "og.jpg"))),
            '<meta property="og:image:alt" content="Pray a Novena: Catholic novenas for every intention">',
            '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
            '<meta name="twitter:card" content="summary_large_image">',
            '<link rel="canonical" href="%s">' % url,
            '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
            '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
            '<link rel="manifest" href="../manifest.webmanifest">',
            breadcrumbs("About novenas and the saints", url),
        ])
    else:
        head = ""
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html" if mode == "site" else live).replace("{{UP}}", up)
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")   # the top bar's search panel
    t = t.replace("{{FONTS}}", local_fonts("../") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("../") if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, current="about/index.html", credits=[ABOUT_IMAGES, CCC_NOTICE], install=mode == "site"))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "arrow-right", "paper-plane-tilt", "book-open",
                                         "arrows-out-simple"] + VIEWER_ICONS + (INSTALL_ICONS if mode == "site" else [])))
    t = t.replace("{{VIEWER_CSS}}", VIEWER_CSS).replace("{{VIEWER}}", viewer_dialog(look=False))   # the paintings open in the viewer
    left = re.findall(r"\{\{[A-Z0-9_:a-z-]+\}\}", t)
    assert not left, left
    return t


def build_about(novenas, site):
    d = os.path.join(site, "about")
    if os.path.isdir(d):
        shutil.rmtree(d)
    os.makedirs(os.path.join(d, "img"))
    for f in os.listdir(os.path.join(ABOUT_DIR, "img")):
        shutil.copy(os.path.join(ABOUT_DIR, "img", f), os.path.join(d, "img", f))
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(about(novenas))
    print("built about")


# Learn the Faith (Chav, Dec 2026): the Learn page (footer; About opens with a card to it) opens About's sections and the answer pages.
# Chav chose "heart first" (plan: https://claude.ai/artifact/XeeZHPxsDmVUTmiUGoAX7T); a "Start here" page and the Creed come later.
LEARN_PAGES = {
    "learn": ("learn.html", "Learn the Faith", "Short answers about novenas and the Catholic faith, with Scripture and the Catechism."),
    "learn/what-is-a-novena": ("learn-novena.html", "What is a novena?", "9 days of prayer for one intention: what the word means, what you pray each day, and how to begin."),
    "learn/dogma-and-doctrine": ("learn-teaching.html", "Dogma, doctrine and devotion", "What never changes, what can, and where a novena fits."),
}


def learn(mode="site", path="learn"):
    """a Learn the Faith page (LEARN_PAGES). No pictures, so the artifact preview is the same page with Google Fonts
    and links to the live site"""
    name, title, desc = LEARN_PAGES[path]
    t = read(os.path.join(ROOT, "templates", name))
    root = "../" * (path.count("/") + 1)   # from this page to the site's root
    up = root if mode == "site" else SITE_URL + "/"
    url = "%s/%s/" % (SITE_URL, path)
    head = "\n".join([
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Pray a Novena">',
        '<meta property="og:url" content="%s">' % url,
        '<meta property="og:title" content="%s | Pray a Novena">' % title,
        '<meta property="og:description" content="%s">' % desc,
        '<meta property="og:image" content="%sog.jpg?v=%s">' % (SITE_URL + "/", og_ver(os.path.join(ROOT, "site", "og.jpg"))),
        '<meta property="og:image:alt" content="Pray a Novena: Catholic novenas for every intention">',
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<link rel="canonical" href="%s">' % url,
        '<link rel="icon" href="%sfavicon.svg" type="image/svg+xml">' % root,
        '<link rel="apple-touch-icon" href="%sapple-touch-icon.png">' % root,
        '<link rel="manifest" href="%smanifest.webmanifest">' % root,
        breadcrumbs(title, url),
    ]) if mode == "site" else ""
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{UP}}", up)
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")   # the top bar's search panel
    t = t.replace("{{FONTS}}", local_fonts(root) if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register(root) if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, current="learn/index.html" if path == "learn" else None,
                                                                                     credits=[CCC_NOTICE], install=mode == "site"))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "arrow-right", "paper-plane-tilt",
                                         "anchor", "plant", "scales", "hands-praying", "calendar-check", "flame", "church"] + (INSTALL_ICONS if mode == "site" else [])))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def privacy(mode="site"):
    """the privacy page: what is kept on the device, what is not collected, and a button to clear it all"""
    t = read(os.path.join(ROOT, "templates", "privacy.html"))
    up = "../" if mode == "site" else SITE_URL + "/"
    url = SITE_URL + "/privacy/"
    head = "\n".join([
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Pray a Novena">',
        '<meta property="og:url" content="%s">' % url,
        '<meta property="og:title" content="Privacy | Pray a Novena">',
        '<meta property="og:description" content="Your progress and intentions stay on your device. No accounts, ads or cookies.">',
        '<link rel="canonical" href="%s">' % url,
        '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
        '<link rel="manifest" href="../manifest.webmanifest">',
        breadcrumbs("Privacy", url),
    ]) if mode == "site" else ""
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{UP}}", up)
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")   # the top bar's search panel
    t = t.replace("{{FONTS}}", local_fonts("../") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("../") if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, current="privacy/index.html", scripture=False, install=mode == "site"))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "paper-plane-tilt"] + (INSTALL_ICONS if mode == "site" else [])))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def build_privacy(site):
    d = os.path.join(site, "privacy")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(privacy())
    print("built privacy")


def support(mode="site"):
    """the support page: free ways to help, then a small gift by QR Ph or PayPal. Linked only from the end of About
    and the footers of the library and About (never a prayer page, never the top bar); noindex and not in the sitemap"""
    t = read(os.path.join(ROOT, "templates", "support.html"))
    up = "../" if mode == "site" else SITE_URL + "/"
    url = SITE_URL + "/support/"
    head = "\n".join([
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Pray a Novena">',
        '<meta property="og:url" content="%s">' % url,
        '<meta property="og:title" content="Support this site | Pray a Novena">',
        '<link rel="canonical" href="%s">' % url,
        '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
        '<link rel="manifest" href="../manifest.webmanifest">',
    ]) if mode == "site" else ""
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{UP}}", up)
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")
    t = t.replace("{{FONTS}}", local_fonts("../") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("../") if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, current="support/index.html", scripture=False, install=mode == "site"))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "paper-plane-tilt", "hand-heart"] + (INSTALL_ICONS if mode == "site" else [])))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def build_support(site):
    d = os.path.join(site, "support")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(support())
    shutil.copy(os.path.join(ROOT, "pages", "support", "gift-qr.png"), os.path.join(d, "gift-qr.png"))
    print("built support")


def move(novenas, mode="site", demo=""):
    """/move/: carry progress, intentions and saved novenas to another device by QR code, link or backup file
    (templates/move.js says how). No analytics on this page, since its address can hold someone's intentions; noindex and
    not in the sitemap. mode 'artifact': demo is the script that sets window.MOVE_DEMO, a pretend phone"""
    t = read(os.path.join(ROOT, "templates", "move.html"))
    up = "../" if mode == "site" else SITE_URL + "/"
    url = SITE_URL + "/move/"
    head = "\n".join([
        '<meta name="referrer" content="no-referrer">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Pray a Novena">',
        '<meta property="og:url" content="%s">' % url,
        '<meta property="og:title" content="Move your progress | Pray a Novena">',
        '<link rel="canonical" href="%s">' % url,
        '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
        '<link rel="manifest" href="../manifest.webmanifest">',
    ]) if mode == "site" else ""
    titles = {re.sub(r"^novena-", "", n["storageKey"]): n.get("cardTitle") or re.sub(r"^Novena for (the )?", "", n["title"])
              for n in novenas if n.get("status") in ("published", "held")}
    js = read(os.path.join(ROOT, "templates", "move.js")).replace("{{TITLES}}", json.dumps(titles, ensure_ascii=False).replace("</", "<\\/"))
    qr = "<script>\n%s</script>" % read(os.path.join(ROOT, "pages", "move", "qrcode.js")) if mode != "site" else '<script src="qrcode.js"></script>'
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{UP}}", up)
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")
    t = t.replace("{{FONTS}}", local_fonts("../") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("../", count=False) if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, current="move/index.html", scripture=False, install=mode == "site"))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "paper-plane-tilt", "link-simple"] + INSTALL_ICONS))
    t = t.replace("{{DEMO}}\n", demo).replace("{{QR_JS}}", qr).replace("{{MOVE_JS}}", js)
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


# the pretend phone of `build.py --artifact move`: store = its localStorage, came = data that just arrived ("p..." or "d...")
MOVE_DEMO = """<script>
window.MOVE_DEMO = {ios: false, standalone: false, came: null, base: "%s/move/", store: {
  "novena-healing": JSON.stringify({done: [1, 2, 3], on: {1: "2026-12-22", 2: "2026-12-23", 3: "2026-12-24"}, start: "2026-12-22", intention: "For Lola’s recovery, and strength for those caring for her."}),
  "novenas-saved": '["grieving", "friendship"]'}};
</script>
""" % SITE_URL


def build_move(novenas, site):
    d = os.path.join(site, "move")
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
        f.write(move(novenas))
    shutil.copy(os.path.join(ROOT, "pages", "move", "qrcode.js"), os.path.join(d, "qrcode.js"))   # Kazuhiko Arase's qrcode-generator 2.0.4, MIT, unchanged
    print("built move")


def not_found(mode="site"):
    """site/404.html: the page Netlify shows (with a 404 status) for any address the site doesn't have, and the one the
    service worker shows offline for a page it never saved. It can open at any depth, so every path is from the root (/).
    Candle and a short line, a guess at the novena the address meant (from search.json), the intentions, a search box.
    noindex and not in the sitemap. mode 'artifact': links to the live site, the novenas inlined, and a row of sample
    addresses to try (the preview's own address can't be changed)"""
    t = read(os.path.join(ROOT, "templates", "404.html"))
    up = "/" if mode == "site" else SITE_URL + "/"
    head = "\n".join([
        '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
        '<link rel="manifest" href="/manifest.webmanifest">',
    ]) if mode == "site" else ""
    chips = "".join('<li><a href="%sindex.html?q=%s"><svg class="i" aria-hidden="true" focusable="false"><use href="#i-%s"/></svg>%s</a></li>'
                    % (up, quote(v), ic, esc(l)) for l, v, ic in SEARCH_SUGGEST)
    data, preview = "null", ""
    if mode == "artifact":
        nov = search_index(load_novenas())["novenas"]
        for n in nov:
            if n["pic"]:
                with open(os.path.join(ROOT, "site", n["pic"]), "rb") as f:
                    n["pic"] = "data:image/webp;base64," + base64.b64encode(f.read()).decode()
        data = json.dumps(nov, ensure_ascii=False)
        tries = ["grieveing", "iloveyoulord", "healng", "relief-from", "finding-a-jbo"]
        preview = ('<p style="max-width:520px;margin:0 auto 40px;padding:0 20px;text-align:center;font-size:15px;color:var(--muted)">'
                   'Preview only: try an address. %s</p>\n<script>addEventListener("hashchange", function(){ location.reload(); });</script>'
                   % " · ".join('<a href="#%s">/%s</a>' % (x, x) for x in tries))
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{UP}}", up)
    t = t.replace("{{UP_JS}}", json.dumps(up)).replace("{{DATA}}", data).replace("{{CHIPS}}", chips).replace("{{CANDLE}}", candle())
    t = t.replace("{{PATH_JS}}", "location.pathname" if mode == "site" else '(location.hash.slice(1) || "grieveing")')
    t = t.replace("{{SEARCH_JS}}", '<script src="/search.js" defer></script>' if mode == "site" else "").replace("{{PREVIEW}}", preview)
    t = t.replace("{{FONTS}}", local_fonts("/") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("/") if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, scripture=False))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "arrow-right"]
                                       + sorted(set(ic for _, _, ic in SEARCH_SUGGEST))))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def css_only(css, want):
    """the rules of a stylesheet whose selector begins with the pattern `want`, also those inside @media"""
    out = []
    for sel, body in re.findall(r"([^{}]+)\{((?:[^{}]|\{[^{}]*\})*)\}", re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        sel = sel.strip()
        if sel.startswith("@media"):
            inner = css_only(body, want)
            if inner:
                out.append("%s{\n%s\n}" % (sel, inner))
        elif re.match(want, sel):
            out.append("%s{%s}" % (sel, body.strip()))
    return "\n".join(out)


def previews(novenas, mode="site"):
    """site/preview/: the novenas on hold and who still has to read each, one link to give a reader (Chav, 2026-12-26).
    Like their pages it is noindex, and nothing on the site links to it"""
    t = read(os.path.join(ROOT, "templates", "preview.html"))
    up = "../" if mode == "site" else SITE_URL + "/"
    head = "\n".join([
        '<link rel="icon" href="../favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="../apple-touch-icon.png">',
        '<link rel="manifest" href="../manifest.webmanifest">',
    ]) if mode == "site" else ""
    held = [n for n in novenas if n.get("status") == "held"]
    labels = {v["key"]: v["label"] for v in saint_list([n for n in novenas if n.get("status") in ("published", "held")])}
    cards = "\n".join(card(n, labels, first=n is held[0], path=n["slug"], up="../", waiting=True) for n in held)
    if mode == "artifact":   # the pictures go inside the file, and the links to the live site
        def inline(m):
            with open(os.path.join(ROOT, "site", "preview", m.group(1)), "rb") as f:
                return 'src="data:image/webp;base64,%s"' % base64.b64encode(f.read()).decode()
        cards = re.sub(r'href="([a-z-]+)/index\.html"', r'href="%s/preview/\1/"' % SITE_URL, re.sub(r'src="([^"]+)"', inline, cards))
    # the home page's own card and Cards / List styles, so the two never drift apart
    css = css_only(read(os.path.join(ROOT, "templates", "library.html")).split("\n<style>\n")[1].split("\n</style>")[0], r"\.(cards?|view|tools|nb)\b")
    t = t.replace("{{HEAD_META}}", head).replace("{{HOME_HREF}}", up + "index.html").replace("{{CARDS}}", cards).replace("{{CARD_CSS}}", css)
    t = t.replace("{{COUNT}}", "1 novena" if len(held) == 1 else "%d novenas" % len(held))
    t = t.replace("{{SEARCH_JS}}", '<script src="%ssearch.js" defer></script>' % up if mode == "site" else "")   # the top bar's search panel
    t = t.replace("{{FONTS}}", local_fonts("../") if mode == "site" else GOOGLE_FONTS)
    t = t.replace("{{SW}}", sw_register("../") if mode == "site" else "")
    t = t.replace("{{FOOTER_CSS}}", FOOTER_CSS).replace("{{FOOTER}}", site_footer(up, scripture=False))
    t = t.replace("{{SPRITE}}", sprite(["logo", "cross", "sun", "moon", "sliders-horizontal", "magnifying-glass", "arrow-left", "arrow-right", "rows", "list-thumbs"]
                                       + sorted(set(n.get("icon", "cross") for n in held))))
    left = re.findall(r"\{\{[A-Z0-9_]+\}\}", t)
    assert not left, left
    return t


def build_site(search=None):
    novenas = load_novenas()
    site = os.path.join(ROOT, "site")
    shutil.rmtree(os.path.join(site, "preview"), ignore_errors=True)
    for n in novenas:
        shutil.rmtree(os.path.join(site, n["slug"]), ignore_errors=True)
        if n.get("status") not in ("published", "draft", "held"):
            continue
        d = os.path.join(site, web_path(n))
        os.makedirs(d)
        art = os.path.join(ROOT, "novenas", n["slug"], "art")
        if art_data(n["slug"]):
            os.makedirs(os.path.join(d, "art"))
            for f in os.listdir(art):
                if f.endswith(".webp"):
                    shutil.copy(os.path.join(art, f), os.path.join(d, "art", f))
        og = os.path.join(ROOT, "novenas", n["slug"], "og.jpg")
        if os.path.exists(og):
            shutil.copy(og, os.path.join(d, "og.jpg"))
        pdf = pdf_path(n)
        if pdf:
            shutil.copy(pdf, os.path.join(d, os.path.basename(pdf)))
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(page(n, "site").replace("../", "../../") if n.get("status") == "held" else page(n, "site"))   # one folder deeper
        print("built", n["slug"], n.get("status"))
    with open(os.path.join(site, "index.html"), "w", encoding="utf-8") as f:
        f.write(library(novenas, search))
    print("built library with", sum(1 for n in novenas if n.get("status") == "published"), "published novenas")
    # the search panel the other pages open from their top bar
    with open(os.path.join(site, "search.json"), "w", encoding="utf-8") as f:
        json.dump(search_index(novenas), f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(site, "search.js"), "w", encoding="utf-8") as f:
        f.write(read(os.path.join(ROOT, "templates", "search.js")).replace("{{RANK_JS}}", RANK_JS))
    build_about(novenas, site)
    for path in LEARN_PAGES:
        os.makedirs(os.path.join(site, path), exist_ok=True)
        with open(os.path.join(site, path, "index.html"), "w", encoding="utf-8") as f:
            f.write(learn(path=path))
    print("built learn:", len(LEARN_PAGES), "pages")
    build_privacy(site)
    build_support(site)
    build_move(novenas, site)
    if any(n.get("status") == "held" for n in novenas):
        with open(os.path.join(site, "preview", "index.html"), "w", encoding="utf-8") as f:
            f.write(previews(novenas))
    with open(os.path.join(site, "404.html"), "w", encoding="utf-8") as f:
        f.write(not_found())
    print("built 404.html")
    os.makedirs(os.path.join(site, "tally"), exist_ok=True)
    with open(os.path.join(site, "tally", "index.html"), "w", encoding="utf-8") as f:
        f.write(tally_page())
    build_seo(novenas, site)
    write_site_imgs(site)
    externalize(site)
    build_sw(site)


def externalize(site):
    """move every inline <style> or <script> block (2 KB or more) that two or more pages repeat word for word into one
    shared file, site/assets/<hash>.css or .js, so a phone downloads it once instead of in every page. Named by content:
    a changed block gets a new name, so a new page never meets an old saved copy. Artifact previews stay self-contained
    (they never pass through here)."""
    d = os.path.join(site, "assets")
    if os.path.isdir(d):
        shutil.rmtree(d)
    pages = []
    for dp, _, fs in sorted(os.walk(site)):
        if "index.html" in fs:
            pages.append(os.path.join(dp, "index.html"))
    block = re.compile(r"<(style|script)>(.*?)</\1>", re.S)
    seen = {}
    texts = {}
    for p in pages:
        texts[p] = read(p)
        for m in block.finditer(texts[p]):
            if len(m.group(2)) >= 2048:
                seen[m.group(0)] = seen.get(m.group(0), 0) + 1
    shared = {}
    for whole, k in seen.items():
        if k < 2:
            continue
        m = block.match(whole)
        ext = "css" if m.group(1) == "style" else "js"
        body = m.group(2).strip("\n") + "\n"
        name = "assets/%s.%s" % (hashlib.sha256(body.encode()).hexdigest()[:10], ext)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(site, name), "w", encoding="utf-8") as f:
            f.write(body)
        shared[whole] = name
    for p in pages:
        up = "../" * (os.path.relpath(p, site).count("/"))
        def swap(m):
            name = shared.get(m.group(0))
            if not name:
                return m.group(0)
            return ('<link rel="stylesheet" href="%s%s">' % (up, name)) if name.endswith(".css") else ('<script src="%s%s"></script>' % (up, name))
        out = block.sub(swap, texts[p])
        if out != texts[p]:
            with open(p, "w", encoding="utf-8") as f:
                f.write(out)
    print("built assets/: %d shared style and script files" % len(shared))


def build_sw(site):
    """site/sw.js: precache every page, image, font and icon (not the link-preview images, the PDFs or the day pictures,
    which a phone keeps only once someone opens or sees one); the version is a hash of them"""
    files, h = [], hashlib.sha256()
    for d, _, fs in sorted(os.walk(site)):
        for f in sorted(fs):
            rel = os.path.relpath(os.path.join(d, f), site).replace(os.sep, "/")
            if f in ("sw.js", "og.png", "og.jpg", "_headers", "_redirects", "robots.txt", "sitemap.xml") or rel.startswith("tally/"):
                continue
            if rel.startswith("preview/"):  # novenas on hold: kept by a phone only once opened
                with open(os.path.join(d, f), "rb") as fh:
                    h.update(rel.encode() + fh.read())
                continue
            # PDFs and the day pictures (<slug>/art/) are not precached: a phone keeps each one once it is opened or
            # seen, so the offline download stays small. They still count in the version, so a changed file reaches phones.
            if f.endswith(".pdf") or rel.split("/")[1:2] == ["art"]:
                with open(os.path.join(d, f), "rb") as fh:
                    h.update(rel.encode() + fh.read())
                continue
            files.append(rel)
            with open(os.path.join(d, f), "rb") as fh:
                h.update(rel.encode() + fh.read())
    t = read(os.path.join(ROOT, "templates", "sw.js"))
    t = t.replace("{{VERSION}}", h.hexdigest()[:12]).replace("{{FILES}}", json.dumps(files)).replace("{{TIMEOUT}}", str(PAGE_TIMEOUT_MS))
    with open(os.path.join(site, "sw.js"), "w", encoding="utf-8") as f:
        f.write(t)
    print("built sw.js:", len(files), "files cached for offline use")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--artifact":
        os.makedirs(os.path.join(ROOT, "out"), exist_ok=True)
        p = os.path.join(ROOT, "out", sys.argv[2].replace("/", "-") + ".html")
        if sys.argv[2] == "404":   # the page for a wrong address
            html_out = not_found("artifact")
        elif sys.argv[2].startswith("learn"):   # a Learn the Faith page: learn, learn/dogma-and-doctrine
            html_out = learn("artifact", sys.argv[2])
        elif sys.argv[2] == "move":
            html_out = move(load_novenas(), "artifact", MOVE_DEMO)
        elif sys.argv[2] == "about":
            html_out = about(load_novenas(), "artifact")
        elif sys.argv[2] == "preview":   # the list of novenas on hold
            html_out = previews(load_novenas(), "artifact")
        else:
            html_out = page([x for x in load_novenas() if x["slug"] == sys.argv[2]][0], "artifact")
        with open(p, "w", encoding="utf-8") as f:
            f.write(html_out)
        print(p, os.path.getsize(p) // 1024, "KB")
    else:
        # --search / --no-search force the library search box on or off (default: on from SEARCH_MIN novenas)
        build_site(True if "--search" in sys.argv else False if "--no-search" in sys.argv else None)
    # every session reads these two files first, so keep them small (see CLAUDE.md)
    for name, limit in (("PROJECT_LOG.md", 20), ("CLAUDE.md", 3)):
        kb = os.path.getsize(os.path.join(ROOT, name)) / 1024
        if kb > limit:
            print("WARNING: %s is %.0f KB (keep it under %d KB; move dated entries to log/)" % (name, kb, limit))
