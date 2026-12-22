"""Build the neighbor graphs for the Paths tool.

Usage:  python build_paths.py            (run next to index.html, after build_data.py and build_senses.py)
Needs:  pip install numpy

Reads the page's own data files (data/vocab.js, data/vec*.js, data/senses/meta.js, data/senses/vec*.js) so the
graph matches the vectors the page uses, and writes
  data/paths.js         the 20 nearest neighbors of each of the 50,000 most common words (centered space, as in Bridge)
  data/senses/paths.js  the 20 nearest neighbors of every synset
Neighbor lists are stored as little-endian integers (2 bytes for words, 3 for synsets), nearest first, base64.
Generic words (cosine with the average word above 0.5) get no list and are never anyone's neighbor.
"""
import base64, re, json, os
import numpy as np

K = 20
N_WORDS = 50000

def chunks(path_fmt, n):
    return b''.join(base64.b64decode(re.search(r'push\("([^"]*)"\)', open(path_fmt % k).read()).group(1)) for k in range(1, n + 1))

def unit(M):
    M = M.astype(np.float32)
    return M / np.linalg.norm(M, axis=1, keepdims=True)

def knn(C, banned=None, block=500):
    n = len(C); out = np.zeros((n, K), np.int64)
    for a in range(0, n, block):
        S = C[a:a + block] @ C.T
        S[np.arange(len(S)), np.arange(a, a + len(S))] = -9
        if banned is not None: S[:, banned] = -9
        idx = np.argpartition(-S, K, axis=1)[:, :K]
        order = np.argsort(-np.take_along_axis(S, idx, 1), 1)
        out[a:a + block] = np.take_along_axis(idx, order, 1)
    return out

def pack(nb, width):
    b = bytearray()
    for v in nb.reshape(-1):
        b += int(v).to_bytes(width, 'little')
    return base64.b64encode(bytes(b)).decode()

# words
v = open('data/vocab.js').read()
D = int(re.search(r'WA_DIM=(\d+)', v).group(1)); W = v.split('`')[1].split('\n')
M = unit(np.frombuffer(chunks('data/vec%d.js', 5), np.int8).reshape(len(W), D))
mu = M[:20000].mean(0)
X = M[:N_WORDS]
generic = (X @ mu) / np.linalg.norm(mu) > 0.5
C = X - mu; C /= np.linalg.norm(C, axis=1, keepdims=True)
nb = knn(C, banned=generic)
nb[generic] = 65535  # no list
with open('data/paths.js', 'w') as f:
    f.write('window.WA_PATHS=%s;\n' % json.dumps({'n': N_WORDS, 'k': K, 'w': 2, 'nb': pack(nb, 2)}))
print('words:', N_WORDS, 'generic:', int(generic.sum()))

# senses
meta = open('data/senses/meta.js', encoding='utf8').read()
D = int(re.search(r'WA_SENSE_DIM=(\d+)', meta).group(1))
raw = chunks('data/senses/vec%d.js', 3)
S = unit(np.frombuffer(raw, np.int8).reshape(-1, D))
nb = knn(S)
with open('data/senses/paths.js', 'w') as f:
    f.write('window.WA_SENSE_PATHS=%s;\n' % json.dumps({'n': len(S), 'k': K, 'w': 3, 'nb': pack(nb, 3)}))
print('synsets:', len(S))
