  /* the dates of a novena tied to a time of year (novenas/seasons.json says how the rules read), for the season that is on
     or comes next as of iso: {from, start, end, last}, YYYY-MM-DD. "from" is 10 days before the start (or S.lead days),
     when the home page's In season card first shows; "last" is the last day the season counts as on */
  function seasonDates(S, iso){
    function out(y, m, d, k){ return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10); }
    function day(rule, y, more){
      var r = /^(?:easter|(\d\d)-(?:sun(\d)|(\d\d)))([+-]\d+)?$/.exec(rule), k = +(r[4] || 0) + (more || 0);
      if (r[3]) return out(y, +r[1], +r[3], k);
      if (r[2]) return out(y, +r[1], 1 + (7 - new Date(Date.UTC(y, r[1] - 1, 1)).getUTCDay()) % 7 + 7 * (r[2] - 1), k);
      /* Easter Sunday, Gregorian calendar (Meeus/Jones/Butcher) */
      var a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
          l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
      return out(y, Math.floor(n / 31), n % 31 + 1, k);
    }
    for (var y = +iso.slice(0, 4), last; ; y++){
      last = day(S.end || S.last, y);
      if (last >= iso) return {from: day(S.start, y, -(S.lead || 10)), start: day(S.start, y), end: S.end ? last : null, last: last};
    }
  }
