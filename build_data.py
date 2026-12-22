"""Rebuild the data/ folder for the Word Arithmetic page.

Usage:  python build_data.py [N_WORDS]      (default 200000)
Needs:  pip install numpy
Downloads GloVe 6B 300d (~376 MB, from the gensim-data GitHub releases) on first run.

Writes data/vocab.js and data/vec1.js ... data/vec5.js. Each file is a plain script
(not fetched), so the page also works when opened straight from disk.
"""
import base64, gzip, os, re, sys, urllib.request
import numpy as np

N = int(sys.argv[1]) if len(sys.argv) > 1 else 200000
CHUNKS = 5  # index.html loads data/vec1.js ... data/vec5.js
URL = "https://github.com/RaRe-Technologies/gensim-data/releases/download/glove-wiki-gigaword-300/glove-wiki-gigaword-300.gz"
SRC = "glove-wiki-gigaword-300.gz"
if not os.path.exists(SRC):
    print("Downloading", URL)
    urllib.request.urlretrieve(URL, SRC)

pattern = re.compile(r"^[a-z][a-z'\-]*[a-z]$|^[a-z]$")  # plain lowercase words only
words, vecs = [], []
with gzip.open(SRC, "rt", encoding="utf8") as f:
    next(f)  # header line: "400000 300"
    for line in f:  # the file is ordered by frequency
        word, rest = line.split(" ", 1)
        if not pattern.match(word):
            continue
        words.append(word)
        vecs.append(np.array(rest.split(), dtype=np.float32))
        if len(words) >= N:
            break

V = np.stack(vecs)
V /= np.linalg.norm(V, axis=1, keepdims=True)
# 8-bit: scale each row so its largest coordinate is 127; the page re-normalizes each row.
Q = np.round(V / np.abs(V).max(axis=1, keepdims=True) * 127).astype(np.int8)

os.makedirs("data", exist_ok=True)
with open("data/vocab.js", "w") as f:
    f.write("window.WA_DIM=%d;\n" % V.shape[1])
    f.write("window.WA_VOCAB=`" + "\n".join(words) + "`;\n")
raw = Q.tobytes()
size = -(-len(raw) // CHUNKS)
for k in range(CHUNKS):
    part = base64.b64encode(raw[k * size:(k + 1) * size]).decode()
    with open("data/vec%d.js" % (k + 1), "w") as f:
        f.write('window.WA_VEC.push("' + part + '");\n')
print("Wrote data/ with", len(words), "words in", CHUNKS, "vector chunks")
