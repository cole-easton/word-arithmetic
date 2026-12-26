"""Browser checks for the Word Arithmetic page.

Run from the project folder:
    pip install playwright
    playwright install chromium
    python tests/smoke.py            # about two minutes
    python tests/smoke.py --quick    # skips clicking every example
    python tests/smoke.py --only=1,2 # only some parts: 1, 2, 3word, 3nb, 4, 5, 6, 7, 8 (they are independent, so they can run
                                     # at the same time in separate terminals)

Set CHROME=/path/to/chrome to use an installed browser instead of Playwright's.
Exits with status 1 if anything fails, and prints what failed.

What it checks:
  1. The plain page (index.html) and the demo (index.html?demo) load in all three modes (GloVe, Numberbatch, word senses) and every tab
     opens without a script error.
  2. On the plain page, empty tools show no red errors and hide their result areas.
  3. On the demo, every example button in every tab runs without a red error (GloVe and Numberbatch; skipped
     with --quick).
  4. The Bridge score families agree with their closed forms (see the write-up, "One family of scores"):
     two poles at α = 0 is the power mean of distances, at β = 0 the power mean of cosines; the moving anchor at
     ψ = 45° and 135° is the same pair; the incomplete-beta table matches direct integration and never decreases,
     even at large α and tiny cosines.
  5. Links round-trip: a Bridge link reopens with the same settings, an old-style link migrates, and an old
     demo.html link leads to the demo with its settings.
  6. Words with similar vectors get similar colors, the field in the header turns to face each result, light mode is remembered, and nothing overflows a phone screen.
  7. The maps on Bridge's square and ring: at sampled points, the region is the list the page computes there; it can be turned off, and
     a link remembers that. Clicking a dot on either control picks that dot, and typed anchors work.
  8. Bridge's "Trestle" button switches to Numberbatch, turns centering off, sets the score and keeps the clues, on both controls.
"""
import math, os, pathlib, random, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = lambda page, frag="": ROOT.as_uri() + "/" + page + frag
DEMO = "index.html?demo"
TABS = ["formula", "solve", "axes", "plot", "eigen", "bridge", "groups", "paths", "centers"]
EXAMPLES = {"formula": "ex", "solve": "sex", "axes": "aex", "plot": "qex", "eigen": "eex",
            "bridge": "bex", "groups": "gex", "paths": "pex"}
QUICK = "--quick" in sys.argv
ONLY = next((a[7:].split(",") for a in sys.argv if a.startswith("--only=")), None)
wants = lambda part: ONLY is None or part in ONLY
failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


def open_page(browser, page, frag=""):
    pg = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL(page, frag))
    pg.wait_for_function("window.__wa && window.__wa.SP", timeout=180000)
    pg.wait_for_timeout(1500)
    return pg, errors


def switch(pg, mode):
    button = {"word": "#modeWord", "nb": "#modeNB", "sense": "#modeSense"}[mode]
    pg.click(button)
    pg.wait_for_function(f"window.__wa.SP.id === '{mode}'", timeout=240000)
    pg.wait_for_timeout(1500)


def red_messages(pg, tab):
    return pg.evaluate(f"[...document.querySelectorAll('#tab-{tab} .msg.err')].map(m => m.textContent).join(' | ')")


def main():
    with sync_playwright() as p:
        chrome = os.environ.get("CHROME")
        browser = p.chromium.launch(**({"executable_path": chrome} if chrome else {}))

        if wants("1"):
            print("1. Pages, modes and tabs")
            for page in ("index.html", DEMO):
                pg, errors = open_page(browser, page)
                for mode in ("word", "nb", "sense"):
                    if mode != "word":
                        switch(pg, mode)
                    for tab in TABS:
                        pg.click(f"#t-{tab}")
                        pg.wait_for_timeout(400)
                    check(not errors, f"{page} in {mode} mode: no script errors" + (f" ({errors[:2]})" if errors else ""))
                pg.close()


        if wants("2"):
            print("2. Plain page with nothing entered")
            pg, errors = open_page(browser, "index.html")
            idle = pg.evaluate("[...document.querySelectorAll('.panel.idle')].map(p => p.id)")
            for tab in ("formula", "axes", "plot", "eigen", "groups", "paths", "centers"):
                check(f"tab-{tab}" in idle, f"{tab}: result areas hidden while empty")
            for tab in TABS:
                pg.click(f"#t-{tab}")
                pg.wait_for_timeout(300)
                check(not red_messages(pg, tab), f"{tab}: no red error while empty")
            pg.close()


        modes3 = [m for m in ("word", "nb") if wants("3" + m)]
        if not QUICK and modes3:
            print("3. Every example on the demo")
            pg, errors = open_page(browser, DEMO)
            for mode in modes3:
                if mode != "word":
                    switch(pg, mode)
                for tab, box in EXAMPLES.items():
                    pg.click(f"#t-{tab}")
                    pg.wait_for_timeout(300)
                    n = pg.evaluate(f"document.querySelectorAll('#{box} button').length")
                    bad = []
                    for k in range(n):
                        pg.evaluate(f"document.querySelectorAll('#{box} button')[{k}].click()")
                        pg.wait_for_timeout(2500 if tab in ("solve", "groups", "paths") else 700)
                        msg = red_messages(pg, tab)
                        if msg:
                            bad.append(f"example {k + 1}: {msg[:80]}")
                    check(not bad, f"{mode} {tab}: {n} examples without errors" + (f" ({bad})" if bad else ""))
            check(not errors, "no script errors while running examples")
            pg.close()

        if wants("4"):
            print("4. Bridge score families")
            pg, errors = open_page(browser, DEMO)
            random.seed(1)
            sets = [[round(random.uniform(0.05, 0.95), 4) for _ in range(random.choice((2, 3, 4)))] for _ in range(60)]
            res = pg.evaluate("""sets => {
              const M = (x, q) => q === 0 ? Math.exp(x.reduce((s, v) => s + Math.log(v), 0) / x.length)
                                          : Math.pow(x.reduce((s, v) => s + Math.pow(v, q), 0) / x.length, 1 / q);
              const fitBeta = (a, b, v) => { const O = {a, b, U: betaU(a, b)}; let s = 0; for (const c of v) s += O.U(c); return betaFit(O, s / v.length) };
              const fitAnchor = (deg, kap, v) => anchorFit(Float64Array.from(v), v.length, {psi: deg * Math.PI / 180, kap});
              let worst = {dist: 0, cos: 0, anc45: 0, anc135: 0};
              for (const v of sets) {
                for (const p of [1, 2, 4, 9]) {          // α = 0, β = p/2 − 1  ⇔  1 − M_p(d)²/2
                  const d = v.map(c => Math.sqrt(2 - 2 * c)), want = 1 - M(d, p) ** 2 / 2;
                  worst.dist = Math.max(worst.dist, Math.abs(fitBeta(0, p / 2 - 1, v) - want));
                  worst.anc135 = Math.max(worst.anc135, Math.abs(fitAnchor(135, p - 2, v) - want));
                }
                for (const q of [1, 0.5, 0, -0.7, -1, -3]) { // β = 0, α = 1 − q  ⇔  M_q(c)
                  const want = M(v, q);
                  worst.cos = Math.max(worst.cos, Math.abs(fitBeta(1 - q, 0, v) - want));
                  worst.anc45 = Math.max(worst.anc45, Math.abs(fitAnchor(45, 2 * (1 - q), v) - want));
                }
              }
              // the table for interior (α, β) against midpoint-rule integration
              let table = 0;
              for (const [a, b] of [[1, 1], [0.5, 2], [2.5, 0.7], [0.3, -0.4]]) {
                const U = betaU(a, b), f = t => Math.pow(t, -a) * Math.pow(1 - t, b);
                for (const c of [0.15, 0.4, 0.83]) {
                  let s = 0; const N = 100000, h = (c - 0.5) / N;
                  for (let i = 0; i < N; i++) s += f(0.5 + (i + 0.5) * h);
                  table = Math.max(table, Math.abs(U(c) - s * h));
                }
              }
              return {...worst, table};
            }""", sets)
            check(res["dist"] < 1e-6, f"two poles, α = 0, equals the power mean of distances (max error {res['dist']:.1e})")
            check(res["cos"] < 1e-6, f"two poles, β = 0, equals the power mean of cosines (max error {res['cos']:.1e})")
            check(res["anc135"] < 1e-9, f"anchor at ψ = 135° equals the distance family (max error {res['anc135']:.1e})")
            check(res["anc45"] < 1e-9, f"anchor at ψ = 45° equals the cosine family (max error {res['anc45']:.1e})")
            check(res["table"] < 1e-5, f"interior table matches integration (max error {res['table']:.1e})")
            wrong = pg.evaluate("""() => { const bad = []; // cosines all beyond the anchor count as being at it
              for (const deg of [45, 46.9, 60]) for (const kap of [-0.5, 1, 1.5, 3]) { const psi = deg * Math.PI / 180, t = (1 - Math.tan(psi)) / 2;
                const M = anchorFit(Float64Array.of(t - 0.2, t - 0.1), 2, {psi, kap}); if (!(Math.abs(M - t) < 1e-9)) bad.push([deg, kap, M]) }
              return bad }""")
            check(not wrong, "cosines all beyond the anchor score as the anchor itself" + (f" ({wrong})" if wrong else ""))
            falls = pg.evaluate("""() => { const bad = [];
              for (const a of [0.5, 1, 1.7, 20, 40, 49.9, 88.5, 118.5, 198]) for (const b of [-0.4, 0.92, 7]) {
                const U = betaU(a, b); let last = -Infinity;
                for (let q = 0; q <= 900; q++) { const u = U(10 ** (-9 + q / 100) * 0.99);
                  if (Number.isNaN(u) || u < last) { bad.push([a, b]); break } last = u } }
              return bad }""")
            check(not falls, "u never decreases, at any α and down to cosines of 1e-9" + (f" ({falls})" if falls else ""))
            lists = pg.evaluate("""() => [['fish, river', 118.5], ['milk, cow', 40]].map(([clues, a]) => ['0.92', '∞'].map(b => {
              F2.value = clues; $('ba').value = a; $('bb').value = b; run3now();
              return [...document.querySelectorAll('#r3 li .w')].map(e => e.textContent).join() }))""")
            check(all(x == y for x, y in lists), f"at large α the list is the weakest link's {lists if any(x != y for x, y in lists) else ''}")
            pg.close()


        if wants("5"):
            print("5. Links")
            pg, errors = open_page(browser, DEMO, "#bridge?c=violin%2C+arrow&bscore=anchor&bpsi=74.5&bk=0.6")
            pg.wait_for_timeout(1500)
            got = (pg.input_value("#bscore"), pg.input_value("#bpsi"), pg.input_value("#bk"))
            check(got == ("anchor", "74.5", "0.6"), f"a Bridge link reopens with its settings {got}")
            pg.close()
            pg, errors = open_page(browser, DEMO, "#bridge?c=violin%2C+arrow&bscore=hm&bq=0.7")
            pg.wait_for_timeout(1500)
            got = (pg.input_value("#bscore"), pg.input_value("#ba"), pg.input_value("#bb"))
            check(got == ("beta", "1.7", "0"), f"an old harmonic-score link migrates to α = 1.7, β = 0 {got}")
            check(not errors, "no script errors")
            pg.close()
            pg, errors = open_page(browser, "demo.html", "#bridge?c=violin%2C+arrow&bscore=anchor&bpsi=74.5&bk=0.6")
            pg.wait_for_timeout(1500)
            got = (pg.url.split("/")[-1].split("#")[0], pg.input_value("#bscore"), pg.input_value("#bpsi"))
            check(got == (DEMO, "anchor", "74.5"), f"an old demo.html link leads to the demo with its settings {got}")
            pg.close()

        if wants("6"):
            print("6. Look: colors, light and dark, narrow screens")
            pg, errors = open_page(browser, DEMO)
            near, far = pg.evaluate("""() => {
              const gap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }, near = [], far = [];
              for (let q = 0; q < 120; q++) { const i = 200 + q * 97, n = topk(row(i), 1, new Set([i]), SP.common)[0].i;
                near.push(gap(hueAt(i), hueAt(n))); far.push(gap(hueAt(i), hueAt(200 + (q * 7919) % 15000))) }
              const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; return [mid(near), mid(far)] }""")
            check(near < 40 < far, f"nearest neighbors have similar colors (median hue gap {near}°, random pairs {far}°)")
            missing = pg.evaluate("FIELD_WORDS.filter(w => !SP.has(w))")
            check(not missing, "every named word of the header's field is in the vocabulary" + (f" (missing {missing})" if missing else ""))
            off = []
            for f in ("duck + cow", "paris - france + japan", "king - man + woman", "hot - cold"):
                pg.evaluate("f => { F1.value = f; run1() }", f)
                pg.wait_for_timeout(3500)
                x, y, z = pg.evaluate("deepTurn(deepAim.at, deepTh, deepPh)")
                if max(abs(x), abs(y)) > 0.05 or z <= 0:
                    off.append(f"{f}: {x:.2f}, {y:.2f}, {z:.2f}")
            check(not off, "the header's field turns each result to the front" + (f" ({off})" if off else ""))
            pg.click("#theme")
            pg.reload()
            pg.wait_for_function("window.__wa && window.__wa.SP", timeout=180000)
            check(pg.evaluate("document.documentElement.dataset.theme") == "light", "light mode is remembered")
            pg.set_viewport_size({"width": 390, "height": 844})
            wide = []
            for tab in TABS + ["reference"]:
                pg.click(f"#t-{tab}")
                pg.wait_for_timeout(500)
                if pg.evaluate("document.documentElement.scrollWidth > innerWidth"):
                    wide.append(tab)
            check(not wide, "no tab is wider than a phone screen" + (f" ({wide})" if wide else ""))
            check(not errors, "no script errors")
            pg.close()

        if wants("7"):
            print("7. The maps on Bridge's square and ring")
            pg, errors = open_page(browser, DEMO, "#bridge?c=spider%2C+internet")
            done = "() => BM.map && BM.map.done && BM.key === BM.spec.key"
            pg.wait_for_function("() => BM.map", timeout=60000)
            size = pg.evaluate("[BM.map.G, $('bmap').width, $('bmap').height]")
            check(size[0] == size[1] == size[2], f"the first drawing fills the whole square {size}")
            pg.wait_for_function(done, timeout=60000)
            tips = pg.evaluate("""() => { const m = BM.map, G = m.G, at = (x, y) => SP.label(m.lists[m.order[Math.min(G - 1, (1 - y) * G | 0) * G + Math.min(G - 1, x * G | 0)]][0]);
              const spans = [...document.querySelectorAll('#bmaplab span')], ends = [...document.querySelectorAll('#bmaplab circle')];
              const out = spans.filter(s => s.className), own = spans.filter(s => !s.className);
              return {out: out.map((s, k) => [s.textContent, at(ends[k].getAttribute('cx') / SQ_W, ends[k].getAttribute('cy') / SQ_W)]),
                      own: own.map(s => [s.textContent, at(parseFloat(s.style.left) / 100, parseFloat(s.style.top) / 100)])} }""")
            check(tips["out"] and tips["own"] and all(a == b for a, b in tips["out"] + tips["own"]), f"each label sits in, or points to, its own word's region {tips}")
            sample = """n => { // as many points as asked, a third of them near the right edge, where α is large
              const m = BM.map, G = m.G, names = m.lists.map(l => l.join()), bad = []; let r = 20261222;
              const rnd = k => (r = r * 16807 % 2147483647) % k;
              for (let t = 0; t < n; t++) { const i = t % 3 ? rnd(G) : G - 1 - rnd(30), j = rnd(G);
                $('ba').value = SQ_INV((i + 0.5) / G); $('bb').value = SQ_INV((j + 0.5) / G); run3now();
                if (BM.cur !== names[m.order[j * G + i]]) bad.push([$('ba').value, $('bb').value]) }
              return bad }"""
            ring = """n => { const m = BM.map, G = m.G, names = m.lists.map(l => l.join()), bad = []; let r = 20261222, seen = 0;
              const rnd = k => (r = r * 16807 % 2147483647) % k;
              while (seen < n) { const i = rnd(G), j = rnd(G), s = arcAt((i + 0.5) / G, (j + 0.5) / G, 0); if (!s || s[1] === INF) continue; seen++;
                $('bpsi').value = s[0]; $('bk').value = BK_INV(s[1]); run3now();
                if (BM.cur !== names[m.order[j * G + i]]) bad.push(s) }
              return bad }"""
            for mode in ("word", "nb", "sense"):
                if mode != "word":
                    switch(pg, mode)
                tops = pg.evaluate("""() => { const [spiral, hole] = B_EX_T[SP.id], kap = {word: 2.7, nb: 3, sense: 2.3}[SP.id];
                  $('bscore').value = 'anchor';
                  const top = (d, k) => { $('bpsi').value = d; $('bk').value = BK_INV(k); run3now(); return document.querySelector('#r3 li .w').textContent.trim() };
                  const around = k => [...new Set([45, 47, 50, 60, 75, 90, 105, 120, 135].map(d => top(d, k)))];
                  F2.value = spiral; const s = [top(45, kap), top(135, kap)];
                  F2.value = hole; return {s, hole: around(-1), avg: around(0), rim: around(INF)} }""")
                check(tops["s"][0] != tops["s"][1], f"{mode}: first example for t: {tops['s'][0]} at t = 0, {tops['s'][1]} at t = 1")
                check(len(tops["hole"]) > 1 and len(tops["avg"]) == len(tops["rim"]) == 1,
                      f"{mode}: second example for t: the top word changes along the hole {tops['hole']}, not along κ = 0 or the rim")
            pg.evaluate("$('bscore').value = 'beta'")
            switch(pg, "word")
            for mode, clues, k, prior in (("word", "spider, internet", 5, 0), ("word", "river, money, bank, tree", 10, 0),
                                          ("sense", "violin, arrow", 5, 40)):
                if pg.evaluate("SP.id") != mode:
                    switch(pg, mode)
                pg.evaluate("([c, k, p]) => { $('k').value = k; $('bprior').value = p; F2.value = c; run3now() }", [clues, str(k), prior])
                pg.wait_for_function(done, timeout=60000)
                bad = pg.evaluate(sample, 24)
                check(not bad, f"{mode}: {clues}, top {k}: the map agrees with the list at 24 points" + (f" (not at {bad[:3]})" if bad else ""))
                pg.evaluate("$('bscore').value = 'anchor'; run3now()")
                pg.wait_for_function(done + " && BM.map.fam === 'anchor'", timeout=60000)
                spill = pg.evaluate("""() => { const G = BM.map.G, D = $('amap').getContext('2d').getImageData(0, 0, G, G).data; let n = 0;
                  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) if (D[(j * G + i) * 4 + 3] && !arcAt((i + 0.5) / G, 1 - (j + 0.5) / G, 1.01 / G)) n++;
                  return n }""")
                check(spill == 0, f"{mode}: {clues}: nothing is drawn outside the ring or in its hole" + (f" ({spill} pixels)" if spill else ""))
                bad = pg.evaluate(ring, 24)
                check(not bad, f"{mode}: {clues}, top {k}: so does the map on the ring" + (f" (not at {bad[:3]})" if bad else ""))
                pg.evaluate("$('bscore').value = 'beta'")
            pg.close()
            pg, errors2 = open_page(browser, DEMO, "#bridge?c=milk%2C+cow&bmapon=0")
            off = pg.evaluate("[$('bmapon').checked, $('bmap').classList.contains('on')]")
            pg.click("#bmapon")
            pg.wait_for_function(done, timeout=60000)
            check(off == [False, False] and pg.evaluate("$('bmap').classList.contains('on')"), "a link can hide the map, and the checkbox brings it back")
            wrong = []
            for a, b, name in pg.evaluate("SQ_MARKS.map(([a, b, name]) => [fmtV(a), fmtV(b), name])"):
                x, y = pg.evaluate("""([a, b]) => { $('bsq').scrollIntoView({block: 'center'});
                  const r = $('bsq').getBoundingClientRect(), z = r.width / SQ_BOX;
                  return [r.left + z * (SQ_X + SQ_W * SQ_G(parseInf(a))), r.top + z * (SQ_Y + SQ_W * (1 - SQ_G(parseInf(b))))] }""", [a, b])
                pg.mouse.click(x, y)
                got = (pg.input_value("#ba"), pg.input_value("#bb"))
                if got != (a, b):
                    wrong.append(f"{name}: {got}")
            check(not wrong, "clicking each dot on the square picks that dot" + (f" ({wrong})" if wrong else ""))
            pg.set_viewport_size({"width": 340, "height": 800})
            pg.select_option("#bscore", "anchor")
            pg.wait_for_selector("#barc", state="visible")
            pg.wait_for_timeout(500)
            wrong = []
            spot = """([d, k]) => { $('barc').scrollIntoView({block: 'center'}); const [x, y] = arcPos(d, k === null ? INF : k), r = $('barc').getBoundingClientRect(), z = r.width / AR_BOX[0];
              return [r.left + z * (AR_X + AR_W * x), r.top + z * (AR_Y + AR_W * (1 - y))] }"""
            now = "(() => { const O = bOpts(); return [O.deg, O.kap === INF ? null : O.kap] })()"
            for d, k, name in pg.evaluate("AR_DOTS.map(([d, k, s]) => [d, k === INF ? null : k, s])"):
                pg.mouse.click(*pg.evaluate(spot, [d, k]))
                if pg.evaluate(now) != [d, k]:
                    wrong.append(f"{name}: {pg.evaluate(now)}")
            check(not wrong, "clicking each dot on the ring picks that dot" + (f" ({wrong})" if wrong else ""))
            typed = []
            for t, k in (("-1", "3"), ("2", "∞"), ("∞", "0.5"), ("0.3", "-4")):
                for box, v in (("#bt", t), ("#bkt", k)):
                    pg.fill(box, v)
                    pg.press(box, "Enter")
                typed.append([pg.input_value("#bt"), pg.input_value("#bkt")])
            check(typed == [["-1", "3"], ["2", "∞"], ["±∞", "0.5"], ["0", "-1"]], f"typed anchors and strengths are kept, or moved to the nearest allowed value {typed}")
            check(not errors and not errors2, "no script errors")
            pg.close()

        if wants("8"):
            print("8. The Trestle button")
            state = "[SP.id, $('bctr').checked, F2.segments().filter(g => g.k === 'word').map(g => g.w).join(), ...document.querySelector(ID + ' [aria-pressed=true]')?.textContent.split('|') || []]"
            for control, box, setting in (("beta", "#bpreB", ["3", "0"]), ("anchor", "#bpreA", ["0", "6"])):
                pg, errors = open_page(browser, "index.html", f"#bridge?c=golf%2C+brass&bscore={control}")
                pg.click(f"{box} button:has-text('Trestle')")
                pg.wait_for_function("SP.id === 'nb' && $('r3').children.length > 1", timeout=120000)
                pg.wait_for_timeout(500)
                got = pg.evaluate(state.replace("ID", f"'{box}'")) + [pg.input_value(i) for i in (("#ba", "#bb") if control == "beta" else ("#bt", "#bkt"))]
                check(got == ["nb", False, "golf,brass", "Trestle"] + setting, f"{control}: it sets the space, centering and score, and keeps the clues {got}")
                pg.check("#bctr")
                pg.wait_for_timeout(500)
                check(pg.evaluate(state.replace("ID", f"'{box}'"))[3:] == [], f"{control}: it is no longer marked once the space is centered")
                check(not errors, "no script errors")
                pg.close()

        browser.close()

    print()
    if failures:
        print(f"{len(failures)} check(s) failed:")
        for f in failures:
            print("  - " + f)
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
