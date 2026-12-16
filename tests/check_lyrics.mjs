// Lyrics under the notes follow the sung phrases, not only the plan's "% section" markers.
// Case: tests/lyrics_pickup.json, checked against what was sung (Whisper word times): the chorus starts on the pickup
// bar before "% chorus", and the verse marker comes before the chorus's held last word.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
await import('file:///' + path.join(here, '../web/scoreroll.js').replace(/\\/g, '/'));
const { parseABC, attachLyrics } = globalThis.ScoreRoll;
const c = JSON.parse(fs.readFileSync(path.join(here, 'lyrics_pickup.json'), 'utf8'));
const score = parseABC(c.abc);
attachLyrics(score, c.lyrics);
const vocal = score.voices[score.order.find(n => /voc/i.test(n))];
const at = s => vocal.find(n => Math.abs(n.t * score.secPerQ - s) < 0.05)?.syl?.text;  // syllable on the note at s seconds
let bad = 0;
const check = (s, want, what) => { const got = at(s); const ok = got === want; bad += !ok; console.log((ok ? 'ok   ' : 'FAIL ') + `${what}: ${s}s "${got}" (want "${want}")`); };
check(0.8, 'E-', 'verse 1 starts on its first note');
check(27.2, 'No-', 'chorus 1 starts on the pickup before % chorus');
check(30.4, 'no-', 'second "nobody" of chorus 1');
check(53.6, 'me', 'chorus 1, second-to-last word');
check(54.4, 'skate', 'chorus 1 ends on the note after % verse');
check(64.8, 'hold', 'verse 2, line 2 starts on its own phrase (in order it drifted a note late)');
check(71.8, 'chine', 'verse 2, line 3 on its phrase');
check(80.0, 'shoe', 'verse 2, line 4 ends on its word');
check(84.8, 'No-', 'chorus 2 starts on its pickup');
console.log(bad ? `\n${bad} failed` : '\nall ok');
process.exit(bad ? 1 : 0);
