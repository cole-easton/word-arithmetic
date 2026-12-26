# Word Arithmetic

A web page for doing arithmetic on word vectors (GloVe) and on word-sense vectors (LMMS-SP over WordNet):
formulas with nearest results, systems of equations with word and number unknowns, axes and plots, bridge words,
odd one out and Connections-style groupings, paths between words, eigenvectors of a set, and p-power centers.

How it all works, with the reasoning behind each choice, is in [`docs/word-arithmetic.pdf`](docs/word-arithmetic.pdf)
(LaTeX source alongside it).

## Running it

Open `index.html` in a browser. It works straight from disk: the data files are plain scripts, not fetched.

The page has two versions. `index.html` starts with every box empty and has no example buttons; `index.html?demo`
starts with examples filled in and has example buttons on every tool. Each links to the other in its footer.
`demo.html` only redirects to `index.html?demo`, so links made before the two were merged still work.

The plain page also uses short descriptions: just what each tool computes and the definitions needed to read its
output. The demo keeps the longer explanations, with examples and commentary. Both texts live side by side in
`index.html`: the long one in `<span class="demo-only">`, the short one in `<span class="plain-only">`, and captions
written by the scripts choose between them with the `PLAIN` flag. When you edit a description, edit both.

There is nothing to build: edit the files and reload. The scripts are ordinary script files sharing one set of
top-level names, loaded in the order listed at the end of `index.html` (`main.js` last). They aren't ES modules,
because browsers block those on pages opened from disk.

To check a change, run `python tests/smoke.py` (it needs `pip install playwright` and `playwright install
chromium`; add `--quick` to skip clicking every example, or `--only=1,2` to run some of its parts). It exits with an error and a list if anything fails.

## Files

| Path | What it is | Upload to the site? |
|---|---|---|
| `index.html` | the page: its HTML and descriptions; `index.html?demo` is the version with examples | yes |
| `app.css` | styles | yes |
| `js/spaces.js` | shared helpers, the vector spaces, grouping of word senses | yes |
| `js/hues.js` | word colors: a hue from each vector's place in the space | yes |
| `js/bubbles.js`, `parser.js`, `fields.js` | word bubbles, the formula parser, the input boxes | yes |
| `js/formula.js` | the Formula tab, the map, and the result lists other tabs share | yes |
| `js/bridge.js`, `groups.js`, `paths.js`, `centers.js`, `axes.js`, `solve.js`, `plot.js`, `eigen.js` | one tool each | yes |
| `js/bridgemap.js` | the maps on Bridge's two controls, the (α, β) square and the (t, κ) ring: where the list of results changes | yes |
| `js/symbolic.js` | symbolic engine used by Solve and Plot | yes |
| `js/examples.js` | the demo's examples | yes |
| `js/modes.js` | switching and loading vector spaces, and what each one's boxes start with | yes |
| `js/links.js` | links that reopen a tool with its inputs, and the tabs | yes |
| `js/scene.js` | the look in motion: background film, the word field in the header, panel edges, light and dark mode; no result depends on it | yes |
| `js/main.js` | what the tools share (empty panels, results per list, merging senses), and starting the page | yes |
| `demo.html` | redirect to `index.html?demo`, for old links | yes |
| `data/vocab.js`, `data/vec1.js` … `vec5.js` | GloVe 6B 300d, 200,000 words, 8-bit | yes |
| `data/paths.js` | 20 nearest neighbors of the 50,000 most common words (Paths) | yes |
| `data/senses/meta.js` | synset names, lemmas, definitions, sense frequencies | yes |
| `data/senses/vec1.js` … `vec3.js` | LMMS-SP synset vectors, centered, 8-bit | yes |
| `data/senses/paths.js` | 20 nearest neighbors of every synset (Paths) | yes |
| `data/senses/WORDNET-LICENSE.txt` | WordNet 3.0 license, which must accompany the sense data | yes |
| `data/numberbatch/vocab.js`, `vec1.js` … `vec3.js`, `paths.js` | ConceptNet Numberbatch, 106,372 words, 8-bit, with Paths neighbors (CC BY-SA 4.0) | yes |
| `data/numberbatch/LICENSE.txt` | credit and license for the Numberbatch files | yes |
| `docs/word-arithmetic.pdf` | the write-up, linked from the page's footer | yes |
| `.htaccess` | server settings: blocks `.py` and `.tex`, compression, caching | yes |
| `build_data.py`, `build_senses.py`, `build_paths.py`, `build_numberbatch.py` | rebuild the data files | no (blocked by `.htaccess` if uploaded) |
| `docs/word-arithmetic.tex` | source of the write-up | no |
| `raw/` | downloads used to rebuild the data, such as `numberbatch-19.08.txt.gz` (ignored by git) | no |
| `README.md` | this file | no |
| `CLAUDE.md` | working notes for Claude (conventions, how to check a change, deployment) | no |
| `tests/smoke.py` | browser checks: every page, mode, tab and example, the Bridge score formulas, links | no |
| `games/` | word games that use these vectors: a separate repo, ignored by this one. Bridge links to one of them, Trestle | see its own README |
| `ROADMAP.md` | ideas discussed but not built yet, with designs for picking them up | no |

## Rebuilding the data

Only needed if the data files are lost or the format changes. Run from this folder, in this order:

```
pip install numpy nltk
python -m nltk.downloader wordnet

python build_data.py                 # downloads GloVe (~376 MB) on first run, writes data/
python build_senses.py lmms-sp-usm.bert-large-cased.synsets.300d.vectors.zip   # writes data/senses/
python build_paths.py                # reads the files above, writes the two paths.js files
```

The LMMS-SP zip comes from https://figshare.com/articles/dataset/LMMS-SP_BERT-LARGE-CASED/21975734 and has to be
downloaded by hand.

## Sources and licenses

Each set of data files keeps its source's license; the page's own code doesn't depend on them. The same credits
appear in the page's footer and in the Reference tab.

- **GloVe**: J. Pennington, R. Socher, C. D. Manning, *GloVe: Global Vectors for Word Representation*, EMNLP 2014.
  https://nlp.stanford.edu/projects/glove/ . Open Data Commons Public Domain Dedication and License v1.0: no conditions.
- **ConceptNet Numberbatch 19.08 (English)**: R. Speer, J. Chin, C. Havasi, *ConceptNet 5.5: An Open Multilingual
  Graph of General Knowledge*, AAAI 2017. https://github.com/commonsense/conceptnet-numberbatch . CC BY-SA 4.0:
  "This data contains semantic vectors from ConceptNet Numberbatch, by Luminoso Technologies, Inc. You may
  redistribute or modify the data under the terms of the CC-By-SA 4.0 license." The files in `data/numberbatch/` are
  an adaptation (single English words, reordered by GloVe frequency, rescaled, 8-bit), released under the same
  license; each file starts with the credit and a note of the changes. Rebuild with `python build_numberbatch.py`
  after putting the English download in `raw/`.
- **LMMS-SP**: D. Loureiro, A. M. Jorge, J. Camacho-Collados, *LMMS Reloaded: Transformer-based Sense Embeddings for
  Disambiguation and Beyond*, Artificial Intelligence 305 (2022), 103661. https://github.com/danlou/LMMS . The code is GPL v3.
  The vectors used here are the 300-dimension BERT-large synset vectors, `lmms-sp-usm.bert-large-cased.synsets.300d`,
  from the authors' figshare release (D. Loureiro, *LMMS-SP BERT-LARGE-CASED*, figshare, 2023,
  doi:10.6084/m9.figshare.21975734.v1). That release lists no license, but Daniel Loureiro confirmed by email on
  December 24, 2026 that there are no restrictions on his side: the vectors, including this page's centered 8-bit version,
  may be used and redistributed. The terms that apply are those of what they were built from, mainly WordNet 3.0 (with its
  SemCor annotations; notice below) and BERT-large (Apache 2.0). Citation is appreciated, not required.
- **WordNet 3.0** (Princeton University), via NLTK: senses, definitions and sense frequencies. "WordNet 3.0 Copyright
  2006 by Princeton University. All rights reserved." Its license requires the notice and the license text, with its
  disclaimer, on every copy: the full text is in `data/senses/WORDNET-LICENSE.txt` and the notice is in the footer.
