"""Offline check of edit_plan: python tests/test_plan.py (no ComfyUI needed)."""
import importlib.util
import os

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("abc_tools", os.path.join(here, "..", "abc_tools.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)

PLAN = "bpm: 75\ncaption: A gentle song\n  bpm: 99 inside the caption stays\nduration: 120\nkeyscale: B♭ major\ntimesignature: 2"
B = {"key": "Bb", "bpm": 76, "seconds": 120}


def lines(p):
    return dict(l.split(": ", 1) for l in p.split("\n") if ": " in l and not l.startswith(" "))


cases = [
    ("tempo 76 -> 66 scales the plan, length follows", {"bpm": 66}, {"key": "Bb", "bpm": 66, "seconds": 138.18}, 139.18,
     {"bpm": "65", "duration": "139", "keyscale": "B♭ major"}),
    ("key +2", {"semitones": 2}, {"key": "C", "bpm": 76, "seconds": 120}, 121, {"bpm": "75", "duration": "120", "keyscale": "C major"}),
    ("key -3 in minor", {"semitones": -3}, {"key": "Gm", "bpm": 76, "seconds": 120}, 121, {"keyscale": "G minor"}),
    ("sharp key", {"semitones": -4}, {"key": "F#", "bpm": 76, "seconds": 120}, 121, {"keyscale": "F♯ major"}),
]
bad = 0
for name, edits, after, secs, want in cases:
    got = lines(A.edit_plan(PLAN, B, after, edits, secs))
    miss = {k: (got.get(k), v) for k, v in want.items() if got.get(k) != v}
    bad += bool(miss)
    print("ok  " if not miss else "FAIL", name, miss or "")
for name, edits in [("no edits", {}), ("single notes only", {"notes": {"Vocal@1.000": 1}})]:
    same = A.edit_plan(PLAN, B, B, edits, 121) == PLAN
    bad += not same
    print("ok  " if same else "FAIL", name, "-> plan unchanged")
assert "bpm: 99 inside" in A.edit_plan(PLAN, B, {"key": "Bb", "bpm": 66, "seconds": 138}, {"bpm": 66}, 139)
print("no plan connected ->", repr(A.edit_plan("", B, B, {"bpm": 60}, 1)))
raise SystemExit(1 if bad else 0)
