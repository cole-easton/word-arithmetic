"""Build data/senses/*.js for the Word Arithmetic page's word-sense mode.

Usage:  python build_senses.py lmms-sp-usm.bert-large-cased.synsets.300d.vectors.zip
Needs:  pip install numpy nltk   and   python -m nltk.downloader wordnet

Input: the LMMS-SP synset vectors (Loureiro, Jorge & Camacho-Collados 2022), from
https://figshare.com/articles/dataset/LMMS-SP_BERT-LARGE-CASED/21975734
Output: data/senses/meta.js (names, lemmas, definitions, lemma index) and
data/senses/vec1.js ... vec3.js (centered, unit-length, 8-bit vectors).
"""
import base64, io, json, os, sys, zipfile
from collections import defaultdict
import numpy as np
from nltk.corpus import wordnet as wn

CHUNKS = 3
src = sys.argv[1]
with zipfile.ZipFile(src) as z:
    text = io.TextIOWrapper(z.open(z.namelist()[0]), encoding="utf8")
    names, vecs = [], []
    for line in text:
        parts = line.rstrip().split(" ")
        names.append(parts[0])
        vecs.append(np.array(parts[1:], dtype=np.float32))
V = np.stack(vecs)

# Map LMMS synset names to NLTK WordNet synsets. About 1.3% (adjective satellites) are
# numbered differently; within each lemma the leftovers pair up one-to-one in sense order.
all_synsets = {s.name(): s for s in wn.all_synsets()}
lmms_only, wn_only = defaultdict(list), defaultdict(list)
for n in names:
    if n not in all_synsets:
        lmms_only[n.rsplit(".", 2)[0]].append(n)
for n in set(all_synsets) - set(names):
    wn_only[n.rsplit(".", 2)[0]].append(n)
sense_num = lambda n: int(n.rsplit(".", 1)[1])
mapping = {n: all_synsets[n] for n in names if n in all_synsets}
for lemma, ours in lmms_only.items():
    theirs = wn_only.get(lemma, [])
    if len(ours) == len(theirs):
        for a, b in zip(sorted(ours, key=sense_num), sorted(theirs, key=sense_num)):
            mapping[a] = all_synsets[b]
keep = [i for i, n in enumerate(names) if n in mapping]
synsets = [mapping[names[i]] for i in keep]
V = V[keep]
print("synsets kept:", len(keep), "of", len(names))

# Raw LMMS vectors are strongly anisotropic (mean cosine between random senses ~0.64),
# so center them on the mean unit vector before storing.
V /= np.linalg.norm(V, axis=1, keepdims=True)
V -= V.mean(axis=0)
V /= np.linalg.norm(V, axis=1, keepdims=True)
Q = np.round(V / np.abs(V).max(axis=1, keepdims=True) * 127).astype(np.int8)

index_of = {s.name(): i for i, s in enumerate(synsets)}
meta_lines = [
    "\t".join([s.name(), ",".join(l.lower() for l in s.lemma_names()), s.definition()])
    for s in synsets
]
# For each lemma: its senses (most frequent first) and P(sense | lemma). SemCor counts are sparse (e.g. "spider" was
# tagged once), so each sense gets its count plus 1/rank, using WordNet's frequency-based order to break ties.
lemma_lines = []
for lemma in sorted({l.lower() for s in synsets for l in s.lemma_names()}):
    senses = [s for s in wn.synsets(lemma) if s.name() in index_of]
    if not senses:
        continue
    w = np.array([sum(l.count() for l in s.lemmas() if l.name().lower() == lemma) + 1 / (k + 1) for k, s in enumerate(senses)])
    w /= w.sum()
    lemma_lines.append(lemma + "\t" + ",".join(str(index_of[s.name()]) for s in senses) + "\t" + ",".join("%.3g" % x for x in w))

os.makedirs("data/senses", exist_ok=True)
with open("data/senses/meta.js", "w", encoding="utf8") as f:
    f.write("window.WA_SENSE_DIM=%d;\n" % V.shape[1])
    f.write("window.WA_SENSE_META=%s;\n" % json.dumps("\n".join(meta_lines)))
    f.write("window.WA_SENSE_LEMMAS=%s;\n" % json.dumps("\n".join(lemma_lines)))
raw = Q.tobytes()
size = -(-len(raw) // CHUNKS)
for k in range(CHUNKS):
    part = base64.b64encode(raw[k * size:(k + 1) * size]).decode()
    with open("data/senses/vec%d.js" % (k + 1), "w") as f:
        f.write('window.WA_SENSE_VEC.push("' + part + '");\n')
print("Wrote data/senses/ with", len(synsets), "synsets and", len(lemma_lines), "lemmas")
