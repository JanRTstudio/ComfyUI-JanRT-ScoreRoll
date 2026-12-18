# ComfyUI-JanRT-ScoreRoll

See and hear the score of an **ACE Music Flash** song before it is made, then change its key, its tempo, the minor or major color of each verse and chorus, or single notes. From the JanRT Studio video on ACE Music in ComfyUI.

ACE Music Flash writes a score first (Generate ABC: melody, bass and chords), then sings and plays the song from it (Generate Music). In our tests the song follows the score: change the score, and the song changes with it. This node puts the score on the canvas as a piano roll you can play and edit.

- **See it:** melody, bass and chords on a piano roll, with the lyrics under the notes and the verse and chorus marked.
- **Hear it:** **Play** plays the score on a simple piano right away, with your edits. After a Run, **Sound: Song** plays the finished song here, in time with the roll.
- **Edit it:** key, tempo, minor/major per section, or drag single notes. The edited score goes on to Generate Music.
- **Play it with YuE2 (new in v0.2.0):** **Render with YuE2** plays the music codes ACE writes with YuE2's sound model instead of ACE's: same words, same notes, less fizz on the voice. See [below](#render-with-yue2).

> **Small and offline.** No downloads and no extra Python packages (it uses numpy and PyAV, which ComfyUI already has). It adds two routes to your own ComfyUI server: one applies the edits for the preview, one lines a finished song up with its score. That one reads only song files in ComfyUI's own output, input and temp folders.

## Install

Made on ComfyUI v0.49 (ACE Music Flash needs v0.49 or newer). Update ComfyUI first.

```
cd ComfyUI/custom_nodes
git clone --branch v0.2.0 https://github.com/JanRTstudio/ComfyUI-JanRT-ScoreRoll
```

No git? On this page, **Releases > v0.2.0 > Source code (zip)**, and unzip it into `ComfyUI/custom_nodes`. Restart ComfyUI: both nodes are under **JanRT/audio**.

Already installed? In the node's folder, `git fetch --tags`, then `git checkout v0.2.0`.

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

## Render with YuE2

ACE Music Flash makes a song in two steps: a language model writes it as music codes (the words, the tune and the performance), then a sound model turns the codes into audio. YuE2 uses the same audio codec, so its sound model can play ACE's codes instead (idea: Reddit u/alwaysbeblepping). ACE's sound model puts a fizz in the 8-12 kHz band on sung vowels; YuE2's mostly doesn't.

What we measured on two ACE songs, with YuE2 playing the same codes:

- **Same words:** 98-100% of the lyric words sung (whisper large-v3), as with ACE's own render.
- **Same notes:** chroma match 0.98 with ACE's render of the same codes (two different ACE songs: 0.64).
- **Less fizz:** energy above 10 kHz 0.19-0.20% / 0.87-0.91% for YuE2, against 0.30% / 2.8% for ACE.
- **Faster render:** about 9-10s for a 2-minute song (ACE's: about 12s). The whole run, score to song, about 38s for a 2-minute song on a 16 GB card, under 11 GB at its peak.

Open `example_workflows/ace_music_scoreroll_yue2.json`. It is the Score Roll example with YuE2 playing the codes:

- Generate Music `CONDITIONING` → Render with YuE2 `ace_conditioning`.
- Load YuE2 (a Load Checkpoint) `CLIP` → `yue2_clip`; its `MODEL` → KSampler, its `VAE` → VAE Decode Audio.
- Your caption → `style`, your lyrics → `lyrics` (optional: the words are in the codes, and in our tests the song came out the same without them).
- Render with YuE2 `seconds` → Empty YuE2 Latent Audio `seconds`; KSampler at YuE2's template settings: 32 steps, cfg 1, dpm_2, sgm_uniform.

Score Roll works the same: edit the score, Run, and **Sound: Song** plays the YuE2 song in time with the roll.

**Model:** [`yue2_3b_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/YuE2/resolve/main/checkpoints/yue2_3b_int8_convrot.safetensors) (3.96 GB) in `models/checkpoints`, from [Comfy-Org/YuE2](https://huggingface.co/Comfy-Org/YuE2). Its licence is **CC-BY-NC-4.0 (non-commercial)**: read it before you use the model or its songs commercially. For commercial use, ACE's own render (the other example) stays under ACE's licence.

**Made on ComfyUI v0.49.0.** The node calls one internal step of ComfyUI's YuE2 code (the step YuE2 Generate Music runs after writing its own codes). If a ComfyUI update changes it, the node stops with a message instead of making a wrong song; update this pack then.

## Tests

`tests/check_edits.mjs` checks every edit on 30 scores against the roll's own reader: 510 edits, 81,600 notes, every pitch moved exactly as asked and the timing unchanged (`node tests/check_edits.mjs`). `tests/test_plan.py` checks the plan edits. `tests/make_cases.py` rebuilds `cases.json` from your own scores.

## Licence

Our code is MIT (see `LICENSE` and `NOTICE.md`). No model weights are included; ACE Music V1 Flash is under its own ACE Music V1 Flash Community Licence, and YuE2 under CC-BY-NC-4.0 (non-commercial).
