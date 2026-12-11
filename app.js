/* Free Music — r1 creation (2026 refresh)
   sources: 27 SomaFM stations, 5 Radio Paradise mixes, 19 YouTube mixes,
   keyless YouTube search (2 Invidious mirrors + 1 Piped instance),
   lyrics from LRCLIB (keyless), voice + standard QWERTY on-screen keys. */

(function () {
  "use strict";

  /* ── state ─────────────────────────────────────────────── */

  var screen = "browse";
  var prevScreen = "browse";
  var tab = "stations";
  var browseSel = 0;

  var query = "";
  var search = null;
  var more = { busy: false, page: 1, done: false };
  var searchToken = 0;

  var now = null;
  var queue = [];
  var queueIndex = 0;
  var paused = false;

  var ytPlayer = null;
  var ytApiReady = false;
  var ytQueue = [];
  var tick = null;

  var keyMode = "abc";
  var keySel = 0;

  var lyrics = null;      // { synced:[], cur }
  var lyricsFor = null;
  var lyricsToken = 0;
  var lastLyricScroll = 0;

  /* ── elements ──────────────────────────────────────────── */

  var $ = function (id) { return document.getElementById(id); };
  var elBrowse = $("scBrowse"), elSearch = $("scSearch"), elKeys = $("scKeys"), elPlayer = $("scPlayer");
  var listBrowse = $("listBrowse"), listResults = $("listResults");
  var art = $("art"), pTitle = $("pTitle"), pSub = $("pSub"), pSource = $("pSource");
  var pProg = $("pProg"), pBar = $("pBar");
  var icoPlay = $("icoPlay"), icoPause = $("icoPause");
  var radio = $("radio");
  var qtext = $("qtext"), kq = $("kq");
  var hintSearch = $("hintSearch"), hintKeys = $("hintKeys");
  var lyricsBox = $("lyrics");
  var keysBox = $("keys");

  /* ── helpers ───────────────────────────────────────────── */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function dur(n) {
    if (!n || n <= 0) return "";
    var h = Math.floor(n / 3600), m = Math.round((n % 3600) / 60);
    if (h > 0) return h + "h " + m + "m";
    return m + " min";
  }

  function thumb(id) { return "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg"; }

  function show(next) {
    if (next === screen) return;
    if (screen !== "player") prevScreen = screen;
    screen = next;
    var map = { browse: elBrowse, search: elSearch, keys: elKeys, player: elPlayer };
    [elBrowse, elSearch, elKeys, elPlayer].forEach(function (el) { el.classList.remove("on"); });
    map[next].classList.add("on");
  }

  function fetchJSON(url, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 8000);
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function scrollSel(list, idx) {
    var el = list.querySelector('[data-i="' + idx + '"]');
    if (!el) return;
    var lb = list.getBoundingClientRect();
    var rb = el.getBoundingClientRect();
    if (rb.top < lb.top) list.scrollTop += rb.top - lb.top - 2;
    else if (rb.bottom > lb.bottom) list.scrollTop += rb.bottom - lb.bottom + 2;
  }

  /* ── browse ────────────────────────────────────────────── */

  function currentBrowse() {
    if (tab === "stations") {
      return STATIONS.map(function (s) {
        return {
          kind: "station", id: s.id, title: s.t, sub: s.g, img: s.i, sid: s.id,
          urls: ["ice4", "ice6", "ice5", "ice2"].map(function (h) {
            return "https://" + h + ".somafm.com/" + s.id + "-128-aac";
          })
        };
      }).concat(RADIOS.map(function (r) {
        return { kind: "radio", id: r.id, title: r.t, sub: r.s, img: r.i,
                 urls: r.u2 ? [r.u, r.u2] : [r.u] };
      }));
    }
    return MIXES.map(function (m) {
      return { kind: "video", id: m.y, vid: m.y, title: m.t, sub: m.a, img: thumb(m.y) };
    });
  }

  function renderBrowse() {
    var items = currentBrowse();
    if (browseSel >= items.length) browseSel = items.length - 1;
    if (browseSel < 0) browseSel = 0;
    var html = "";
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      html += '<div class="row' + (i === browseSel ? " sel" : "") + '" data-i="' + i + '">' +
        '<img class="thumb" loading="lazy" alt="" src="' + esc(it.img) + '">' +
        '<div class="txt"><div class="name">' + esc(it.title) + '</div>' +
        '<div class="sub">' + esc(it.sub) + '</div></div></div>';
    }
    listBrowse.innerHTML = html;
    scrollSel(listBrowse, browseSel);
  }

  function moveBrowse(d) {
    var items = currentBrowse();
    browseSel = Math.max(0, Math.min(items.length - 1, browseSel + d));
    var rows = listBrowse.querySelectorAll(".row");
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("sel", i === browseSel);
    scrollSel(listBrowse, browseSel);
  }

  /* ── playback ──────────────────────────────────────────── */

  function stopAll() {
    try { radio.pause(); radio.removeAttribute("src"); radio.load(); } catch (e) {}
    destroyYt();
    if (tick) { clearInterval(tick); tick = null; }
  }

  function destroyYt() {
    if (ytPlayer) {
      try { ytPlayer.destroy(); } catch (e) {}
      ytPlayer = null;
    }
    $("ytHost").innerHTML = "";
  }

  function loadYtApi(cb) {
    if (ytApiReady && window.YT && window.YT.Player) { cb(); return; }
    ytQueue.push(cb);
    if (document.getElementById("ytApiScript")) return;
    window.onYouTubeIframeAPIReady = function () {
      ytApiReady = true;
      ytQueue.splice(0).forEach(function (f) { try { f(); } catch (e) {} });
    };
    var s = document.createElement("script");
    s.id = "ytApiScript";
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  }

  function playItem(item, list, index) {
    stopAll();
    now = item;
    queue = list || [item];
    queueIndex = index || 0;
    paused = false;
    drawPlayer();
    show("player");

    if (item.kind === "video") {
      pProg.classList.remove("live");
      pBar.style.width = "0%";
      playVideo(item.vid);
    } else {
      pProg.classList.add("live");
      playStream(item);
      if (item.sid) pollSoma(item.sid);
    }
    loadLyrics(item);
  }

  function playStream(item) {
    var urls = item.urls || [item.url];
    var i = 0;
    function attempt() {
      if (now !== item) return;
      if (i >= urls.length) { setSub("Stream unavailable — try another station."); return; }
      radio.src = urls[i++];
      var p = radio.play();
      if (p && p.catch) p.catch(function () { attempt(); });
    }
    attempt();
  }

  function playVideo(vid) {
    loadYtApi(function () {
      destroyYt();
      var host = document.createElement("div");
      host.id = "ytOne";
      $("ytHost").appendChild(host);
      ytPlayer = new window.YT.Player(host, {
        videoId: vid,
        width: 200,
        height: 120,
        playerVars: { playsinline: 1, rel: 0, controls: 0, origin: location.origin },
        events: {
          onReady: function (e) { try { e.target.playVideo(); } catch (err) {} },
          onStateChange: function (e) {
            if (e.data === 1) { paused = false; setPlayIcon(); }
            if (e.data === 2) { paused = true; setPlayIcon(); }
            if (e.data === 0) { next(); }
          },
          onError: function () { setSub("This video will not embed — pick another result."); }
        }
      });
      if (tick) clearInterval(tick);
      tick = setInterval(onTick, 400);
    });
  }

  function onTick() {
    if (!ytPlayer || !ytPlayer.getCurrentTime) return;
    var t = 0, d = 0;
    try {
      t = ytPlayer.getCurrentTime() || 0;
      d = ytPlayer.getDuration() || 0;
    } catch (e) { return; }
    if (d > 0) pBar.style.width = Math.min(100, (t / d) * 100).toFixed(1) + "%";
    if (lyrics && lyrics.synced.length) highlight(t);
  }

  function pollSoma(id) {
    var n = 0;
    function once() {
      if (!now || now.kind !== "station") return;
      fetchJSON("https://somafm.com/songs/" + id + ".json", 8000)
        .then(function (j) {
          var s = j && j.songs && j.songs[0];
          if (!s || !now || now.kind !== "station") return;
          var line = (s.artist ? s.artist + " — " : "") + s.title;
          setSub(line);
          if (lyricsFor === now) fetchLyrics(now, s.artist, s.title, 0);
        })
        .catch(function () {});
    }
    once();
    var iv = setInterval(function () {
      n++;
      if (!now || now.kind !== "station" || n > 60) { clearInterval(iv); return; }
      once();
    }, 20000);
  }

  function setSub(t) { pSub.textContent = t || ""; }

  function drawPlayer() {
    if (!now) return;
    pTitle.textContent = now.title;
    setSub(now.sub || "");
    pSource.textContent = now.kind === "video"
      ? (now.fromSearch ? "YouTube search" : "YouTube")
      : (now.kind === "station" ? "SomaFM" : "Radio Paradise");
    art.classList.remove("in");
    art.removeAttribute("src");
    var probe = new Image();
    probe.onload = function () { art.src = now.img; art.classList.add("in"); };
    probe.onerror = function () { art.classList.add("in"); };
    probe.src = now.img;
    setPlayIcon();
  }

  function setPlayIcon() {
    icoPlay.classList.toggle("hidden", !paused);
    icoPause.classList.toggle("hidden", paused);
  }

  function togglePlay() {
    if (!now) return;
    if (now.kind === "video") {
      if (!ytPlayer) return;
      try {
        if (paused) { ytPlayer.playVideo(); paused = false; }
        else { ytPlayer.pauseVideo(); paused = true; }
      } catch (e) {}
    } else {
      if (paused) { radio.play().catch(function () {}); paused = false; }
      else { radio.pause(); paused = true; }
    }
    setPlayIcon();
  }

  function next() { step(1); }
  function prev() { step(-1); }

  function step(d) {
    if (!queue.length) return;
    var i = (queueIndex + d + queue.length) % queue.length;
    queueIndex = i;
    playItem(queue[i], queue, i);
  }

  /* ── lyrics (LRCLIB, no key) ───────────────────────────── */

  function setLyricsState(text) {
    lyrics = null;
    lyricsBox.scrollTop = 0;
    lyricsBox.className = "lyrics msg";
    lyricsBox.innerHTML = '<p class="lstate">' + esc(text) + "</p>";
  }

  function splitTitle(raw) {
    var t = String(raw || "").replace(/\s+/g, " ").trim();
    t = t.replace(/[\(\[][^\)\]]*(official|video|audio|lyric|visuali[sz]er|hd|4k|remaster|live|mv|m\/v|performance)[^\)\]]*[\)\]]/gi, " ");
    t = t.replace(/\b(feat\.?|ft\.?|featuring)\s+[^\[\]\(\)\|]+/gi, " ");
    var bits = t.split(/\s+[-–—]\s+|\s*\|\s*/);
    var artist = "", track = t;
    if (bits.length >= 2) {
      artist = bits[0];
      track = bits.slice(1).join(" - ");
    }
    return { artist: artist.trim(), track: track.replace(/\s+/g, " ").trim() };
  }

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[’'`]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function parseSynced(txt) {
    var out = [], lines = String(txt).split("\n");
    for (var i = 0; i < lines.length; i++) {
      var m = /^\[(\d+):(\d+)(?:[.:](\d+))?\]\s*(.*)$/.exec(lines[i]);
      if (m) {
        var sec = (+m[1]) * 60 + (+m[2]) + (m[3] ? parseFloat("0." + m[3]) : 0);
        out.push({ t: sec, s: m[4] });
      }
    }
    return out;
  }

  function loadLyrics(item) {
    lyricsFor = item;
    lyricsToken++;
    lyricsBox.innerHTML = "";
    if (!item) { setLyricsState("Nothing playing."); return; }
    if (item.kind === "radio") {
      setLyricsState("Live mix — Radio Paradise does not name each track to this app without a key, so there are no lyrics here.");
      return;
    }
    if (item.kind === "station") {
      setLyricsState("Waiting for the station to name the track that is playing…");
      return; // pollSoma calls fetchLyrics when the song is known
    }
    if (item.kind === "video" && !item.fromSearch) {
      setLyricsState("A long mix of many tracks — lyrics only work for a single song from search.");
      return;
    }
    var parts = splitTitle(item.title);
    if (!parts.track) { setLyricsState("No lyrics — this title does not name a song."); return; }
    fetchLyrics(item, parts.artist, parts.track, item.secs || 0);
  }

  function fetchLyrics(item, artist, track, secs) {
    var token = ++lyricsToken;
    lyricsFor = item;
    if (!track) { setLyricsState("No lyrics for this track."); return; }
    var q = encodeURIComponent((artist ? artist + " " : "") + track);
    setLyricsState("Looking for lyrics…");

    fetchJSON("https://lrclib.net/api/search?q=" + q, 9000)
      .then(function (list) {
        if (token !== lyricsToken) return;
        var best = pickLyric(list, artist, track, secs);
        if (!best) { setLyricsState('No lyrics found for "' + track + '".'); return; }
        renderLyrics(best, item);
      })
      .catch(function () {
        if (token !== lyricsToken) return;
        setLyricsState("The lyrics service did not answer. Tap the round arrow up top to retry.");
      });
  }

  function pickLyric(list, artist, track, secs) {
    if (!Array.isArray(list) || !list.length) return null;
    var nt = norm(track), na = norm(artist);
    var best = null, bestScore = 0;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (!x || x.instrumental) continue;
      if (!x.plainLyrics && !x.syncedLyrics) continue;
      var xt = norm(x.trackName), xa = norm(x.artistName);
      var sc = 0;
      if (xt === nt) sc += 5;
      else if (nt && (xt.indexOf(nt) >= 0 || nt.indexOf(xt) >= 0)) sc += 2;
      if (na && (xa === na || xa.indexOf(na) >= 0 || na.indexOf(xa) >= 0)) sc += 4;
      if (secs && x.duration) {
        var diff = Math.abs(x.duration - secs);
        if (diff <= 4) sc += 3;
        else if (diff > 45) sc -= 2;
      }
      if (x.syncedLyrics) sc += 1;
      if (sc > bestScore) { bestScore = sc; best = x; }
    }
    return bestScore >= 3 ? best : null;
  }

  function renderLyrics(x, item) {
    var synced = x.syncedLyrics ? parseSynced(x.syncedLyrics) : [];
    var plain = x.plainLyrics || "";
    var timed = item.kind === "video" && synced.length > 3;
    lyrics = { synced: timed ? synced : [], cur: -1 };

    var head = timed ? "Lyrics · follows the song"
      : item.kind === "station" ? "Lyrics · live radio, not timed"
      : "Lyrics";

    var html = '<p class="lhead">' + esc(head) + "</p>";
    if (timed) {
      for (var i = 0; i < synced.length; i++) {
        if (!synced[i].s.trim()) continue;
        html += '<p data-l="' + i + '">' + esc(synced[i].s) + "</p>";
      }
    } else if (plain) {
      var rows = plain.split("\n");
      for (var j = 0; j < rows.length; j++) {
        if (!rows[j].trim()) continue;
        html += "<p>" + esc(rows[j]) + "</p>";
      }
    } else if (synced.length) {
      for (var k = 0; k < synced.length; k++) {
        if (!synced[k].s.trim()) continue;
        html += "<p>" + esc(synced[k].s) + "</p>";
      }
    } else {
      setLyricsState("This track has no lyric sheet on file.");
      return;
    }
    lyricsBox.innerHTML = html;
    lyricsBox.className = "lyrics";
    lyricsBox.scrollTop = 0;
  }

  function highlight(t) {
    var arr = lyrics.synced, idx = -1;
    for (var i = 0; i < arr.length; i++) { if (arr[i].t <= t + 0.3) idx = i; else break; }
    if (idx < 0 || idx === lyrics.cur) return;
    lyrics.cur = idx;
    var ps = lyricsBox.querySelectorAll("p[data-l]");
    for (var j = 0; j < ps.length; j++) {
      ps[j].classList.toggle("cur", +ps[j].getAttribute("data-l") === idx);
    }
    var el = lyricsBox.querySelector('[data-l="' + idx + '"]');
    if (el && Date.now() - lastLyricScroll > 4000) {
      var lb = lyricsBox.getBoundingClientRect(), rb = el.getBoundingClientRect();
      if (rb.top < lb.top + 24 || rb.bottom > lb.bottom - 24) {
        lyricsBox.scrollTop += (rb.top - lb.top) - lb.height * 0.35;
      }
    }
  }

  /* ── search ────────────────────────────────────────────── */

  var CHIPS = ["lofi", "jazz", "piano", "synthwave", "rain", "guitar", "hip hop", "classical"];

  function renderChips() {
    var html = "";
    for (var i = 0; i < CHIPS.length; i++) {
      html += '<button class="chip" data-c="' + i + '">' + esc(CHIPS[i]) + "</button>";
    }
    $("chips").innerHTML = html;
  }

  function paintQuery() {
    if (!query) {
      qtext.textContent = "Search a song";
      qtext.className = "qempty";
      kq.textContent = "Search a song";
      kq.className = "qempty";
    } else {
      qtext.className = "";
      qtext.textContent = query;
      kq.className = "";
      kq.textContent = query;
    }
  }

  function setStatus(t) { hintSearch.textContent = t || "wheel · move  side · play"; }

  function sourceURL(src, q, page) {
    var enc = encodeURIComponent(q);
    if (src.kind === "invidious") {
      return src.base + "/api/v1/search?q=" + enc + "&type=video&page=" + page;
    }
    return src.base + "/search?q=" + enc + "&filter=videos";
  }

  function normalise(src, raw) {
    var out = [];
    if (src.kind === "invidious") {
      if (!Array.isArray(raw)) return out;
      for (var i = 0; i < raw.length; i++) {
        var v = raw[i];
        if (!v || !v.videoId || !v.title || v.liveNow) continue;
        out.push({
          kind: "video", id: v.videoId, vid: v.videoId, fromSearch: true,
          title: v.title,
          sub: (v.author || "") + (v.lengthSeconds ? " · " + dur(v.lengthSeconds) : ""),
          img: thumb(v.videoId), secs: v.lengthSeconds || 0
        });
      }
    } else {
      var items = (raw && raw.items) || [];
      for (var j = 0; j < items.length; j++) {
        var p = items[j];
        if (!p || p.type !== "stream" || !p.url) continue;
        var m = /[?&]v=([A-Za-z0-9_-]{6,})/.exec(p.url);
        if (!m) continue;
        var secs = p.duration > 0 ? p.duration : 0;
        out.push({
          kind: "video", id: m[1], vid: m[1], fromSearch: true,
          title: p.title || "",
          sub: (p.uploaderName || "") + (secs ? " · " + dur(secs) : ""),
          img: thumb(m[1]), secs: secs
        });
      }
    }
    return out;
  }

  function mergeInto(items, got) {
    var seen = {};
    for (var i = 0; i < items.length; i++) seen[items[i].id] = 1;
    for (var j = 0; j < got.length; j++) {
      if (!seen[got[j].id]) { seen[got[j].id] = 1; items.push(got[j]); }
    }
  }

  function runSearch(q) {
    query = q;
    paintQuery();
    var token = ++searchToken;
    search = { q: q, items: [], sel: 0, pending: SEARCH_SOURCES.length, failed: 0, answered: 0 };
    more = { busy: false, page: 1, done: false };

    listResults.innerHTML = '<div class="state"><div class="spin"></div>Searching for “' + esc(q) + '”…</div>';
    setStatus("searching…");

    SEARCH_SOURCES.forEach(function (src) {
      fetchJSON(sourceURL(src, q, 1), 9000)
        .then(function (raw) {
          if (token !== searchToken) return;
          search.pending--;
          search.answered++;
          var got = normalise(src, raw);
          if (got.length) mergeInto(search.items, got);
          settle(token);
        })
        .catch(function () {
          if (token !== searchToken) return;
          search.pending--;
          search.failed++;
          settle(token);
        });
    });
  }

  function settle(token) {
    if (token !== searchToken) return;
    if (search.items.length) {
      renderResults();
      setStatus(search.pending > 0
        ? "searching… " + search.items.length + " so far"
        : search.items.length + " results · wheel to browse");
      return;
    }
    if (search.pending > 0) return;
    if (!search.answered) {
      listResults.innerHTML = '<div class="state"><b>Search is not answering</b>' +
        "The free YouTube mirrors did not reply. Stations and mixes still play." +
        '<br><button id="retrySearch">Try again</button></div>';
      var b = $("retrySearch");
      if (b) b.addEventListener("click", function () { runSearch(search.q); });
      setStatus("no answer — tap try again");
    } else {
      listResults.innerHTML = '<div class="state"><b>No results</b>' +
        "Nothing came back for “" + esc(search.q) + "”.<br>Try fewer words or another spelling.</div>";
      setStatus("no results");
    }
  }

  function renderResults() {
    if (!search.items.length) return;
    if (search.sel >= search.items.length) search.sel = search.items.length - 1;
    var html = "";
    for (var i = 0; i < search.items.length; i++) {
      var it = search.items[i];
      html += '<div class="row' + (i === search.sel ? " sel" : "") + '" data-i="' + i + '">' +
        '<img class="thumb" loading="lazy" alt="" src="' + esc(it.img) + '">' +
        '<div class="txt"><div class="name">' + esc(it.title) + '</div>' +
        '<div class="sub">' + esc(it.sub) + '</div></div></div>';
    }
    if (!more.done) {
      html += '<button class="more" id="btnMore">' + (more.busy ? "Loading more…" : "More results") + "</button>";
    }
    listResults.innerHTML = html;
    var mb = $("btnMore");
    if (mb) mb.addEventListener("click", loadMore);
    scrollSel(listResults, search.sel);
  }

  function loadMore() {
    if (more.busy || !search) return;
    more.busy = true;
    var token = searchToken;
    var page = ++more.page;
    var inv = SEARCH_SOURCES.filter(function (s) { return s.kind === "invidious"; });
    var got = 0;
    renderResults();

    var left = inv.length;
    inv.forEach(function (src) {
      fetchJSON(sourceURL(src, search.q, page), 9000)
        .then(function (raw) {
          if (token !== searchToken) return;
          var list = normalise(src, raw);
          if (list.length) { mergeInto(search.items, list); got += list.length; }
        })
        .catch(function () {})
        .then(function () {
          if (token !== searchToken) return;
          left--;
          if (left > 0) return;
          more.busy = false;
          if (!got) {
            more.done = true;
            setStatus("that is all the mirrors have");
          } else {
            setStatus(search.items.length + " results");
          }
          renderResults();
        });
    });
  }

  function moveResult(d) {
    if (!search || !search.items.length) return;
    search.sel = Math.max(0, Math.min(search.items.length - 1, search.sel + d));
    var rows = listResults.querySelectorAll(".row");
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("sel", i === search.sel);
    scrollSel(listResults, search.sel);
  }

  /* ── keyboard (standard QWERTY) ────────────────────────── */

  var LAYOUT = {
    abc: [
      "qwertyuiop",
      "asdfghjkl",
      "zxcvbnm-",
      ["123", "space", "del", "go"]
    ],
    num: [
      "1234567890",
      "@#$%&*-+()",
      "\"':;!?/,.",
      ["abc", "space", "del", "go"]
    ]
  };
  var FN_LABEL = { "123": "123", abc: "abc", space: "space", del: "del", go: "go" };

  function flatKeys() {
    var rows = LAYOUT[keyMode], flat = [], r, c;
    for (r = 0; r < rows.length; r++) {
      for (c = 0; c < rows[r].length; c++) {
        if (typeof rows[r] === "string") flat.push({ ch: rows[r][c] });
        else flat.push({ fn: rows[r][c] });
      }
    }
    return flat;
  }

  function flatIndex(r, c) {
    var rows = LAYOUT[keyMode], n = 0;
    for (var i = 0; i < r; i++) n += rows[i].length;
    return n + c;
  }

  function renderKeys() {
    var rows = LAYOUT[keyMode], html = "", r, c;
    for (r = 0; r < rows.length; r++) {
      var cls = "krow" + (r === 1 || r === 2 ? " r2" : r === 3 ? " low" : "");
      html += '<div class="' + cls + '">';
      if (typeof rows[r] === "string") {
        for (c = 0; c < rows[r].length; c++) {
          var i1 = flatIndex(r, c);
          html += '<button class="key' + (i1 === keySel ? " sel" : "") + '" data-k="' + i1 + '">' +
            esc(rows[r][c]) + "</button>";
        }
      } else {
        for (c = 0; c < rows[r].length; c++) {
          var f = rows[r][c], i2 = flatIndex(r, c);
          var cls2 = "key fn" + (f === "go" ? " go" : "") + (f === "space" ? " sp" : "") +
            (i2 === keySel ? " sel" : "");
          html += '<button class="' + cls2 + '" data-k="' + i2 + '">' +
            (f === "space" ? "space" : esc(FN_LABEL[f])) + "</button>";
        }
      }
      html += "</div>";
    }
    keysBox.innerHTML = html;
  }

  function paintKeySel() {
    var all = keysBox.querySelectorAll(".key");
    for (var i = 0; i < all.length; i++) all[i].classList.toggle("sel", i === keySel);
  }

  function moveKey(d) {
    var total = flatKeys().length;
    keySel = (keySel + d + total) % total;
    paintKeySel();
  }

  function pressKey(idx) {
    var k = flatKeys()[idx];
    if (!k) return;
    if (k.fn) {
      if (k.fn === "go") { doGo(); return; }
      if (k.fn === "del") { query = query.slice(0, -1); paintQuery(); return; }
      if (k.fn === "space") {
        if (!query) return;
        if (!/\s$/.test(query)) query += " ";
        paintQuery();
        return;
      }
      keyMode = k.fn === "123" ? "num" : "abc";
      keySel = 0;
      renderKeys();
      return;
    }
    if (k.ch) {
      if (query.length < 64) query += k.ch;
      paintQuery();
    }
  }

  function doGo() {
    var q = query.trim();
    if (!q) { hintKeys.textContent = "type a song name first"; return; }
    hintKeys.textContent = "wheel · move  side · type";
    show("search");
    runSearch(q);
  }

  /* ── voice ─────────────────────────────────────────────── */

  var listening = false;

  function voiceStart() {
    if (screen !== "search" && screen !== "keys") return;
    if (typeof CreationVoiceHandler === "undefined") {
      hintKeys.textContent = "voice needs the r1 side button";
      return;
    }
    listening = true;
    hintKeys.textContent = "listening… release to search";
    hintKeys.classList.add("listening");
    if (screen === "search") setStatus("listening…");
    try { CreationVoiceHandler.postMessage("start"); } catch (e) {}
  }

  function voiceStop() {
    if (!listening) return;
    listening = false;
    hintKeys.textContent = "wheel · move  side · type";
    hintKeys.classList.remove("listening");
    setStatus("");
    try { CreationVoiceHandler.postMessage("stop"); } catch (e) {}
  }

  window.onPluginMessage = function (data) {
    if (!data) return;
    if (data.type === "sttEnded" && data.transcript) {
      var q = String(data.transcript).trim();
      if (!q) return;
      query = q;
      paintQuery();
      show("search");
      runSearch(q);
    }
  };

  /* ── hardware events ───────────────────────────────────── */

  window.addEventListener("scrollUp", function () {
    if (screen === "browse") moveBrowse(-1);
    else if (screen === "search") moveResult(-1);
    else if (screen === "keys") moveKey(-1);
    else if (screen === "player") { lastLyricScroll = Date.now(); lyricsBox.scrollTop -= 40; }
  });

  window.addEventListener("scrollDown", function () {
    if (screen === "browse") moveBrowse(1);
    else if (screen === "search") moveResult(1);
    else if (screen === "keys") moveKey(1);
    else if (screen === "player") { lastLyricScroll = Date.now(); lyricsBox.scrollTop += 40; }
  });

  window.addEventListener("sideClick", function () {
    if (screen === "browse") {
      var items = currentBrowse();
      if (items[browseSel]) playItem(items[browseSel], items, browseSel);
    } else if (screen === "search") {
      if (search && search.items[search.sel]) playItem(search.items[search.sel], search.items, search.sel);
    } else if (screen === "keys") {
      pressKey(keySel);
    } else if (screen === "player") {
      togglePlay();
    }
  });

  window.addEventListener("longPressStart", voiceStart);
  window.addEventListener("longPressEnd", voiceStop);

  /* ── taps ──────────────────────────────────────────────── */

  $("btnSearch").addEventListener("click", function () {
    renderChips();
    paintQuery();
    if (search && search.items.length) renderResults();
    else {
      listResults.innerHTML = '<div class="state"><b>Find a song</b>' +
        "Tap the bar to type, hold the side button to speak, or pick a mood below.</div>";
      setStatus("");
    }
    show("search");
  });

  $("btnSearchBack").addEventListener("click", function () { show("browse"); });

  $("btnClose").addEventListener("click", function () {
    show(prevScreen === "search" ? "search" : "browse");
  });

  $("querybar").addEventListener("click", function () {
    if (!keysBox.children.length) renderKeys();
    paintQuery();
    show("keys");
  });

  $("kBack").addEventListener("click", function () {
    hintKeys.textContent = "wheel · move  side · type";
    show("search");
  });

  $("kVoice").addEventListener("click", function () {
    if (listening) voiceStop(); else voiceStart();
  });

  $("btnRetryLyrics").addEventListener("click", function () {
    if (!now) return;
    if (now.kind === "station") {
      setLyricsState("Looking for the station's current track…");
      pollSoma(now.sid);
    } else loadLyrics(now);
  });

  $("btnPlay").addEventListener("click", togglePlay);
  $("btnNext").addEventListener("click", next);
  $("btnPrev").addEventListener("click", prev);

  document.querySelectorAll(".tab").forEach(function (b) {
    b.addEventListener("click", function () {
      tab = b.getAttribute("data-tab");
      document.querySelectorAll(".tab").forEach(function (x) { x.classList.toggle("on", x === b); });
      browseSel = 0;
      renderBrowse();
    });
  });

  listBrowse.addEventListener("click", function (e) {
    var row = e.target.closest(".row");
    if (!row) return;
    var i = +row.getAttribute("data-i");
    browseSel = i;
    var items = currentBrowse();
    playItem(items[i], items, i);
  });

  listResults.addEventListener("click", function (e) {
    var row = e.target.closest(".row");
    if (!row || !search) return;
    var i = +row.getAttribute("data-i");
    search.sel = i;
    playItem(search.items[i], search.items, i);
  });

  $("chips").addEventListener("click", function (e) {
    var c = e.target.closest(".chip");
    if (!c) return;
    query = CHIPS[+c.getAttribute("data-c")];
    paintQuery();
    runSearch(query);
  });

  keysBox.addEventListener("click", function (e) {
    var k = e.target.closest(".key");
    if (!k) return;
    keySel = +k.getAttribute("data-k");
    pressKey(keySel);
  });

  lyricsBox.addEventListener("scroll", function () { lastLyricScroll = Date.now(); });

  /* physical keyboard — desktop testing */
  window.addEventListener("keydown", function (e) {
    if (screen === "player") {
      if (e.key === " ") { togglePlay(); e.preventDefault(); }
      else if (e.key === "ArrowDown") { lastLyricScroll = Date.now(); lyricsBox.scrollTop += 40; e.preventDefault(); }
      else if (e.key === "ArrowUp") { lastLyricScroll = Date.now(); lyricsBox.scrollTop -= 40; e.preventDefault(); }
      else if (e.key === "Escape") show(prevScreen === "search" ? "search" : "browse");
      return;
    }
    if (screen !== "search" && screen !== "keys") return;
    if (e.key === "Enter") { doGo(); e.preventDefault(); return; }
    if (e.key === "Backspace") { query = query.slice(0, -1); paintQuery(); e.preventDefault(); return; }
    if (e.key === "Escape") { show(screen === "keys" ? "search" : "browse"); return; }
    if (e.key.length === 1) { query = (query + e.key).slice(0, 64); paintQuery(); e.preventDefault(); }
  });

  /* ── boot ──────────────────────────────────────────────── */

  function boot() {
    renderBrowse();
    renderChips();
    paintQuery();
    show("browse");
    var b = document.createElement("div");
    b.id = "boot";
    b.innerHTML = "<span>Free Music</span>";
    document.body.appendChild(b);
    setTimeout(function () {
      b.classList.add("gone");
      setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 500);
    }, 260);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.__r1 = {
    playItem: playItem, currentBrowse: currentBrowse, runSearch: runSearch,
    pressKey: pressKey, show: show,
    setQuery: function (q) { query = q; paintQuery(); paintKeySel(); },
    getScreen: function () { return screen; },
    getNow: function () { return now; },
    getSearch: function () { return search; },
    getLyrics: function () { return lyrics; },
    seekTo: function (t) { try { if (ytPlayer && ytPlayer.seekTo) ytPlayer.seekTo(t, true); } catch (e) {} }
  };
})();
