"""Browser checks for the Word Arithmetic page.

Run from the project folder:
    pip install playwright
    playwright install chromium
    python tests/smoke.py            # about two minutes
    python tests/smoke.py --quick    # skips clicking every example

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
     ψ = 45° and 135° is the same pair; the incomplete-beta table matches direct integration.
  5. Links round-trip: a Bridge link reopens with the same settings, an old-style link migrates, and an old
     demo.html link leads to the demo with its settings.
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

        if not QUICK:
            print("3. Every example on the demo")
            pg, errors = open_page(browser, DEMO)
            for mode in ("word", "nb"):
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
