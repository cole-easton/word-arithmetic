# Word Arithmetic: notes for Claude

A web page for doing arithmetic and geometry with word vectors: formulas like `king - man + woman`, solving
systems with unknown words, axes, plots, eigenvectors, bridge words, groupings, paths between words and p-centers.
It runs entirely in the browser from static files, and also works opened straight from disk (`file://`).

Read these first:
- `README.md`: what every file is, how to rebuild the data, sources and licenses.
- `ROADMAP.md`: what's next, what's designed but not scheduled, and what's on hold, with enough detail to pick up.
- `docs/word-arithmetic.tex` (PDF beside it): every algorithm and decision, with derivations. It is the
  specification; keep it in step with the code.

## Working with Cole

Cole owns the project and has a mathematics background. What has worked well:

- **Verify before asserting.** Check mathematical claims numerically (a quick script) before stating them, and say
  what was checked. Say plainly when something is exact, approximate, or unverified. If he proposes an
  identity or a design, check it rather than agreeing; he wants to be corrected when he's wrong.
- **Explain the math fully when he asks why.** He likes understanding the structure (invariants, what a choice
  depends on, what is canonical and why). Give precise statements, then intuition.
- **Ask before redesigns.** For a new tool or a change to how something works, propose the design (with its
  trade-offs and what would be lost) and wait for his go-ahead. Small fixes and clearly requested changes can
  just be done.
- **Keep the record.** When an idea is discussed but parked, add it to `ROADMAP.md` with enough context for
  someone else to understand it. When an algorithm changes, update the write-up in the same change.
- **Finish with a short summary**: what changed, what was checked, anything he needs to do (such as uploading).

## Rules for the page

- **Don't name the online word game that inspired the Bridge scores** anywhere in the project (page, write-up,
  roadmap, code comments). Cole asked for no explicit references. Numbers such as the exponent −0.7 are fine.
- **One page, two versions.** `index.html` is the plain page (no examples, empty inputs, short descriptions) and
  `index.html?demo` the demo. A line in the `<head>` puts the class `demo` on `<html>`; the CSS and the `PLAIN` flag
  follow it. What the boxes start with is decided only in `starter()` in `js/modes.js`. `demo.html` is just a
  redirect for old links.
- **Plain script files.** The code is in `js/`, one file per tool plus shared parts (listed in `README.md`), loaded in
  the order at the end of `index.html`, `main.js` last. No ES modules: browsers block them on `file://`. All files
  share one set of top-level names, so a new name must not repeat one in another file or replace a browser built-in,
  and code that runs while loading can only use files loaded before it. A tool's controls are connected at the end of
  its own file; `main.js` holds only what the tools share and the startup.
- **Descriptions come in two versions**, side by side in `index.html`: `<span class="demo-only">` (fuller
  explanation, examples, intuition) and `<span class="plain-only">` (only what the tool computes and the
  definitions needed to read its output; no examples, motivation or commentary). Text written by scripts picks
  between them with the `PLAIN` flag. Always write both.
- **Formulas** use real superscripts and subscripts (`<sup>`, `<sub>`), not `^`. In `title` tooltips, which can't
  hold HTML, use Unicode (c⁻ᵅ). `^` is only for the calculator's own input syntax.
- **Empty states**: a tool with nothing to show hides its result and figure areas (the panel gets the `idle`
  class), and an empty input gives a plain grey hint, never a red error. Red is for real problems.
- **Mobile**: results come before diagrams.
- **Every control must survive a link.** Add new inputs to `CONTROLS`, to the tool's entry in `LINKF`, and make
  sure `applyLink` restores them. If a control is renamed or removed, migrate old links (see `bMigrate`).
- **Per-mode state**: each vector space is `SP`, with `SP.kind` ('word' or 'sense') for behavior and `SP.id`
  ('word' = GloVe, 'nb' = Numberbatch, 'sense' = LMMS) for caches, remembered inputs (`VALS[SP.id]`), saved
  formulas and links. Examples are keyed by kind. Numberbatch and senses load on first use through `LAZY` /
  `loadSpace()`.
- **Look** (write-up, "Interface decisions" and "Word colors"): dark by default, `data-theme="light"` on `<html>` for light;
  every color token in `app.css` has both values through `light-dark()`, which takes colors only (numbers such as
  `--bl` are set per theme). A word's hue comes from its vector (`js/hues.js`, set as `--h`), and nothing else may use
  that color scale. Figures use `--acc`, `--word` and `--g0` to `--g5`, which were checked for color-blind separation in
  both themes; captions name roles ("the shaded band"), not hues that change with the theme. `js/scene.js` is scenery:
  results must never depend on it, it must stay still under reduced motion, and it must work without WebGL.
- **Responsiveness**: long computations yield with `await tick()` and check a run token, so the page stays
  usable. Keep any new long loop under about 100 ms between yields.
- **Bridge scores** are two families (write-up, "One family of scores"): two poles, u′(c) = c^(−α)(1 − c)^β,
  and the moving anchor, power means of |c − t| with t = ½(1 − tan ψ), k = 1 − (κ/2) tan ψ. If you touch
  them, every earlier setting must still give identical results; `tests/smoke.py` checks the closed forms.

## Checking a change

```
python tests/smoke.py         # Playwright; --quick skips clicking every example (needs: pip install playwright, playwright install chromium)
                              # --only=1,2 runs some parts; parts are independent, so run them side by side to save time
```

For anything visual, also take a screenshot (desktop and a 390-pixel-wide phone) and look at it. Tests passing
doesn't mean the layout is right.

After changing the write-up: set its `\date{Last updated …}` line to today, compile with
`latexmk -pdf word-arithmetic.tex` (in `docs/`), then update the footer's page count in `index.html`, which reads
"(PDF, N pages)".

## Data and licenses

- Vectors are stored at 8 bits, base64, in `data/` (GloVe), `data/numberbatch/`, `data/senses/`. The build
  scripts (`build_*.py`) recreate them from the original downloads, which live in `raw/` (ignored by git, never
  uploaded).
- License obligations, all already in place; keep them: the footer credits all four sources and links to the
  Reference tab's "Data credits and licenses" section; every Numberbatch file starts with its CC BY-SA credit and
  change note, and `data/numberbatch/LICENSE.txt` releases those files under CC BY-SA 4.0;
  `data/senses/WORDNET-LICENSE.txt` must ship with the sense data. The LMMS-SP vectors' license is still an open
  question (see the roadmap).

## Deploying

Cole hosts the page himself (Hostinger, Apache). Upload `index.html`, `app.css`, `js/`, `demo.html`, `data/`,
`docs/word-arithmetic.pdf` and `.htaccess`. Don't upload `raw/`, `tests/`, `*.py`, `*.tex` or `*.md`; `.htaccess`
blocks `.py` and `.tex` if they are uploaded anyway, but not `.md`.
