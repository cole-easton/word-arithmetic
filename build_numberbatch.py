"""Build data/numberbatch/ for the Word Arithmetic page from ConceptNet Numberbatch.

Usage:  python build_numberbatch.py            (run next to index.html, after build_data.py)
Needs:  pip install numpy
Reads:  raw/numberbatch-en-19.08.txt.gz (or raw/numberbatch-19.08.txt.gz), the English file from
        https://github.com/commonsense/conceptnet-numberbatch, and data/vocab.js (for word frequency).

Numberbatch has no frequency order of its own, so its single words are ordered by their rank among the GloVe words
in data/vocab.js, and only words found there are kept. Multiword terms (ice_cream) are left out.

Writes data/numberbatch/vocab.js, vec1.js ... vecN.js and paths.js, plus LICENSE.txt. ConceptNet Numberbatch is
licensed CC BY-SA 4.0, so these derived files are too; each one starts with the credit and a note of the changes.
"""
import base64, glob, gzip, json, os, re
import numpy as np

CHUNK_BYTES = 12_000_000  # bytes of int8 per vector file, before base64
K, N_PATHS = 20, 50000

CREDIT = ("This data contains semantic vectors from ConceptNet Numberbatch, by Luminoso Technologies, Inc. "
          "You may redistribute or modify the data under the terms of the CC-By-SA 4.0 license. "
          "https://github.com/commonsense/conceptnet-numberbatch  https://creativecommons.org/licenses/by-sa/4.0/")
CHANGES = ("Changes: Numberbatch 19.08 (English), single words only, restricted to words in the GloVe 6B vocabulary used "
           "by this page and ordered by their GloVe frequency rank, rescaled to unit length and stored at 8-bit precision.")
HEADER = "/* %s\n   %s */\n" % (CREDIT, CHANGES)

src = (glob.glob("raw/numberbatch-en-*.txt.gz") + glob.glob("raw/numberbatch-*.txt.gz"))[0]
glove = open("data/vocab.js", encoding="utf8").read().split("`")[1].split("\n")
rank = {w: i for i, w in enumerate(glove)}

found = {}
with gzip.open(src, "rt", encoding="utf8") as f:
    n_rows, D = map(int, next(f).split())
    for line in f:
        term, rest = line.split(" ", 1)
        if term.startswith("/c/"):            # the multilingual file labels terms /c/en/word
            if not term.startswith("/c/en/"):
                continue
            term = term[6:]
        if term in rank and term not in found:
            found[term] = np.array(rest.split(), dtype=np.float32)

words = sorted(found, key=rank.get)
V = np.stack([found[w] for w in words])
V /= np.linalg.norm(V, axis=1, keepdims=True)
Q = np.round(V / np.abs(V).max(axis=1, keepdims=True) * 127).astype(np.int8)  # the page re-normalizes each row

os.makedirs("data/numberbatch", exist_ok=True)
with open("data/numberbatch/vocab.js", "w", encoding="utf8") as f:
    f.write(HEADER)
    f.write("window.WA_NB_DIM=%d;\n" % D)
    f.write("window.WA_NB_VOCAB=`" + "\n".join(words) + "`;\n")
raw = Q.tobytes()
rows_per = CHUNK_BYTES // D
n_files = -(-len(words) // rows_per)
for k in range(n_files):
    part = base64.b64encode(raw[k * rows_per * D:(k + 1) * rows_per * D]).decode()
    with open("data/numberbatch/vec%d.js" % (k + 1), "w") as f:
        f.write(HEADER)
        f.write('window.WA_NB_VEC.push("' + part + '");\n')

# Paths: the 20 nearest neighbors of the 50,000 most common words in the centered space, generic words left out,
# exactly as build_paths.py does for GloVe (the page decodes the same 8-bit values).
M = Q.astype(np.float32); M /= np.linalg.norm(M, axis=1, keepdims=True)
n = min(N_PATHS, len(words))
mu = M[:20000].mean(0)
X = M[:n]
generic = (X @ mu) / np.linalg.norm(mu) > 0.5
C = X - mu; C /= np.linalg.norm(C, axis=1, keepdims=True)
nb = np.zeros((n, K), np.int64)
for a in range(0, n, 500):
    S = C[a:a + 500] @ C.T
    S[np.arange(len(S)), np.arange(a, a + len(S))] = -9
    S[:, generic] = -9
    idx = np.argpartition(-S, K, axis=1)[:, :K]
    order = np.argsort(-np.take_along_axis(S, idx, 1), 1)
    nb[a:a + 500] = np.take_along_axis(idx, order, 1)
nb[generic] = 65535
packed = base64.b64encode(nb.astype("<u2").tobytes()).decode()
with open("data/numberbatch/paths.js", "w") as f:
    f.write(HEADER)
    f.write("window.WA_NB_PATHS=%s;\n" % json.dumps({"n": n, "k": K, "w": 2, "nb": packed}))

with open("data/numberbatch/LICENSE.txt", "w", encoding="utf8") as f:
    f.write(CREDIT.replace("  ", "\n") + "\n\n" + CHANGES + "\n\n"
            "The files in this folder are adapted from ConceptNet Numberbatch and are released under the same license,\n"
            "Creative Commons Attribution-ShareAlike 4.0 International: https://creativecommons.org/licenses/by-sa/4.0/\n\n"
            "Please cite: Robyn Speer, Joshua Chin, and Catherine Havasi (2017). ConceptNet 5.5: An Open Multilingual\n"
            "Graph of General Knowledge. In Proceedings of AAAI 31, pp. 4444-4451.\n")
print("numberbatch:", len(words), "words in", n_files, "vector files;", n, "in the Paths graph,", int(generic.sum()), "generic")
