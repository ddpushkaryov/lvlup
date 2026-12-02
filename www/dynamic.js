// dynamic.js — dynamic maxim + word of the day by date.
// Reuses the same data + byDay() logic as DESIGN_LVLUP_2P.html.
(function () {
  var MAXIMS = [
    "You are not late for this. You are exactly on time.",
    "Calm is not the absence of trouble. It is the presence of you.",
    "Courage is not the absence of fear. It is the decision that something else is more important.",
    "You are not your thoughts. You are the space in which they come and go.",
    "The wound is the place where the Light enters you.",
    "What you can do today, do it.",
    "Small daily improvements over time lead to stunning results.",
    "Stillness is the greatest expression of strength.",
    "You already have what it takes — the rest is just time.",
    "The journey of a thousand miles begins beside your foot."
  ];
  var WORDS = [
    ["present", "you are here, in this exact moment, and it is enough.", "from Latin praesens, 'placed before'"],
    ["grounded", "steady, rooted, unhurried no matter what the day asks.", "from Old English 'grund', 'ground'"],
    ["tender", "soft strength — the kind that does not need to shout.", "from Latin tendere, 'to stretch'"],
    ["widen", "to expand the space around what happens to you.", "from Old English 'widan', 'to make broad'"],
    ["breathe", "the first thing and the last — the reset button.", "from Old English 'bregdan', 'to move quickly'"],
    ["choose", "you are never as powerless as you feel.", "from Old English 'ceosan', 'to pick'"],
    ["slow", "not less — more present.", "from Old English 'slāw', 'weary, calm'"],
    ["enough", "not a destination but the starting point.", "from Old English 'enough', 'sufficient'"],
    ["listen", "to the quiet voice beneath the noise.", "from Old English 'lyssan', 'to hear'"],
    ["rise", "every evening is a small death and a small dawn.", "from Old English 'risan', 'to rise up'"]
  ];

  function byDay(arr) {
    var d = new Date();
    var start = new Date(d.getFullYear(), 0, 0);
    var diff = d.getTime() - start.getTime();
    var dayOfYear = Math.floor(diff / 86400000);
    return arr[dayOfYear % arr.length];
  }

  function setMaxim() {
    var mx = document.getElementById('dyn-maxim');
    if (mx) mx.textContent = '\u201C' + byDay(MAXIMS) + '\u201D';
  }
  function setWord() {
    var wd = document.getElementById('dyn-word');
    if (wd) {
      var w = byDay(WORDS);
      wd.innerHTML = '<b>' + w[0] + '</b><br><span class="w-etym">' + w[2] + '</span><br><span class="w-mean">' + w[1] + '</span>';
    }
  }

  // Affirmation starter for the daily Affirmation zone (v3). Rotates by day so
  // the reader has a prompt to finish in their own words; their own words are
  // saved separately in the "affirmation" field.
  var AFFIRMATIONS = [
    "I am the kind of person who follows through, even when no one is watching.",
    "I am the kind of person who protects my energy and spends it on what matters.",
    "I am the kind of person who speaks up for what I believe, gently.",
    "I am the kind of person who is steady, not because life is easy but because I practice it.",
    "I am the kind of person who begins again without keeping score of every fall.",
    "I am the kind of person who does the small thing today and trusts the rest to time.",
    "I am the kind of person who is learning to be on my own side.",
    "I am the kind of person who lets one day pass without making war on myself.",
    "I am the kind of person who is allowed to go slow and still arrive.",
    "I am the kind of person who keeps a promise I made to myself."
  ];

  function setAffirmation() {
    var el = document.getElementById('aff-line');
    if (el) el.textContent = '\u201C' + byDay(AFFIRMATIONS) + '\u201D';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setMaxim(); setWord(); });
  } else {
    setMaxim(); setWord();
  }
})();
