"""Build edit cases from every ACE score we have (proto + test specs + model outputs) -> cases.json for check_edits.mjs."""
import glob, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from abc_tools import apply_edits, Editor

root = sys.argv[1]  # ComfyVideo/acemusic
scores = {}
s = open(os.path.join(root, 'proto/scores.js'), encoding='utf-8').read()
for name, v in json.loads(s[s.index('{'):s.rindex('}') + 1]).items():
    scores['proto:' + name] = v['abc']
for p in glob.glob(os.path.join(root, 'test/specs/*.abc')):
    scores['spec:' + os.path.basename(p)] = open(p, encoding='utf-8').read()
for l in open(os.path.join(root, 'test/results.jsonl'), encoding='utf-8'):
    r = json.loads(l)
    for k, v in (r.get('texts') or {}).items():
        for j, x in enumerate(v):
            if isinstance(x, str) and x.startswith('X:'):
                scores[f"res:{r['label']}:{k}:{j}"] = x
edits = [{"semitones": s} for s in (-12, -7, -5, -2, -1, 1, 2, 3, 5, 6, 7)] + [{"bpm": 72}]
cases = []
for name, abc in scores.items():
    _, info = apply_edits(abc, {})
    n = len(info['sections'])
    flip = 'major' if info['minor'] else 'minor'
    es = edits + [{"sections": {str(i): flip for i in range(0, n, 2)}},
                  {"semitones": 3, "bpm": 110, "sections": {str(i): flip for i in range(1, n, 2)}},
                  {"semitones": -1, "sections": {str(i): flip for i in range(n)}}]
    ed = Editor(abc, {}); ed.run()
    keys = ed.seen
    moves = {k: [1, -1, 2, -3, 5, -7, 12][i % 7] for i, k in enumerate(keys[::5])}
    es += [{"notes": moves}, {"semitones": -3, "sections": {"0": flip}, "notes": moves}]
    for e in es:
        new, info2 = apply_edits(abc, e)
        cases.append({"name": name, "edits": e, "abc": abc, "new": new, "seconds": info['seconds'], "seconds2": info2['seconds'],
                      "key": info['key'], "key2": info2['key']})
json.dump(cases, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cases.json'), 'w', encoding='utf-8'))
print(len(scores), 'scores', len(cases), 'cases')
