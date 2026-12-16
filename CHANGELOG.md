# Changelog

## v0.1.1

- **Lyrics under the notes they are sung on.** A section's words start on its pickup when the singer comes in before the `% section` mark, a note held across the mark keeps its word, and each lyric line starts on a new phrase, so one syllable too many no longer pushes the rest of the verse a note late. On a 120 s song the chorus showed verse words over its pickup, and the end of verse 2 had no words; now every line starts on the phrase it is sung on (checked against the sung words, `tests/check_lyrics.mjs`).

## v0.1.0

First release, from the JanRT Studio video on ACE Music in ComfyUI:

- **Score Roll (ACE Music):** the score from Generate ABC as a piano roll (melody, bass, chords, lyrics, sections), with a piano preview.
- **Edits:** key (±12 semitones), tempo (5 BPM steps), minor/major per section, single notes by drag. One Python implementation serves the node and the live preview, so the preview plays what Generate Music gets. Checked on 30 scores: 510 edits, 81,600 notes.
- **Plan in step with the score.** The `plan` input and output change the plan's bpm, keyscale and duration with the edits. With the old plan, a score slowed from 76 to 66 BPM came out at about 72 BPM and did not line up (17 of 65 windows); with the plan changed, about 68 BPM and lined up (65 of 65). No edits: plan and score pass through unchanged.
- **`seconds` output:** the edited score's length plus one second, for Generate Music's duration.
- **Sound: Song.** After a Run, the finished song plays in the node, lined up with the roll (start and speed fitted on 35 songs).
- **Roll fits its node.** The roll takes only the height left by the buttons (it grew past the node once a score loaded, cutting off the low notes and the lyrics), and the node opens at least 640 tall (Nodes 2.0). The example workflow uses 700.
- **Wheel scrolls the roll.** In Nodes 2.0 the wheel over the roll scrolls it, not the graph (found recording the video, 2026-12-15).
- **`stop_at_this_node`:** Run stops at the roll, to write and hear scores without making songs.
