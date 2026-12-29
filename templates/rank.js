  /* which novenas a search finds, closest first: the same on the home page and in the search panel (build.py puts this in
     both). items: {title, hay (its search text, normed), first (words that mean this one before the others, from
     "_first" in novenas/search_words.json)}. Small words ("my", "for") are skipped. When no novena has every word, the
     ones with the most of them come back as "close" instead of an empty page */
  var SMALL = /^(a|an|the|and|or|for|to|of|in|on|at|is|am|are|was|be|i|i'm|im|i've|my|me|we|our|us|with|who|have|has|had|just|so|very|novena|novenas|prayer|prayers|pray)$/;
  function findNovenas(v, items){
    var all = norm(v).split(/\s+/).map(function(w){ return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); }).filter(Boolean),
        qw = all.filter(function(w){ return !SMALL.test(w); }), most = 0;
    if (!qw.length) qw = all;
    var long = qw.filter(function(w){ return w.length > 2; });
    var got = items.map(function(x, i){
      var tw = norm(x.title).split(/[^\p{L}\p{N}']+/u), r = {i: i, n: 0, near: 0, s: 0};
      qw.forEach(function(w){
        if (x.hay.indexOf(w) < 0) return;
        r.n++; if (w.length > 2) r.near++;
        if (tw.some(function(t){ return t.indexOf(w) === 0; })) r.s += 2;
        if (w.length > 2 && x.first.some(function(f){ return f.indexOf(w) === 0; })) r.s += 3;
      });
      most = Math.max(most, r.near);
      return r;
    });
    var full = qw.length ? got.filter(function(r){ return r.n === qw.length; }) : [],
        list = full.length ? full : got.filter(function(r){ return long.length > 1 && most > 0 && r.near === most; });
    list.sort(function(a, b){ return b.s - a.s || a.i - b.i; });
    return {list: list.map(function(r){ return r.i; }), close: !full.length && list.length > 0};
  }
  /* words that may mean someone is in danger: the helpline line (HELP_NOW in build.py) shows with the results */
  function needsHelp(v){ return /suicid|self[\s-]?harm|(kill|hurt|harm|cut)(ing)? my ?self|end(ing)? (my life|it all)|(want(ed)? to|wanna) die|don'?t want to live|wish i (was|were) dead|magpakamatay|gusto ko(ng| ?nang?)? mamatay/.test(norm(v)); }
