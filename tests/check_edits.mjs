// Check every edited score against the roll's own reader: pitches move exactly as asked, timing unchanged.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
await import('file:///' + path.join(here, '../web/scoreroll.js').replace(/\\/g, '/'));
const { parseABC, keySig } = globalThis.ScoreRoll;
const cases = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8'));
let bad = 0, notes = 0, secBad = 0;
const fails = {};
for (const c of cases) {
  const a = parseABC(c.abc), b = parseABC(c.new);
  const e = c.edits, semis = e.semitones || 0;
  const tonic2 = keySig(c.key2).tonic;
  const flips = e.sections || {};
  const secOf = t => { let k = -1; a.sections.forEach((s, j) => { if (t >= s.t - 1e-6) k = j; }); return k; };
  const errs = [];
  if (Math.abs(a.total - b.total) > 1e-6) errs.push(`total ${a.total} vs ${b.total}`);
  if (e.bpm && Math.abs(b.bpm - e.bpm) > 1e-6) errs.push(`bpm ${b.bpm}`);
  if (!e.sections && a.chords.length !== b.chords.length) errs.push(`chords ${a.chords.length} vs ${b.chords.length}`);
  for (const v of a.order) {
    const na = a.voices[v], nb = b.voices[v] || [];
    if (na.length !== nb.length) { errs.push(`${v}: ${na.length} vs ${nb.length} notes`); continue; }
    na.forEach((n, i) => {
      notes++;
      let want = n.pitch + semis;
      const f = flips[String(secOf(n.t))];
      const mv = (e.notes || {})[`${v}@${n.t.toFixed(3)}`] || 0;
      if (f) { const rel = ((want - tonic2) % 12 + 12) % 12; if (f === 'minor' && [4, 9, 11].includes(rel)) want--; if (f === 'major' && [3, 8, 10].includes(rel)) want++; }
      want += mv;
      if (nb[i].pitch !== want || Math.abs(nb[i].t - n.t) > 1e-6 || Math.abs(nb[i].d - n.d) > 1e-6)
        if (errs.length < 4) errs.push(`${v}#${i} t=${n.t} ${n.pitch}->${nb[i].pitch} want ${want} d ${n.d}/${nb[i].d}`); else errs.push('');
    });
  }
  const sec = b.total * b.secPerQ;
  if (Math.abs(sec - c.seconds2) > 0.05) { secBad++; errs.push(`seconds py ${c.seconds2} js ${sec.toFixed(2)}`); }
  if (errs.length) { bad++; const k = c.name + ' ' + JSON.stringify(e); fails[k] = errs.filter(Boolean).slice(0, 4); }
}
console.log(`${cases.length} cases, ${notes} notes checked, ${bad} cases with errors (${secBad} length mismatches)`);
for (const [k, v] of Object.entries(fails).slice(0, 12)) console.log(k, '\n   ', v.join('\n    '));
