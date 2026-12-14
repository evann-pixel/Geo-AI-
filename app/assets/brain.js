/* Offline brain: small rule-based replies used when no AI service is set up. */
(function () {
  'use strict';

  // Arithmetic parser, so user text is never passed to eval().
  function calculate(src) {
    var t = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
    if (!/^[\d.+\-*/^()%]+$/.test(t) || !/\d[+\-*/^%]|\)[+\-*/^%]/.test(t)) return null;
    var i = 0;
    function expr() {
      var v = term();
      while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + term() : v - term();
      return v;
    }
    function term() {
      var v = unary();
      while (t[i] === '*' || t[i] === '/' || t[i] === '%') {
        var op = t[i++], r = unary();
        v = op === '*' ? v * r : op === '/' ? v / r : v % r;
      }
      return v;
    }
    function unary() {
      if (t[i] === '-') { i++; return -unary(); }
      if (t[i] === '+') { i++; return unary(); }
      var base = atom();
      if (t[i] === '^') { i++; return Math.pow(base, unary()); }
      return base;
    }
    function atom() {
      if (t[i] === '(') {
        i++;
        var v = expr();
        if (t[i++] !== ')') return NaN;
        return v;
      }
      var m = /^(\d+(\.\d*)?|\.\d+)/.exec(t.slice(i));
      if (!m) return NaN;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    var result = expr();
    return i === t.length && isFinite(result) ? +result.toFixed(10) : null;
  }

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  function reply(text, history) {
    var q = text.trim().toLowerCase().replace(/[?!.]+$/, '');
    var m, i;

    var sum = calculate(q.replace(/^(what is|what's|calculate|solve|compute)\s+/, '').replace(/=$/, ''));
    if (sum !== null) return 'The answer is **' + sum + '**.';

    if (/^(stop|nevermind|never mind|cancel|forget it)$/.test(q)) return 'Okay, dropping it. What next?';
    if (/^(hi|hello|hey|yo|kumusta|good (morning|afternoon|evening))\b/.test(q))
      return pick(['Hello! How can I help?', 'Hi there! What are we working on?']);
    if (/how are you/.test(q)) return "I'm running fine. How are you?";
    if (/who are you|your name|what are you/.test(q)) return "I'm **Geo AI**, your chat assistant.";
    if (/\bwhat('s| is) my name\b/.test(q)) {
      for (i = history.length - 1; i >= 0; i--) {
        if (history[i].role !== 'user') continue;
        m = /\b(?:my name is|call me)\s+([\p{L}'-]+)/iu.exec(history[i].content);
        if (m) return 'Your name is ' + m[1] + '.';
      }
      return "You haven't told me in this chat yet.";
    }
    m = /\b(?:my name is|call me)\s+([\p{L}'-]+)/iu.exec(text);
    if (m) return 'Nice to meet you, ' + m[1] + '!';
    if (/\btime\b/.test(q) && /what|current/.test(q)) return "It's " + new Date().toLocaleTimeString() + '.';
    if (/\b(date|day)\b/.test(q) && /what|today/.test(q)) return 'Today is ' + new Date().toDateString() + '.';
    if (/joke/.test(q)) return pick([
      'Why do programmers prefer dark mode? Because light attracts bugs.',
      'I told my phone I needed a break. Now it keeps sending me KitKat ads.',
      'Why was the map so calm? It knew where it stood.'
    ]);
    if (/flip a coin/.test(q)) return pick(['Heads.', 'Tails.']);
    if (/roll (a )?dice|roll a die/.test(q)) return 'You rolled a ' + (1 + Math.floor(Math.random() * 6)) + '.';
    if (/thank/.test(q)) return "You're welcome!";
    if (/^(bye|goodbye|see you)/.test(q)) return 'Goodbye! Come back any time.';
    if (/help|what can you do/.test(q))
      return 'Offline I can:\n- Do math, like `12*(3+4)`\n- Tell the time and date\n- Remember your name in this chat\n- Tell jokes, flip a coin, roll a die\n\nFor real conversations, open **⚙ Settings** and connect an AI service.';

    return "I can't answer that in offline mode. Open **⚙ Settings**, choose an AI service and paste your API key. Or type **help** to see what I can do offline.";
  }

  window.Brain = { reply: reply, calculate: calculate };
})();
