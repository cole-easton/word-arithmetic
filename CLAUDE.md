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
- **Look**: follow the style guide below (reasons and formulas: write-up, "Interface decisions" and "Word colors").
- **Responsiveness**: long computations yield with `await tick()` and check a run token, so the page stays
  usable. Keep any new long loop under about 100 ms between yields.
- **Bridge scores** are two families (write-up, "One family of scores"): two poles, u′(c) = c^(−α)(1 − c)^β,
  and the moving anchor, power means of |c − t| with t = ½(1 − tan ψ), k = 1 − (κ/2) tan ψ. If you touch
  them, every earlier setting must still give identical results; `tests/smoke.py` checks the closed forms.

- **`games/` is a separate, private repo** that sits in this folder, with its own `CLAUDE.md`. This repo ignores it: never add its files, or
  notes on how its rounds are made, here. The page needs nothing from it. Bridge's "Trestle" button is the score of its game Trestle (α = 3,
  β = 0, on Numberbatch, not centered), so don't change that setting without changing the game.

## Style guide

Cole's brief was "cutting-edge and modern, mysterious, and alive", layered like liquid glass but not a copy of it. He
approved the result. The details below are design choices made to fit that brief; keep to them unless he wants a change.

**The idea is thin film.** A soap bubble or oil on black water gets its color from the thickness of its layers and the
cosine of the viewing angle; here words are bubbles and results are cosines. Dark mode is oil on black water, light mode
is mother-of-pearl. When a new element needs a look, ask what it is in that picture: a word (bubble), a surface (a thin
slice stacked over the film), or an answer (something that condenses, or sends a ripple). Beauty should come from the
data: if a color, position or motion can carry a true fact about the vectors, let it, and never let decoration
suggest a fact that isn't there.

**Color**
- Neutral ink for text, one accent (`--acc`: gold in dark, blue in light) for controls, links, focus and selection.
  Every other hue belongs to a word or to a figure's series. No new brand colors.
- A word's hue comes only from its vector (`js/hues.js`, set as `--h`), at the same lightness and chroma for every word
  (`--bl`, `--bc`). Nothing else may use that scale. A mean or an unknown is not a word, so it stays neutral. The one
  exception is Groups, where a word's pill takes its group's figure color, because the group is the result.
- Figures use `--acc`, `--word` and `--g0` to `--g5`, checked for color-blind separation in both themes. If one changes
  or is added, check the set again. Always give a second cue (label, shape, dash), never color alone.
- `--bad` (red) is only for real problems.
- Every color token has a light and a dark value through `light-dark()`, which takes colors only; numbers are set per
  theme. Use tokens in new rules, not hex values. Light mode is designed separately, not an inversion: look at both.

**Type**: Anybody, wide (`--wide`), for names of things and big numbers only; Spline Sans (`--body`) for everything else;
STIX Two (`--math`, through `<i>`) for Greek letters and formula variables; Spline Sans Mono for typed syntax. Sentence
case everywhere, no all-caps labels. Numbers that line up use `tabular-nums`.

**Surfaces and shapes**
- Panels are `.card`: nearly opaque, so text never fights the film, with the edges of two slices showing below. No
  backdrop blur, frosted glass or glossy highlights. Don't nest cards; divide inside one with space or a `--line` rule.
- Words are pills (`.tok` in inputs, `.mtok` in text), and only words and formula variables get that rim. Buttons and
  inputs are rounded rectangles, except the Formula tab's example buttons, which hold word pills. Corners: 20px for
  panels, 14 to 18 for main inputs, 12 for small controls.
- At most one filled accent button per tool (Compute, Solve). Everything else is a quiet `.chip` or a text link.
- Tool icons are 21px line glyphs, stroke 1.6, in `currentColor`, drawing what the tool does. No emoji.

**Motion** must mean something: a new answer arrived, or two things correspond (a result and its dot on the map).
Movement is slow and drifting in the background, quick and soft-landing (`--out`) in the foreground, never bouncy.
Skip arrival motion while a slider is redrawing results. Under reduced motion nothing moves.

**Scenery** (`js/scene.js`: film, header word field, panel edges) stays behind the work. Results never depend on it, it
works without WebGL, and it stays dim enough to read over. It must never cover or compete with an answer: the field's
own labels leave when a result arrives.

**Words the page chooses to show** (header field, examples, defaults) should be pleasant or neutral everyday words.
Cole asked for this in the header, after a random sample opened with men's names and "assassinated". Never name a random sample of the
vocabulary; use unnamed dots, or add to `FIELD_WORDS`. Real results are never filtered for tone.

**Copy**: short, plain and literal. Buttons say what they do ("Compute", "Copy link"), hints say what to enter ("Enter at
least two clues."). Mystery belongs to the visuals, never to labels or instructions. Captions name roles ("the shaded
band"), not hues, which change with the theme.

**Phones** get the same page, not a reduced one, with calmer scenery (the field has no labels). Results come before
diagrams, main controls are at least 44px tall, and nothing may be wider than the screen.

## Checking a change

```
python tests/smoke.py         # Playwright; --quick skips clicking every example (needs: pip install playwright, playwright install chromium)
                              # --only=1,2 runs some parts; parts are independent, so run them side by side to save time
```

For anything visual, also take a screenshot (desktop and a 390-pixel-wide phone, dark and light) and look at it. Tests passing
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
  `data/senses/WORDNET-LICENSE.txt` must ship with the sense data. The LMMS-SP vectors may be
  redistributed, by the author's permission (`README.md`, "Sources and licenses"); keep their credit too.

## Deploying

Cole hosts the page himself (Hostinger, Apache). Upload `index.html`, `app.css`, `js/`, `demo.html`, `data/`,
`docs/word-arithmetic.pdf` and `.htaccess`. Don't upload `raw/`, `tests/`, `*.py`, `*.tex` or `*.md`; `.htaccess`
blocks `.py` and `.tex` if they are uploaded anyway, but not `.md`. Bridge links to `games/trestle/`, so upload the game too; `games/` says
which of its files.
