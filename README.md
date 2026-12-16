# ComfyUI-JanRT-ScoreRoll

See and hear the score of an **ACE Music Flash** song before it is made, then change its key, its tempo, the minor or major color of each verse and chorus, or single notes. From the JanRT Studio video on ACE Music in ComfyUI.

ACE Music Flash writes a score first (Generate ABC: melody, bass and chords), then sings and plays the song from it (Generate Music). In our tests the song follows the score: change the score, and the song changes with it. This node puts the score on the canvas as a piano roll you can play and edit.

- **See it:** melody, bass and chords on a piano roll, with the lyrics under the notes and the verse and chorus marked.
- **Hear it:** **Play** plays the score on a simple piano right away, with your edits. After a Run, **Sound: Song** plays the finished song here, in time with the roll.
- **Edit it:** key, tempo, minor/major per section, or drag single notes. The edited score goes on to Generate Music.

> **Small and offline.** No downloads and no extra Python packages (it uses numpy and PyAV, which ComfyUI already has). It adds two routes to your own ComfyUI server: one applies the edits for the preview, one lines a finished song up with its score. That one reads only song files in ComfyUI's own output, input and temp folders.

## Install

Made on ComfyUI v0.49 (ACE Music Flash needs v0.49 or newer). Update ComfyUI first.

```
cd ComfyUI/custom_nodes
git clone --branch v0.1.0 https://github.com/JanRTstudio/ComfyUI-JanRT-ScoreRoll
```

No git? On this page, **Releases > v0.1.0 > Source code (zip)**, and unzip it into `ComfyUI/custom_nodes`. Restart ComfyUI: the node is under **JanRT/audio**.

## Use it

Open `example_workflows/ace_music_scoreroll.json` (in ComfyUI: **Templates**, then this pack). It is ComfyUI's own ACE Music Flash template with the Score Roll between Generate ABC and Generate Music:

- Generate ABC `abc` → Score Roll `abc`; Score Roll `abc` → Generate Music `abc`.
- Generate ABC `plan` → Score Roll `plan`; Score Roll `plan` → Generate Music `plan`.
- Score Roll `seconds` → Generate Music `duration`, so a slower score is not cut short.
- Your lyrics → Score Roll `lyrics` (optional), to show the words under the notes.

1. **Run.** The score appears on the roll and the song is made. With `stop_at_this_node` on **yes**, Run stops at the roll: you can write and hear scores without making songs.
2. **Listen and edit.** **Play** for the piano; the buttons change the score, and you hear each change at once.
3. **Run again.** Generate ABC is cached, so only the music is made again (about 30s for a 2-minute song on a 16 GB card).

| Control | What it does |
|---|---|
| **Key − / +** | Up or down a semitone, up to an octave. Spellings stay readable: from C to D, an E becomes F#, not Gb. |
| **Tempo − / +** | 5 BPM a step. The song gets longer or shorter with it: the `seconds` output follows. |
| **minor / major** (under the roll) | Per section (verse, chorus, ...): the same tune in the parallel minor or major. The 3rd, 6th and 7th of the scale move a semitone, and the chords follow. |
| **Drag a note** | Up or down, a semitone a step; you hear each step. Double-click a moved note to put it back. |
| **Reset** | The score as written. |
| **Sound: Piano / Song** | The piano preview, or the song from the last Run, lined up with the roll. Any edit switches back to Piano, because the song no longer matches. |

The buttons write the `edits` text on the node (JSON), so the edits are saved with the workflow and you can copy them to another score.

### Why the plan goes through the node too

Generate Music reads both the score and Generate ABC's plan, and the plan has its own tempo, key and length. When we slowed a score from 76 to 66 BPM and left the plan alone, the song came out at about 72 BPM and no longer matched the score. With the plan changed to match, it came out at about 68 BPM and matched it. So the node changes the plan's `bpm`, `keyscale` and `duration` along with the score. With no edits, the plan and the score go through unchanged and the song is the same as without the node.

### Song in time with the roll

After a Run, the node finds the song and lines it up with the score, so the playhead and the lyric under it follow the singing. In our tests the song starts up to 2.4s before or 0.5s after the score, and runs at 96 to 100% of its speed; a straight line fitted all 35 songs we checked. If a song can't be lined up, the node says so, and the playhead may run early or late.

## Tests

`tests/check_edits.mjs` checks every edit on 30 scores against the roll's own reader: 510 edits, 81,600 notes, every pitch moved exactly as asked and the timing unchanged (`node tests/check_edits.mjs`). `tests/test_plan.py` checks the plan edits. `tests/make_cases.py` rebuilds `cases.json` from your own scores.

## Licence

Our code is MIT (see `LICENSE` and `NOTICE.md`). No model weights are included; ACE Music V1 Flash is under its own ACE Music V1 Flash Community Licence.
