# Word Arithmetic: roadmap

Ideas that have been discussed but not built, with enough detail to pick them up later. What is already built is
described in `docs/word-arithmetic.pdf`; how to run and maintain the page is in `README.md`.

Each idea has a status: **on hold** (designed, waiting on a decision), **open** (worth doing, no design yet), or
**done** (kept briefly for reference, then removed).

## Next

### Permission for the LMMS-SP vectors

The sense vectors come from the authors' figshare release (doi:10.6084/m9.figshare.21975734.v1), which lists no
license, and the LMMS code's GPL v3 doesn't clearly cover the data. Writing to the author (Daniel Loureiro) to ask
which license applies would settle it; if the answer is CC BY or similar, the credit already on the page covers it.

## Designed, not scheduled

### A labels setting: none, some or all

**Background.** Bridge's score has two controls that are also maps: the (α, β) square and the (t, κ) ring
(`js/bridgemap.js`; write-up, "The map of the square"). Bold lines separate regions with different top words, and `bmLabels`
writes each region's top word on the map. Thin regions often get no label: for the clues `forest, knight, sand` on the ring
("moving anchor"), *dunes* (a sliver beside the hole near t = 0, at most 14 pixels thick) and *green* (4 to 9 pixels thick, at
the rim) have none. A rule that labels them was built and tried in December 2026. Cole preferred the calmer old rule as the
default, and suggested a global setting with three choices:

- **None**: no labels. The lines, shading and marked dots stay.
- **Some**: the rule the page uses now (below).
- **All**: the rule that was tried (below).

**Some (the current rule).** Sizes are in CSS pixels.
1. A word whose box fits inside its region, 6 clear of the marked dots, goes where the box has the most room.
2. Otherwise it gets a pointer: the word sits inside a labeled region with 3 to spare, 7 from the dots and 5 from other labels,
   and a line of length 12 to 60 runs to one of the thickest places of its own region. The line may cross only those two
   regions, and no label or dot. The shortest line wins.
3. A region under 3 thick, or with no such place, gets neither.

**All (tried, then removed).** The same, with four changes in the pointer part of `bmLabels`:
1. *The ring's hole can hold labels.* The box must fit in the hole's circle. The hole's pixels have the empty list, so a host
   without a word (`{}`) also passes the test that the line crosses only two regions. Without this *dunes* has no place.
2. *Labels in the hole keep off its middle*, by adding up to 16 to the length being minimized, so that two fit. Without it,
   `fire, poem` in Numberbatch shows *poetry* but not *flames*.
3. *Smaller margins*: 1 instead of 3 inside the host, and lines from 8 long instead of 12.
4. *Thinner targets*: if no pointer reaches the thickest places, try places of middling thickness, then any at least 3 thick.
   *Green* needs this: its thickest place is at t = 0, where the band beside it is too narrow for the word.

It doesn't label literally everything (step 3 still applies), so the choice may need another name, such as "more". The code,
as replacements in the pointer loop:

```js
// instead of `let tips=[]` … `tips=L}`, the `continue` and the thinning to 40 tips:
const levels=[];for(let t=Math.ceil(3*px);;t++){ /* same scan for L */ if(!L.length)break;levels.push(L)}
let best=null;for(const L of new Set([levels[levels.length-1],levels[levels.length>>1],levels[0]])){if(best||!L)break;
  const step=Math.ceil(L.length/60),tips=L.filter((_,k)=>k%step===0);
  /* the loops over y, x and tips, with: */
  const host=words.find(k=>k.at&&k.inside(x-1,y-1,q.W+2,q.H+2))||(m.fam==='anchor'&&
    Math.hypot(Math.abs(x+q.W/2-G/2)+q.W/2,Math.abs(y+q.H/2-G/2)+q.H/2)<AR_0*G/2-px&&{});if(!host)continue;
  const mid=host.at?0:Math.max(0,16*px-Math.abs(y+q.H/2-G/2));
  if(d<8*px||d>60*px||(best&&d+mid>=best.d))continue;
  if(ok)best={d:d+mid,x,y,ex,ey,tx,ty};
}
```

**To decide.**
- *What "global" covers*: only Bridge's two maps, or every figure with word labels (the Formula map, Axes, Plot, Eigen, Paths,
  Centers)? "Some" and "all" are defined only for the maps so far; each other figure would need its own meaning for them.
- *Where it goes*: beside "Show regions" if it covers only the maps, or with "Copy link" and "Light mode" (`.util` in
  `index.html`) if it covers the whole page.
- *Remembered or linked*: a page-wide choice could be remembered like the light and dark choice; a Bridge choice should be in
  the link like the other controls.

**To build it for the maps.** Suggested default: "some", so that old links look the same.
- Add a control (a three-way choice; suggested id `bmaplabels`) next to `bmapon` in `index.html`. Add it to `CONTROLS`
  (`js/modes.js`) and to the `bridge` entry of `LINKF` (`js/links.js`), and check that `applyLink` restores it.
- `bmBuild` ends with `await bmLabels({fam,G,order,lists},S,alive)`, on a copy of the map at one point per CSS pixel. Keep that
  copy, so that changing the setting redraws only the labels. For "none", empty the label element (`BM_FAM[fam].lab`).
- `m.done` is set after the labels, and the tests wait for it. A redraw needs the same run token (`BM.run`), and `bmLabels` must
  keep yielding: the scan over places is its slow part.
- Tests (part 7 of `tests/smoke.py`): under "all", `forest, knight, sand` labels both *dunes* and *green*, and `fire, poem` in
  Numberbatch labels both *flames* and *poetry*; under "none" there are no labels; every label sits in, or points to, its own
  word's region (already tested for "some"); a link restores the setting.
- Look at both themes and a phone. Clues that show it well on the ring: `honey, butter, crown`; `guitar, lamp, door`;
  `music, guitar, cloud`; `chess, bank`; and in the word senses `bird, heart`.

### Floors and ceilings in Bridge (anchors inside 0 to 1)

**Background.** Bridge ranks a candidate word by a kind of average of its cosines c₁ … cₙ with the clues (cosine:
1 = same direction, 0 = unrelated, −1 = opposite). One of its two score families, the *moving anchor*, averages
each cosine's distance from an anchor point t: it takes the power mean of |cᵢ − t| with exponent k and reports it
measured back from t (t + mean if t is below the cosines, t − mean if above), so the score stays on a cosine
scale. On the page, the anchor is set by an angle ψ from 45° to 135° on an arc, with t = ½(1 − tan ψ):

- ψ = 45°: t = 0. The power means of the cosines themselves ("be far above 0").
- ψ = 90°: t = ±∞. The soft minimum −(1/κ) ln mean e^(−κc).
- ψ = 135°: t = 1. The power means of 1 − c, which rank like power means of distances ("be close to 1").

So the page only uses anchors *outside* the interval (0, 1). The write-up's section "One family of scores" has the
derivation (risk aversion −u″/u′ = κ / (1 + (2c − 1) cot ψ)).

**The question.** Continuing the arc past its ends puts the anchor *inside* (0, 1): past the left end, ψ from 45°
down to 0° moves t from 0 up to ½; past the right end, ψ from 135° up to 180° moves t from 1 down to ½.

**Taken literally, that is meaningless**: with t inside the range of cosines, |c − t| first shrinks and then grows as c
passes t, so a word far *below* the anchor scores like one far above it, rewarding unrelated words. (In terms of the
formula above, the risk aversion changes sign inside the data.)

**With a clamp it is meaningful.** The page already clamps at t = 0: a negative cosine counts as 0. Applying the
same rule at any t gives two new kinds of score:

- **Floor** (anchor below, t in (0, ½)): score = t + M_k(max(cᵢ − t, 0)). Links weaker than t are worth nothing;
  with k ≤ 0 a single such link sets the score to t (the bottom). Meaning: every clue must clear t, then the
  margins above it are balanced. This shows the cosine family's anchor at 0 was always an arbitrary floor
  ("unrelated = orthogonal"); in a space where unrelated words typically sit at cosine 0.1–0.2, a floor there means
  "only links above chance count".
- **Ceiling** (anchor above, t in (½, 1)): score = t − M_k(max(t − cᵢ, 0)). Links stronger than t count as fully
  satisfied; only shortfalls below t are compared. Meaning: being closer than t to a clue earns nothing extra
  (a cap, as in scoring rules that compare a guess with a known answer).

**Not continuous at the bottom.** At t = ½ a floor and a ceiling are different scores (one counts only excess above
½, the other only shortfall below ½), so the full half-turn of ψ has a seam at ψ = 0° / 180°, which falls in the gap
at the bottom of the arc.

**Options for the page** (undecided):
1. Extend the arc to the whole half-turn of ψ, seam in the bottom gap: the left end becomes a floor at ½, the
   anchor-at-0 and anchor-at-1 points move up the sides, the right end becomes a ceiling at ½.
2. Keep the arc as it is and add floors and ceilings as separate controls (a "floor t" and "ceiling t", each
   applied to either family), since they are a different idea from moving the anchor.

Either way: the strength κ = A(½) and the exponent k = 1 − (κ/2) tan ψ formulas still apply; update the write-up.

## On hold

### "For every word" conditions in Solve

**Why.** To search for good bridge puzzles, of the kind in daily word games: for an answer c, find clues a and b that are each close to c,
far from each other, and such that c is the best bridge between them, beating every other word. The last part is a
condition over the whole vocabulary, which Solve can't express today.

**Example, in the proposed form.** For the answer *bat*:

```
Unknowns:  a (word), b (word), v (every word)
condition: min(sim(a, bat), sim(b, bat)) >= min(sim(v, a), sim(v, b)) + 0.05
minimize:  sim(a, b)
```

The condition says that bat's weaker link to the clues beats every other word's weaker link by 0.05, which is
Bridge at p = ∞. "Both clues are near bat" follows from it. A three-clue round uses `min(…, …, …)`.

**Two ways to write it** (undecided):

1. A third kind of unknown, *every word*, declared like the others. A condition that uses it must hold for every
   vocabulary word not already in the system (so the answer isn't its own competitor). Allowed in conditions only;
   an objective "for all v" means nothing. Reads like ∀v.
2. A quantifier inside a formula, e.g. `maxover(v, min(sim(v, a), sim(v, b)))`, the largest value over vocabulary
   words v. More flexible (two different maxima can appear in one condition), but adds a bound variable that exists
   only inside the function and makes formulas harder to read.

Both are equally expressive for the puzzle and cost the same.

**How it would be computed.** A condition with v is replaced by its worst case over v: `L >= R` becomes
min over v of (L − R) ≥ 0, found by scanning the vocabulary (about 50,000 common words, two dot products each,
10–20 ms). That is too slow to run for every candidate in a 200,000-word scan, so the vocabulary search would rank
candidates by the rest of the system first and run the check on the best few hundred. Expect a few seconds per
solve. The free (continuous) solution can use the same scan, with the gradient taken at the worst word (Danskin's
theorem). The dimension count would be approximate for these conditions, since a worst case isn't smooth.

**Related, and useful with or without it:**

- **Skip forms of words in the system**: a checkbox beside "Skip words already in the system", dropping candidates
  that share a stem with any word in the system (*bats*, *batting*, *batsman* for *bat*). The vectors don't know
  spelling, so without this the closest clues are mostly forms of the answer.
- **A dedicated Puzzle tool** as an alternative: given an answer, search all pairs from its few hundred nearest
  neighbors, drop forms of the answer, keep pairs for which the answer is the top Bridge word by a margin, and rank
  by how unrelated the clues are. Exhaustive for one answer, so faster and surer than Solve, but it only answers this
  one question. A sense-mode version could show which meaning of the answer each clue uses.

**Workaround until then.** In Solve, fix c to a word: conditions `sim(a, c) >= 0.45` and `sim(b, c) >= 0.45`,
minimize `sim(a, b)`. Then paste each pair of clues into Bridge at p = ∞ and check that c comes first with a clear gap.
Thresholds around 0.4–0.5 work; 0.7 is too high for GloVe, where most words have at most one neighbor that close.

## Open

- **Better pair search in Solve.** With two or three word unknowns, the vocabulary search starts from the free
  solution rounded to nearby words and improves one unknown at a time, so it can miss good answers when the free
  solution is spread over a large family. Seeding it from each word's nearest neighbors (Paths already stores these)
  would find close pairs reliably: the closest pair is almost always one word's nearest neighbor.
- **`reflect(x, a, b)`**: the mirror image of x across the hyperplane halfway between a and b, i.e.
  x − 2((x − m)·d)d with m the midpoint of a and b and d the unit vector from a to b. Sends a to b exactly, and moves
  every x only along the a–b direction, by twice its distance from that hyperplane. Complements `rotate`.
- **Another language.** Aligned word vectors put several languages in one space, so formulas could mix them
  (`roi - homme + woman`). The multilingual Numberbatch file (78 languages, about 3 GB) is the natural source now that
  the English one is in; fastText's aligned vectors and MUSE are alternatives. Needs new data files of similar size.
- **Words in context.** Sense vectors for a word as used in a given sentence, rather than one vector per word or per
  WordNet sense. Would need a language model, so probably out of scope for a static page.
- **Link previews on the hosted site.** Add `<meta property="og:…">` tags and a preview image to `index.html`
  so links shared from the hosted site show a title, description and picture.
- **Preview picture for the published Claude copy.** Its automatic screenshot fails because the page is large; a
  picture can be set from the artifact's Share menu, or added as a file.
- **Sense-mode Paths responsiveness.** One step of the sense-mode route search still blocks the page for about
  200 ms; splitting it like the others would bring it under 100 ms.

## Done (recent)

- A map on Bridge's (α, β) square (`js/bridgemap.js`; write-up: "The map of the square"): lines where the list
  changes, bolder the higher the place that changes, with the current top word's region and the current list's part of it shaded,
  and a label for each top word (with a pointer when its region is too thin to hold one). Every contender for the top K is found exactly first, so
  the whole square needs only a few dozen words. Possible follow-up: showing a region's words on hover.
- The moving anchor's arc and strength slider became one ring: the angle is the anchor t, the distance from the center the
  strength κ. It has the same map, dots for the named settings, and typed t and κ. A boundary can end on the hole or a flat
  end, never on the rim (write-up: "The ring of anchors").
- The maps' lines are drawn smoothly from interpolated scores; hard-edged pixels made the ring's near-parallel lines shimmer.
- Fixed: with every cosine on the wrong side of the anchor (possible in word senses with t near 0), the anchor score was
  not a number, and wrong words could fill the list.
- Fixed: at large α (38 and up in tests) with β ≠ 0, words with a tiny positive cosine could head a two-pole list,
  because two huge numbers cancelled in the table for u.

- Bridge scores unified into two families (write-up: "One family of scores"). *Two poles*: u′(c) = c^(−α)(1 − c)^β,
  picked on a square; its edges are the power means of cosines (β = 0) and of distances (α = 0). *Moving anchor*:
  power means of |c − t|, picked on an arc via ψ with t = ½(1 − tan ψ), plus a strength κ; passes through the soft
  minimum. Every earlier setting reproduces identically, and old links migrate. Possible follow-up: showing a setting from one family as the nearest point of the other.

- Numberbatch as a third mode (Words · Numberbatch), with data credits and licenses on the page, in the README and
  in the write-up.

- `rotate(x, a, b[, θ])` and `dist(a, b)` in every formula box.
- Eigen tab and `pc(n, words…)`.
- File architecture: one page, with the demo as `index.html?demo` (`demo.html` redirects), instead of a second page
  generated by a script; CSS in `app.css`, code split by tool into `js/`; one place (`starter()` in `js/modes.js`)
  decides what the boxes start with. Each tool's file ends with its own controls; `js/main.js` keeps
  only what the tools share. Possible follow-up: saving and restoring a tool's inputs per mode (`VALS`) is still one
  long line in `setMode`.
- Plain and demo versions, with short and long descriptions.
- Empty result and figure areas hidden until there is something to show.
