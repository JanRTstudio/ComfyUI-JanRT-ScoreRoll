// Score Roll node UI: the roll, a play button, key / tempo buttons and a minor/major switch per section.
// Edits are applied by the server (/janrt/scoreroll/apply), the same code the node runs, so the preview plays the
// score Generate Music will get. The buttons write the hidden `edits` widget; Run sends it.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import "./scoreroll.js";

const NODE = "JanRTScoreRoll";
const CSS = `
.jsr { display: flex; flex-direction: column; gap: 6px; width: 100%; height: 100%; box-sizing: border-box;
  font: 12px/1.3 "Inter", "Segoe UI", system-ui, sans-serif; color: #d8d4e4; }
.jsr-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.jsr button { background: #2a2733; color: #e8e4f2; border: 1px solid #3b3746; border-radius: 6px; padding: 3px 9px;
  font: inherit; cursor: pointer; }
.jsr button:hover { background: #363242; }
.jsr button:disabled { opacity: .4; cursor: default; }
.jsr .jsr-play { min-width: 62px; background: #3a3156; border-color: #5a4c86; }
.jsr .jsr-grp { display: flex; align-items: center; gap: 3px; padding: 2px 6px; border-radius: 7px; background: #1d1b23; }
.jsr .jsr-lab { color: #8d879c; margin-right: 2px; }
.jsr .jsr-val { min-width: 64px; text-align: center; color: #fff; font-variant-numeric: tabular-nums; }
.jsr .jsr-changed { color: #ffbe76; }
.jsr .jsr-time { color: #8d879c; font-variant-numeric: tabular-nums; margin-left: auto; }
.jsr canvas { flex: 1 1 0; height: 0; min-height: 160px; width: 100%; display: block; border-radius: 8px; background: #0e0d12;
  border: 1px solid #24222a; cursor: pointer; }
.jsr .jsr-secs button { padding: 2px 8px; }
.jsr .jsr-secs button.minor { background: #2c2a4a; border-color: #6c63b5; }
.jsr .jsr-secs button.major { background: #45351f; border-color: #b8853f; }
.jsr .jsr-note { color: #8d879c; min-height: 15px; }
.jsr .jsr-seg.on { background: #3a3156; border-color: #7d6cc0; color: #fff; }
.jsr .jsr-seg.stale::after { content: ""; display: inline-block; width: 7px; height: 7px; border-radius: 50%;
  background: #ffbe76; margin-left: 6px; vertical-align: 1px; }
.jsr .jsr-pend { color: #6ee7c4; }
.jsr .jsr-warn { color: #ffbe76; }
`;

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

class RollUI {
  constructor(node) {
    this.node = node;
    this.src = null;      // { abc, lyrics, info } from the last run (or the saved workflow)
    this.info = null;     // info of the edited score
    this.edits = { semitones: 0, bpm: null, sections: {}, notes: {} };
    this.root = el("div", "jsr");
    const bar = el("div", "jsr-bar");
    this.play = el("button", "jsr-play", "Play");
    this.play.onclick = () => this.toggle();
    const key = el("div", "jsr-grp");
    key.append(el("span", "jsr-lab", "Key"));
    this.keyDown = el("button", null, "−"); this.keyVal = el("span", "jsr-val", "–"); this.keyUp = el("button", null, "+");
    this.keyDown.title = "Down a semitone"; this.keyUp.title = "Up a semitone";
    this.keyDown.onclick = () => this.set({ semitones: Math.max(-12, this.edits.semitones - 1) });
    this.keyUp.onclick = () => this.set({ semitones: Math.min(12, this.edits.semitones + 1) });
    key.append(this.keyDown, this.keyVal, this.keyUp);
    const tempo = el("div", "jsr-grp");
    tempo.append(el("span", "jsr-lab", "Tempo"));
    this.bpmDown = el("button", null, "−"); this.bpmVal = el("span", "jsr-val", "–"); this.bpmUp = el("button", null, "+");
    this.bpmDown.onclick = () => this.stepBpm(-5); this.bpmUp.onclick = () => this.stepBpm(5);
    tempo.append(this.bpmDown, this.bpmVal, this.bpmUp);
    this.reset = el("button", null, "Reset");
    this.reset.title = "Back to the score as written";
    this.reset.onclick = () => this.set({ semitones: 0, bpm: null, sections: {}, notes: {} });
    const snd = el("div", "jsr-grp");
    snd.append(el("span", "jsr-lab", "Sound"));
    this.bPiano = el("button", "jsr-seg on", "Piano"); this.bSong = el("button", "jsr-seg", "Song");
    this.bPiano.title = "A simple piano: hear the notes and your edits right away.";
    this.bSong.title = "Run with stop_at_this_node off: the finished song plays here, in time with the roll.";
    this.bSong.disabled = true;
    this.bPiano.onclick = () => this.setMode("piano"); this.bSong.onclick = () => this.setMode("song");
    snd.append(this.bPiano, this.bSong);
    this.mode = "piano";
    this.song = null;     // { ref, map, edits, abc, buf }: the finished song of the last run and the score it was made from
    this.time = el("span", "jsr-time", "0:00 / 0:00");
    bar.append(this.play, snd, key, tempo, this.reset, this.time);
    this.cv = el("canvas");
    this.secs = el("div", "jsr-bar jsr-secs");
    this.note = el("div", "jsr-note");
    this.root.append(bar, this.cv, this.secs, this.note);

    this.P = new window.ScoreRoll.Player(this.cv);
    this.P.onTime = t => { this.time.textContent = `${fmt(t)} / ${fmt(this.P.synth.end(this.P.roll.duration || 0))}`; };
    // Drag a note up/down to change its pitch (you hear each step); a click elsewhere jumps there;
    // double-click a moved note to put it back. Notes can be moved while stopped; while playing a click only jumps.
    const at = e => { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    this.cv.addEventListener("pointerdown", e => {
      if (!this.P.score) return;
      e.stopPropagation(); e.preventDefault();
      const [x, y] = at(e);
      const h = this.P.playing ? null : this.P.roll.hit(x, y);
      if (!h) { this.P.seekX(x); return; }
      this.cv.setPointerCapture(e.pointerId);
      this.drag = { h, y0: y, x0: x, dp: 0, moved: false };
      this.P.roll.drag = { n: h.n, dp: 0 };
      this.P.synth.ping(h.n.p, h.tr.lead ? "lead" : "pluck");
      this.P.render();
    });
    this.cv.addEventListener("pointermove", e => {
      const [x, y] = at(e);
      if (!this.drag) {
        if (this.P.score && !this.P.playing) this.cv.style.cursor = this.P.roll.hit(x, y) ? "ns-resize" : "pointer";
        return;
      }
      e.stopPropagation();
      const lane = this.P.roll.lane || 8;
      const dp = Math.max(-24, Math.min(24, Math.round((this.drag.y0 - y) / Math.max(4, lane))));
      if (Math.abs(y - this.drag.y0) > 3) this.drag.moved = true;
      if (dp !== this.drag.dp) {
        this.drag.dp = dp; this.P.roll.drag.dp = dp;
        this.P.synth.ping(this.drag.h.n.p + dp, this.drag.h.tr.lead ? "lead" : "pluck");
        this.P.render();
      }
    });
    const end = e => {
      if (!this.drag) return;
      e.stopPropagation();
      const { h, dp, moved, x0 } = this.drag;
      this.drag = null; this.P.roll.drag = null;
      if (dp) this.moveNote(h.n.key, dp);
      else { if (!moved) this.P.seekX(x0); this.P.render(); }
    };
    this.cv.addEventListener("pointerup", end);
    this.cv.addEventListener("pointercancel", end);
    this.cv.addEventListener("dblclick", e => {
      e.stopPropagation();
      const h = this.P.playing ? null : this.P.roll.hit(...at(e));
      if (h && this.edits.notes?.[h.n.key]) {
        const notes = { ...this.edits.notes }; delete notes[h.n.key];
        this.set({ notes });
      }
    });
    // Nodes 2.0 zooms the graph on any wheel over a node unless the element marked data-capture-wheel holds the focus:
    // the roll takes the focus on hover (unless a text box has it) and on press, so the wheel scrolls the roll
    this.cv.dataset.captureWheel = "true"; this.cv.tabIndex = -1; this.cv.style.outline = "none";
    const grab = () => {
      const a = document.activeElement;
      if (a !== this.cv && !(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))) this.cv.focus({ preventScroll: true });
    };
    this.cv.addEventListener("pointerenter", grab);
    this.cv.addEventListener("pointerdown", () => this.cv.focus({ preventScroll: true }), true);
    this.cv.addEventListener("wheel", e => {
      if (!this.P.score || this.P.playing) return;
      e.preventDefault(); e.stopPropagation(); this.P.scrollBy(e.deltaY + e.deltaX);
    }, { passive: false });
    new ResizeObserver(() => { if (this.P.score && !this.P.playing) this.P.render(); }).observe(this.cv);
    this.enable(false);
    this.say("Run once to see the score here.");
  }

  enable(on) {
    for (const b of [this.play, this.keyDown, this.keyUp, this.bpmDown, this.bpmUp, this.reset]) b.disabled = !on;
  }
  say(text, warn) { this.note.textContent = text; this.note.className = "jsr-note" + (warn ? " jsr-warn" : ""); }

  toggle() {
    if (!this.P.score) return;
    if (this.P.playing) { this.P.pause(); this.play.textContent = "Play"; }
    else { this.P.play(); this.play.textContent = "Pause"; this.watchEnd(); }
  }
  watchEnd() {   // flip the button back when the player stops at the end (no timers: poll on frames while playing)
    const tick = () => { if (this.P.playing) requestAnimationFrame(tick); else this.play.textContent = "Play"; };
    requestAnimationFrame(tick);
  }
  moveNote(key, dp) {
    const notes = { ...(this.edits.notes || {}) };
    const v = (notes[key] || 0) + dp;
    if (v) notes[key] = v; else delete notes[key];
    this.set({ notes });
  }
  stepBpm(d) {
    const base = this.src?.info?.bpm || 120;
    const cur = this.edits.bpm || base;
    const next = Math.max(40, Math.min(220, Math.round((cur + d) / 5) * 5));
    this.set({ bpm: next === Math.round(base) ? null : next });
  }

  // A new score from a run (or from the saved workflow).
  setSource(src, fromRun) {
    const changed = !this.src || hash(this.src.abc) !== hash(src.abc);
    const hadSections = Object.keys(this.edits.sections || {}).length + Object.keys(this.edits.notes || {}).length > 0;
    this.src = src;
    this.node.properties = this.node.properties || {};
    this.node.properties.scoreroll_source = src;
    if (changed && fromRun && hadSections && this.lastHash != null && this.lastHash !== hash(src.abc)) {
      this.edits.sections = {}; this.edits.notes = {};
      this.writeWidget();
      this.say("A new score arrived, so the section switches and moved notes were reset. Key and tempo are kept.", true);
      this.keepWarn = true;
    }
    this.lastHash = hash(src.abc);
    this.node.properties.scoreroll_hash = this.lastHash;
    this.enable(!!src.abc);
    this.refresh();
  }

  set(patch) {
    if (this.mode === "song") this.setMode("piano", true);    // an edit: the song no longer matches, hear the piano
    this.edits = { ...this.edits, ...patch };
    this.writeWidget();
    this.refresh();
  }

  readWidget() {
    const w = this.node.widgets?.find(w => w.name === "edits");
    try { const e = JSON.parse(w?.value || "{}"); this.edits = { semitones: e.semitones || 0, bpm: e.bpm || null, sections: e.sections || {}, notes: e.notes || {} }; }
    catch { /* keep defaults */ }
  }
  writeWidget() {
    const w = this.node.widgets?.find(w => w.name === "edits");
    const e = {};
    if (this.edits.semitones) e.semitones = this.edits.semitones;
    if (this.edits.bpm) e.bpm = this.edits.bpm;
    const secs = Object.fromEntries(Object.entries(this.edits.sections || {}).filter(([, v]) => v));
    if (Object.keys(secs).length) e.sections = secs;
    if (Object.keys(this.edits.notes || {}).length) e.notes = this.edits.notes;
    if (w) { w.value = JSON.stringify(e); w.callback?.(w.value); }
    this.node.setDirtyCanvas?.(true, true);
  }

  // ---- Piano / Song
  stale() {     // the song was made before the current edits (or from another score)
    if (!this.song) return false;
    const w = this.node.widgets?.find(w => w.name === "edits");
    return (w?.value || "{}") !== this.song.edits || (this.song.srcHash != null && this.src && this.song.srcHash !== hash(this.src.abc));
  }
  async setMode(mode, quiet) {
    if (mode === "song" && !this.song) return;
    this.mode = mode;
    this.bPiano.classList.toggle("on", mode === "piano"); this.bSong.classList.toggle("on", mode === "song");
    if (quiet) { this.P.synth.useSong = false; return; }
    if (mode === "piano") { this.P.synth.useSong = false; return this.refresh(); }
    const was = this.P.playing; if (was) this.P.pause();
    if (!this.song.buf) {
      try { this.say("Loading the song…"); this.song.buf = await this.decode(this.song.ref); }
      catch (e) { this.say("Could not load the song: " + e.message, true); this.setMode("piano"); return; }
    }
    this.P.roll.marked = new Set(Object.keys(JSON.parse(this.song.edits || "{}").notes || {}));
    this.P.load(this.song.abc, this.src?.lyrics || "");      // the score the song was made from: what you hear
    // newer edits that are not in the song: dashed outlines at their new pitch
    const pend = new Map();
    if (this.stale() && this.curAbc) {
      try {
        const cur = window.ScoreRoll.parseABC(this.curAbc), now = new Map();
        for (const v of cur.order) for (const n of cur.voices[v]) now.set(window.ScoreRoll.noteKey(v, n.t), n.pitch);
        for (const tr of this.P.roll.tracks) for (const n of tr.notes) { const p = now.get(n.key); if (p != null && p !== n.p) pend.set(n.key, p); }
      } catch { /* outlines are a hint only */ }
    }
    this.P.roll.setPending(pend);
    this.P.synth.setSong(this.song.buf, this.song.map); this.P.synth.useSong = true;
    if (was) { this.P.play(); this.watchEnd(); } else { this.play.textContent = "Play"; this.P.render(); }
    this.show();
  }
  async decode(ref) {
    const q = new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder || "", type: ref.type || "output" });
    const r = await api.fetchApi("/view?" + q.toString());
    if (!r.ok) throw new Error(`song file ${r.status}`);
    return await this.P.synth.audioCtx().decodeAudioData(await r.arrayBuffer());
  }
  // A run finished: if it made a song from this node's score, line it up and offer it as Song.
  async runDone(pid) {
    let run;
    try { run = (await (await api.fetchApi(`/history/${encodeURIComponent(pid)}`)).json())[pid]; } catch { return; }
    const prompt = run?.prompt?.[2], me = prompt?.[String(this.node.id)];
    if (!me || me.class_type !== NODE || me.inputs?.stop_at_this_node || !this.src?.abc) return;
    const down = new Set([String(this.node.id)]);
    for (let grew = true; grew;) {
      grew = false;
      for (const [id, n] of Object.entries(prompt)) {
        if (down.has(id)) continue;
        if (Object.values(n.inputs || {}).some(v => Array.isArray(v) && down.has(String(v[0])))) { down.add(id); grew = true; }
      }
    }
    const hit = Object.entries(run.outputs || {}).find(([id, o]) => down.has(id) && o.audio?.length);
    if (!hit) return;
    const ref = hit[1].audio[0], edits = me.inputs.edits || "{}";
    try {
      this.say("Lining the song up with the score…");
      const r = await api.fetchApi("/janrt/scoreroll/apply", { method: "POST", body: JSON.stringify({ abc: this.src.abc, edits: JSON.parse(edits) }) });
      const res = await r.json(); if (res.error) throw new Error(res.error);
      const sc = window.ScoreRoll.parseABC(res.abc), sp = sc.secPerQ;
      const notes = sc.order.flatMap((n, vi) => sc.voices[n].map(x => [x.t * sp, x.d * sp, x.pitch, (/voc/i.test(n) || vi === 0) ? 1 : 0.6]));
      const [map, buf] = await Promise.all([
        api.fetchApi("/janrt/scoreroll/align", { method: "POST", body: JSON.stringify({ audio: ref, notes }) }).then(r => r.json()),
        this.decode(ref)]);
      if (map.error) throw new Error(map.error);
      const srcHash = hash(this.src.abc);
      this.song = { ref, map, edits, abc: res.abc, buf, srcHash };
      this.node.properties.scoreroll_song = { ref, map, edits, abc: res.abc, srcHash };
      this.bSong.disabled = false;
      if (!this.P.playing) this.setMode("song"); else this.show();
    } catch (e) { this.say("Could not line the song up: " + e.message, true); }
  }

  async refresh() {
    if (!this.src?.abc) return;
    const ticket = (this.ticket = (this.ticket || 0) + 1);
    let res;
    try {
      const r = await api.fetchApi("/janrt/scoreroll/apply", { method: "POST", body: JSON.stringify({ abc: this.src.abc, edits: this.edits }) });
      res = await r.json();
      if (res.error) throw new Error(res.error);
    } catch (e) { this.say("Could not apply the edits: " + e.message, true); return; }
    if (ticket !== this.ticket) return;   // a newer click won
    this.info = res.info;
    this.curAbc = res.abc;
    if (this.mode === "song" && this.song) return this.setMode("song");
    const was = this.P.playing;
    this.P.roll.marked = new Set(Object.keys(this.edits.notes || {}));
    try { this.P.load(res.abc, this.src.lyrics || ""); }
    catch (e) { this.say("Could not read this score: " + e.message, true); return; }
    if (was) { this.P.play(); this.watchEnd(); } else this.play.textContent = "Play";
    this.show();
  }

  show() {
    const src = this.src.info || {}, cur = this.info || {};
    const s = this.edits.semitones;
    this.keyVal.textContent = s ? `${src.key} → ${cur.key}` : (src.key || "–");
    this.keyVal.title = s ? `${s > 0 ? "+" : ""}${s} semitones` : "As written";
    this.keyVal.classList.toggle("jsr-changed", !!s);
    this.bpmVal.textContent = `${Math.round(cur.bpm || src.bpm || 0)} bpm`;
    this.bpmVal.classList.toggle("jsr-changed", !!this.edits.bpm);
    // one switch per section: as written <-> the other mode
    this.secs.replaceChildren(el("span", "jsr-lab", "Sections"));
    const other = src.minor ? "major" : src.major ? "minor" : null;
    (src.sections || []).forEach((name, i) => {
      const on = this.edits.sections?.[i];
      const b = el("button", on || "", on ? `${name} · ${on}` : name);
      b.title = other ? (on ? "Back to the score as written" : `Make this ${name} ${other}`) : "Key is neither major nor minor";
      b.disabled = !other;
      b.onclick = () => this.set({ sections: { ...this.edits.sections, [i]: on ? null : other } });
      this.secs.append(b);
    });
    const stale = this.stale();
    this.bSong.classList.toggle("stale", stale);
    this.bSong.title = !this.song ? "Run with stop_at_this_node off: the finished song plays here, in time with the roll."
      : stale ? "The song from the last Run. Your newer edits are not in it: Run to make it again."
      : "The song from the last Run, with all your edits.";
    if (this.mode === "song" && this.song) {
      const m = this.song.map || {};
      const line = m.ok ? `lined up with its score (starts ${m.start >= 0 ? "+" : ""}${m.start.toFixed(2)}s, speed ${(m.speed * 100).toFixed(1)}%)`
                        : "the line-up is unsure for this song, so the ball may run early or late";
      const nPend = this.P.roll.pending ? this.P.roll.pending.size : 0;
      this.note.replaceChildren();
      this.note.className = "jsr-note" + (stale || !m.ok ? " jsr-warn" : "");
      this.note.append(`Song: the last Run, ${line}. `);
      if (stale) {
        this.note.append("Your newer edits are not in it yet");
        if (nPend) { const sp = el("span", "jsr-pend", ` (dashed: ${nPend} note${nPend > 1 ? "s" : ""} you changed)`); this.note.append(sp); }
        this.note.append(". Run to make the song again.");
      } else this.note.append("Any edit switches back to Piano.");
      this.P.onTime?.(this.P.t);
      return;
    }
    const go = !this.node.widgets?.find(w => w.name === "stop_at_this_node")?.value;
    const len = cur.seconds || 0;
    const moved = Object.keys(this.edits.notes || {}).length;
    const tip = (stale ? " Song is from before these edits: Run to make it again." : "") + (moved ? ` ${moved} note${moved > 1 ? "s" : ""} moved (double-click one to put it back).` : " Drag a note up or down to change it.");
    if (this.keepWarn) this.keepWarn = false;
    else this.say((go ? `Score length ${fmt(len)}. Generate Music gets this edited score.`
                   : `Score length ${fmt(len)}. Preview only: set stop_at_this_node to no and Run to make the song.`) + tip);
    this.P.onTime?.(this.P.t);
  }

  stop() { if (this.P.playing) this.P.pause(); }
}

app.registerExtension({
  name: "JanRT.ScoreRoll",
  setup() {
    const st = document.createElement("style"); st.textContent = CSS; document.head.append(st);
    api.addEventListener("execution_success", e => {
      const pid = e.detail?.prompt_id;
      if (!pid) return;
      for (const n of app.graph?._nodes || []) if (n.scoreroll) n.scoreroll.runDone(pid);
    });
  },
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;

    const created = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = created?.apply(this, arguments);
      const ui = (this.scoreroll = new RollUI(this));
      const w = this.widgets?.find(w => w.name === "edits");
      if (w) { w.hidden = true; w.computeSize = () => [0, -4]; }
      this.addDOMWidget("scoreroll", "scoreroll", ui.root, { serialize: false, hideOnZoom: false, getMinHeight: () => 300 });
      const go = this.widgets?.find(w => w.name === "stop_at_this_node");
      if (go) { const cb = go.callback; go.callback = function () { const v = cb?.apply(this, arguments); if (ui.src) ui.show(); return v; }; }
      this.setSize([Math.max(this.size[0], 760), Math.max(this.size[1], 640)]);   // < ~620 the roll is cut off in Nodes 2.0
      return r;
    };

    const configure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {   // a saved workflow: show its last score without a run
      const r = configure?.apply(this, arguments);
      const ui = this.scoreroll;
      if (ui) {
        ui.readWidget();
        ui.lastHash = this.properties?.scoreroll_hash ?? null;
        const src = this.properties?.scoreroll_source;
        const song = this.properties?.scoreroll_song;
        if (song?.ref) { ui.song = { ...song, buf: null }; ui.bSong.disabled = false; }
        if (src?.abc) ui.setSource(src, false);
      }
      return r;
    };

    const executed = nodeType.prototype.onExecuted;
    nodeType.prototype.onExecuted = function (msg) {
      const r = executed?.apply(this, arguments);
      const src = msg?.scoreroll?.[0];
      if (src && this.scoreroll) { this.scoreroll.readWidget(); this.scoreroll.setSource(src, true); }
      return r;
    };

    const removed = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () { this.scoreroll?.stop(); return removed?.apply(this, arguments); };
  },
});
