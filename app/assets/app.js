(function () {
  'use strict';

  var PROVIDERS = {
    groq: 'https://api.groq.com/openai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    gemini: 'https://generativelanguage.googleapis.com/v1beta/openai'
  };
  var PERSONA = 'You are Geo AI, a friendly, thoughtful and honest assistant. Answer clearly, ' +
    'say when you are unsure, and ask a short question if a request is ambiguous.';

  var $ = function (id) { return document.getElementById(id); };

  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full */ }
  }

  var cfg = load('geo.cfg', { provider: 'offline', keys: {}, models: {}, url: '', persona: PERSONA });
  var chats = load('geo.chats', []);
  var current = chats[0] || newChat();
  var busy = null; // AbortController or timer handle while replying
  // A reply cut off by closing the app must not stay on the typing dots.
  chats.forEach(function (c) { c.messages.forEach(function (m) { if (!m.content) m.content = '_Stopped._'; }); });

  function newChat() {
    var chat = { id: Date.now(), title: 'New chat', messages: [] };
    chats.unshift(chat);
    return chat;
  }
  function saveChats() { store('geo.chats', chats); }

  /* ---------- Markdown (input is escaped before any tags are added) ---------- */
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function inline(s) {
    return s.split(/(`[^`]+`)/).map(function (part) {
      if (/^`[^`]+`$/.test(part)) return '<code>' + part.slice(1, -1) + '</code>';
      return part
        .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
        .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
    }).join('');
  }
  function markdown(src) {
    return escapeHtml(src).split(/```/).map(function (block, n) {
      if (n % 2) return '<pre><code>' + block.replace(/^[\w+-]*\n/, '') + '</code></pre>';
      var html = '', list = null;
      block.split('\n').forEach(function (line) {
        var item = /^\s*([-*]|\d+\.)\s+(.*)/.exec(line);
        var type = item ? (/\d/.test(item[1]) ? 'ol' : 'ul') : null;
        if (list !== type) {
          if (list) html += '</' + list + '>';
          if (type) html += '<' + type + '>';
          list = type;
        }
        if (item) html += '<li>' + inline(item[2]) + '</li>';
        else if (/^#{1,6}\s/.test(line)) html += '<h3>' + inline(line.replace(/^#+\s/, '')) + '</h3>';
        else if (line.trim()) html += '<p>' + inline(line) + '</p>';
      });
      return html + (list ? '</' + list + '>' : '');
    }).join('');
  }

  /* ---------- Chat view ---------- */
  function copyText(text) {
    if (window.Android) window.Android.copy(text);
    else if (navigator.clipboard) navigator.clipboard.writeText(text);
  }

  function tool(label, action) {
    var b = document.createElement('button');
    b.textContent = label;
    b.onclick = action;
    return b;
  }

  function render() {
    var box = $('messages');
    box.textContent = '';
    if (!current.messages.length) {
      box.innerHTML = '<div class="hello"><b>Hi, I\'m Geo AI</b>Ask me anything.</div>';
      ['Tell me a joke', 'What can you do?', 'What is 24 * 7?'].forEach(function (s) {
        box.firstChild.appendChild(tool(s, function () { send(s); }));
      });
    }
    current.messages.forEach(function (m, i) {
      var div = document.createElement('div');
      div.className = 'msg ' + (m.role === 'user' ? 'user' : 'bot');
      if (m.role === 'user') div.textContent = m.content;
      else {
        div.innerHTML = m.content ? markdown(m.content) : '<span class="dots"><i></i><i></i><i></i></span>';
        if (m.content && !(busy && i === current.messages.length - 1)) {
          var tools = document.createElement('div');
          tools.className = 'tools';
          tools.appendChild(tool('⧉ Copy', function () { copyText(m.content); this.textContent = '✓ Copied'; }));
          if (i === current.messages.length - 1) tools.appendChild(tool('↻ Retry', retry));
          div.appendChild(tools);
        }
      }
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
    $('send').textContent = busy ? '■' : '➤';
    $('send').setAttribute('aria-label', busy ? 'Stop' : 'Send');
    $('status').textContent = cfg.provider === 'offline' ? 'Offline mode' : (cfg.models[cfg.provider] || 'No model chosen');
  }

  function updateLast(text) {
    var bubbles = $('messages').querySelectorAll('.bot');
    var bubble = bubbles[bubbles.length - 1];
    var box = $('messages');
    var atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    if (bubble && text) bubble.innerHTML = markdown(text);
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  /* ---------- Replies ---------- */
  function send(text) {
    text = text.trim();
    if (!text || busy) return;
    if (!current.messages.length) current.title = text.slice(0, 40);
    current.messages.push({ role: 'user', content: text });
    answer();
  }

  function retry() {
    if (busy) return;
    current.messages.pop();
    answer();
  }

  function finish(chat, msg, job) {
    if (busy !== job) return;
    busy = null;
    if (!msg.content) msg.content = '_Stopped._';
    saveChats();
    if (chat === current) render();
  }

  function stop() {
    if (!busy) return;
    var job = busy;
    if (job.abort) job.abort();
    finish(job.chat, job.msg, job);
  }

  function answer() {
    var chat = current;
    var history = chat.messages.slice();
    var msg = { role: 'assistant', content: '' };
    chat.messages.push(msg);

    if (cfg.provider === 'offline') {
      var job = { chat: chat, msg: msg };
      var timer = setTimeout(function () {
        msg.content = window.Brain.reply(history[history.length - 1].content, history.slice(0, -1));
        finish(chat, msg, job);
      }, 450);
      job.abort = function () { clearTimeout(timer); };
      busy = job;
      saveChats();
      render();
      return;
    }

    var controller = new AbortController();
    controller.chat = chat;
    controller.msg = msg;
    busy = controller;
    saveChats();
    render();

    stream(history.slice(-20), controller, function (piece) {
      msg.content += piece;
      if (chat === current && busy === controller) updateLast(msg.content);
    }).then(function () {
      if (!msg.content) msg.content = 'The service sent an empty reply. Try another model.';
    }).catch(function (err) {
      if (err.name !== 'AbortError') msg.content += (msg.content ? '\n\n' : '') + '**Could not get a reply.** ' + err.message;
    }).then(function () { finish(chat, msg, controller); });
  }

  function base(provider, url) {
    return (PROVIDERS[provider] || url || '').replace(/\/+$/, '');
  }

  function explain(res) {
    var hints = { 401: 'Check your API key.', 403: 'Check your API key.', 404: 'Check the model name or server address.', 429: 'Rate limit reached. Wait a moment.' };
    return res.text().then(function (body) {
      var detail = '';
      try {
        var data = JSON.parse(body);
        detail = ((Array.isArray(data) ? data[0] : data).error || {}).message || '';
      } catch (e) { /* not JSON */ }
      throw new Error((hints[res.status] || 'Error ' + res.status + '.') + (detail ? ' ' + detail : ''));
    });
  }

  async function stream(history, controller, onPiece) {
    var model = cfg.models[cfg.provider];
    if (!model) throw new Error('Open Settings and choose a model.');
    var res = await fetch(base(cfg.provider, cfg.url) + '/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (cfg.keys[cfg.provider] || '') },
      body: JSON.stringify({
        model: model,
        stream: true,
        messages: [{ role: 'system', content: cfg.persona }].concat(history.map(function (m) {
          return { role: m.role, content: m.content };
        }))
      })
    });
    if (!res.ok) return explain(res);

    var reader = res.body.getReader(), decoder = new TextDecoder(), buffer = '';
    for (;;) {
      var chunk = await reader.read();
      buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
      var lines = buffer.split('\n');
      buffer = chunk.done ? '' : lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line.indexOf('data:') !== 0 || line === 'data: [DONE]') continue;
        var data = JSON.parse(line.slice(5));
        if (data.error) throw new Error(data.error.message);
        var delta = data.choices && data.choices[0] && data.choices[0].delta;
        if (delta && delta.content) onPiece(delta.content);
      }
      if (chunk.done) return;
    }
  }

  /* ---------- Drawer and settings ---------- */
  function closePanels() {
    $('drawer').hidden = $('settings').hidden = $('shade').hidden = true;
  }

  function showDrawer() {
    var list = $('chatList');
    list.textContent = '';
    chats.forEach(function (chat) {
      var row = document.createElement('div');
      row.className = 'row' + (chat === current ? ' active' : '');
      var open = tool(chat.title, function () { stop(); current = chat; closePanels(); render(); });
      open.className = 'open';
      var del = tool('✕', function () {
        if (!confirm('Delete this chat?')) return;
        stop();
        chats.splice(chats.indexOf(chat), 1);
        if (chat === current) current = chats[0] || newChat();
        saveChats();
        render();
        showDrawer();
      });
      del.className = 'del';
      del.setAttribute('aria-label', 'Delete chat');
      row.appendChild(open);
      row.appendChild(del);
      list.appendChild(row);
    });
    $('drawer').hidden = $('shade').hidden = false;
  }

  // Edits are held in the form and only kept when Save is pressed.
  var draft;
  function showProvider() {
    var p = $('provider').value;
    draft.provider = p;
    $('online').hidden = p === 'offline';
    $('urlRow').hidden = p !== 'custom';
    $('key').value = draft.keys[p] || '';
    $('model').value = draft.models[p] || '';
    $('modelPick').hidden = true;
    $('setMsg').textContent = 'Your key stays on this phone and is sent only to the service you choose.';
  }

  function showSettings() {
    draft = JSON.parse(JSON.stringify(cfg));
    $('provider').value = draft.provider;
    $('url').value = draft.url;
    $('persona').value = draft.persona;
    showProvider();
    $('settings').hidden = false;
  }

  async function loadModels() {
    var p = draft.provider, url = base(p, $('url').value.trim());
    if (!url) { $('setMsg').textContent = 'Enter the server address first.'; return; }
    $('setMsg').textContent = 'Loading…';
    try {
      var res = await fetch(url + '/models', { headers: { Authorization: 'Bearer ' + $('key').value.trim() } });
      if (!res.ok) await explain(res);
      var ids = (await res.json()).data.map(function (m) { return m.id.replace(/^models\//, ''); })
        .filter(function (id) { return !/whisper|tts|embed|guard|image|audio/i.test(id); })
        .sort(function (a, b) { return /:free$/.test(b) - /:free$/.test(a) || a.localeCompare(b); });
      if (draft.provider !== p) return;
      var sel = $('modelPick');
      sel.textContent = '';
      sel.add(new Option('Choose a model (' + ids.length + ')', ''));
      ids.forEach(function (id) { sel.add(new Option(id, id)); });
      sel.hidden = false;
      $('setMsg').textContent = 'Pick a chat model from the list, then Save.';
    } catch (err) {
      $('setMsg').textContent = 'Could not load models. ' + err.message;
    }
  }

  function saveSettings() {
    var p = draft.provider;
    draft.keys[p] = $('key').value.trim();
    draft.models[p] = $('model').value.trim();
    draft.url = $('url').value.trim();
    draft.persona = $('persona').value.trim() || PERSONA;
    stop();
    cfg = draft;
    store('geo.cfg', cfg);
    closePanels();
    render();
  }

  window.handleBack = function () {
    if ($('drawer').hidden && $('settings').hidden) return false;
    closePanels();
    return true;
  };

  var input = $('input');
  function grow() { input.style.height = 'auto'; input.style.height = input.scrollHeight + 2 + 'px'; }
  input.oninput = grow;
  input.onkeydown = function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); $('send').click(); }
  };
  $('send').onclick = function () {
    if (busy) return stop();
    send(input.value);
    input.value = '';
    grow();
  };
  $('newBtn').onclick = function () {
    stop();
    if (current.messages.length) current = newChat();
    closePanels();
    render();
  };
  $('menuBtn').onclick = showDrawer;
  $('setBtn').onclick = showSettings;
  $('shade').onclick = closePanels;
  $('provider').onchange = showProvider;
  $('key').oninput = function () { draft.keys[draft.provider] = this.value.trim(); };
  $('model').oninput = function () { draft.models[draft.provider] = this.value.trim(); };
  $('modelPick').onchange = function () {
    if (this.value) { $('model').value = draft.models[draft.provider] = this.value; }
  };
  $('loadModels').onclick = loadModels;
  $('save').onclick = saveSettings;

  render();
})();
