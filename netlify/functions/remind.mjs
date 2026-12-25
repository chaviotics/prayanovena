/* The calendar file behind "Add to calendar" on a novena page (templates/novena.html, "rem"):

     /remind/healing.ics?start=2026-12-25&time=20:45&days=8[&name=0][&app=1]

   answers with one event that repeats daily until Day 9. It has to come from an https address: iPhones ignore a calendar
   file made inside the page (blob: and data: links), and only offer to add one that is shown "inline". Nothing is stored
   or logged here. This is the site's only code that runs on a server; everything else is plain files in site/.

   - The title names the novena, but never a day: one repeating event has one title, and it must stay right after a
     missed day. name=0 leaves the name out, for shared calendars, and links to the home page instead,
     which lists it under "Continue praying".
   - The words match rmTitle and rmLinks in the page. Titles and saints come from netlify/novenas.mjs, which tools/build.py writes.
   - Times have no time zone on purpose ("floating"), so 8:45 PM stays 8:45 PM when the person travels.
   - The same choice gives the same UID, so tapping twice doesn't add a second reminder where the calendar checks it.
   - app=1 comes from the iPhone home-screen app: a link would open Safari, which can't see the progress kept in the app. */
import NOVENAS from "../novenas.mjs";

const SITE = "https://prayanovena.com";

const text = (s) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
/* a line may hold 75 bytes; longer ones continue on the next line after a space (RFC 5545, 3.1) */
function fold(line) {
  let out = "", size = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (size + b > 74) { out += "\r\n "; size = 1; }
    out += ch; size += b;
  }
  return out;
}

/* a page with a way back: the home-screen app has no Back button */
const sorry = (slug) => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Calendar reminder</title>
<body style="font:18px/1.5 Georgia,serif;max-width:32em;margin:15vh auto;padding:0 20px"><h1 style="font-size:26px">This calendar link is incomplete</h1><p>Please go back and add the reminder again.</p><p><a href="/${slug ? slug + "/" : ""}">Back to ${slug ? "the novena" : "all novenas"}</a></p></body></html>`,
  { status: 400, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });

export default (req) => {
  const url = new URL(req.url), q = url.searchParams;
  const slug = /^\/remind\/([a-z0-9-]{1,60})\.ics$/.exec(url.pathname)?.[1];
  const d = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(q.get("start") || ""), t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(q.get("time") || "");
  const days = /^[1-9]$/.test(q.get("days") || "") ? +q.get("days") : 0;
  const real = d && new Date(Date.UTC(+d[1], d[2] - 1, +d[3])).toISOString().slice(0, 10) === d[0];   /* no February 30 */
  const novena = Object.hasOwn(NOVENAS, slug || "") && NOVENAS[slug];
  if (!novena || !real || !t || !days) return sorry(novena && slug);

  const day = d[1] + d[2] + d[3], app = q.get("app") === "1", named = q.get("name") !== "0", page = named ? `${SITE}/${slug}/` : `${SITE}/`;
  const title = "🕯️ " + (named ? "Pray the " + novena.title : "Pray my novena");
  const notes = "📖 " + (app ? "Open Pray a Novena from your home screen (about 10 minutes)" : `Open today’s prayer (about 10 minutes)\n${page}`)
    + (named ? `\n\n🙏 With the prayers of ${novena.saints}` : "") + "\n\n🤍 Missed a day? Simply pick up where you left off.";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pray a Novena//prayanovena.com//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${named ? slug : "novena"}-${day}-${t[1]}${t[2]}-${days}@prayanovena.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART:${day}T${t[1]}${t[2]}00`, "DURATION:PT15M",
    ...(days > 1 ? [`RRULE:FREQ=DAILY;COUNT=${days}`] : []),
    `SUMMARY:${text(title)}`, `DESCRIPTION:${text(notes)}`, ...(app ? [] : [`URL:${page}`]),
    "TRANSP:TRANSPARENT", "CLASS:PRIVATE",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(title)}`, "TRIGGER:PT0S", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new Response(lines.map(fold).join("\r\n") + "\r\n", { headers: {
    "content-type": "text/calendar; charset=utf-8",
    "content-disposition": 'inline; filename="pray-my-novena.ics"',
    "cache-control": "private, no-cache", "x-content-type-options": "nosniff", "x-robots-tag": "noindex",
  } });
};

export const config = { path: "/remind/*", method: "GET" };
