  /* which novenas a search finds, closest first: the same on the home page and in the search panel (build.py puts this in
     both). items: {title, hay (its search text, normed), first (words that mean this one before the others, from
     "_first" in novenas/search_words.json)}. Small words ("my", "for") are skipped. When no novena has every word, the
     ones with the most of them come back as "close" instead of an empty page; a family word alone is not enough for that */
  var SMALL = /^(a|an|the|and|or|for|to|of|in|on|at|is|am|are|was|be|been|i|i'm|im|i've|my|me|we|our|us|he|she|they|his|her|their|it|this|that|from|about|with|who|have|has|had|just|so|very|feel|feeling|need|help|novena|novenas|prayer|prayers|pray)$/,
      KIN = "(?:grand)?(?:mother|father|mom|mum|dad|parent|husband|wife|son|daughter|brother|sister|friend|baby|child|aunt|uncle|cousin|lola|lolo|nanay|tatay)s?",
      FAMILY = new RegExp("^" + KIN + "$"), LOST_KIN = new RegExp("\\blost (?:my|our|his|her|their) (?=" + KIN + "\\b)", "g"),
      LOST_THING = /\blost (?:my|our|his|her|their) (?!way|purpose|direction|hope|joy|peace)/g;
  function starts(h, w){   /* a word in h starts with w: "dying" is not in "studying" */
    for (var i = h.indexOf(w); i >= 0; i = h.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(h.charAt(i - 1))) return true;
    return false;
  }
  function findNovenas(v, items){
    v = norm(v).replace(LOST_KIN, "died ").replace(LOST_THING, "");   /* "lost my friend" is grief, "lost my job" is about the job: neither is feeling lost */
    var all = v.split(/\s+/).map(function(w){ return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); }).filter(Boolean),
        qw = all.filter(function(w){ return !SMALL.test(w); }), most = 0;
    if (!qw.length) qw = all;
    var got = items.map(function(x, i){
      var r = {i: i, n: 0, near: 0, s: 0};
      qw.forEach(function(w){
        if (x.hay.indexOf(w) < 0) return;
        r.n++;
        if (w.length < 3 || !starts(x.hay, w)) return;
        r.near += FAMILY.test(w) ? .1 : 1; r.s++;
        if (starts(norm(x.title), w)) r.s += 2;
        if (x.first.some(function(f){ return f.indexOf(w) === 0; })) r.s += 3;
      });
      most = Math.max(most, r.near);
      return r;
    });
    var full = qw.length ? got.filter(function(r){ return r.n === qw.length; }) : [],
        list = full.length ? full : got.filter(function(r){ return qw.length > 1 && most >= 1 && r.near === most; });
    list.sort(function(a, b){ return b.s - a.s || a.i - b.i; });
    return {list: list.map(function(r){ return r.i; }), close: !full.length && list.length > 0};
  }
  /* words that may mean someone is in danger: the helpline line (HELP_NOW in build.py) shows with the results */
  function needsHelp(v){ return /suicid|self[\s-]?harm|(kill|hurt|harm|cutt?)(ing)? my ?self|(end|ending|take|taking) (my (own )?life|it all)|(want(ed)? to|wanna) (die|be dead)|(don'?t|do not) want to (live|be alive)|wish i (was|were) dead|magpakamatay|gusto ko(ng| ?na(ng)?)?( po(ng)?)? mamatay|ayoko(ng| ?na(ng)?)?( po(ng)?)? mabuhay/.test(norm(v)); }
