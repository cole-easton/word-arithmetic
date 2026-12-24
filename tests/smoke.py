"""Browser checks for the Word Arithmetic page.

Run from the project folder:
    pip install playwright
    playwright install chromium
    python tests/smoke.py            # about two minutes
    python tests/smoke.py --quick    # skips clicking every example
    python tests/smoke.py --only=1,2 # only some parts: 1, 2, 3word, 3nb, 4, 5, 6 (they are independent, so they can run
                                     # at the same time in separate terminals)

Set CHROME=/path/to/chrome to use an installed browser instead of Playwright's.
Exits with status 1 if anything fails, and prints what failed.

What it checks:
  1. The plain page (index.html) and the demo (index.html?demo) load in all three modes (GloVe, Numberbatch, word senses) and every tab
     opens without a script error.
  2. On the plain page, empty tools show no red errors and hide their result areas.
  3. On the demo, every example button in every tab runs without a red error (GloVe and Numberbatch; skipped
     with --quick).
  map. The Formula map (run it with --only=map): the distances drawn from the result follow the cosines for every word shown, the
     formula's own included, and most pairs of the main vectors keep their side of perpendicular.
  4. The Bridge score families agree with their closed forms (see the write-up, "One family of scores"):
     two poles at α = 0 is the power mean of distances, at β = 0 the power mean of cosines; the moving anchor at
     ψ = 45° and 135° is the same pair; the incomplete-beta table matches direct integration.
  5. Links round-trip: a Bridge link reopens with the same settings, an old-style link migrates, and an old
     demo.html link leads to the demo with its settings.
  6. Words with similar vectors get similar colors, the field in the header turns to face each result, light mode is remembered, and nothing overflows a phone screen.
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

        if wants("map"):
            print("map. The Formula map keeps the order of closeness")
            pg, errors = open_page(browser, DEMO)
            pg.evaluate("() => { F1.value = 'μ'; run1() }")
            check(pg.evaluate("document.querySelectorAll('#svg g.dot').length") == 9 and not red_messages(pg, "formula"),
                  "μ alone, a formula without words, draws its map")
            for mode, formulas in (("word", ["king - man + woman", "mean(cat, dog, horse)", "cat + dog"]),
                                   ("nb", ["cat + pepper - tomato", "king - man + woman"])):
                if mode != "word":
                    switch(pg, mode)
                for f in formulas:
                    r = pg.evaluate("""f => {
                        F1.value = f; run1();
                        const unit = p => { const l = norm(p.v); return Array.from(p.v, x => x / l) };
                        const ri = lastPts.findIndex(p => p.kind === 'res'), u = unit(lastPts[ri]);
                        const dots = [...document.querySelectorAll('#svg g.dot')].map(g => g.querySelector('circle:last-of-type'));
                        const at = i => [+dots[i].getAttribute('cx'), +dots[i].getAttribute('cy')], [x0, y0] = at(ri);
                        const pts = lastPts.map((p, i) => ({w: p.label, cos: unit(p).reduce((s, x, j) => s + x * u[j], 0),
                            px: Math.hypot(at(i)[0] - x0, at(i)[1] - y0)})).filter((_, i) => i !== ri);
                        const bad = [];
                        for (const a of pts) for (const b of pts) if (a.cos > b.cos + 1e-5 && a.px >= b.px) bad.push(a.w + '/' + b.w);
                        const ix = k => lastPts.map((p, i) => p.kind === k ? i : -1).filter(i => i >= 0), X = lastPts.map(unit);
                        const cosOf = (a, b) => a.reduce((s, x, j) => s + x * b[j], 0) / Math.hypot(...a) / Math.hypot(...b);
                        const step = R => mapVectors(ix('in'), ix('nb'), ri).map(([a, b]) => R[b].map((x, j) => x - R[a][j]));
                        const T = step(X), M = step(lastPts.map((_, i) => at(i))); let off = 0, tot = 0;
                        for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
                            const c = cosOf(T[i], T[j]); if (Math.abs(c) < 0.05) continue;
                            tot += Math.abs(c); if (c * cosOf(M[i], M[j]) <= 0) off += Math.abs(c) }
                        return {vecs: T.length, off: off / tot, main: cosOf(T[0], T[1]) * cosOf(M[0], M[1]) > 0, n: pts.length, bad, cap: document.querySelector('#cap').textContent};
                    }""", f)
                    check(r["n"] > 8 and not r["bad"], f"{mode}: {f}: all {r['n']} words in order" + (f" (wrong: {r['bad'][:4]})" if r["bad"] else ""))
                    check(r["vecs"] == 12 and r["off"] < 0.2, f"{mode}: {f}: directions of the 12 main vectors ({100 * r['off']:.0f}% wrong, weighted)")
                    if mode == "nb":
                        check(r["main"], f"{mode}: {f}: the top word lies on its true side of the first word")
                    check(r["cap"].startswith(f"All {r['n']} words"), f"{mode}: {f}: the caption says so")
            check(not errors, "no script errors")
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
