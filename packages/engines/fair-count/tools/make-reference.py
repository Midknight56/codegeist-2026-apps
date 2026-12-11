"""Writes test/reference.json: reference values for the ratio, its range and chi-squared with the Yates correction,
made with scipy (the statistics library). Run: python tools/make-reference.py > test/reference.json
Layout of the 2 by 2 table passed to scipy: [[a, b], [c, d]] (rows: kind K or not, columns: release R or not)."""
import json, random, scipy
from scipy.stats import chi2_contingency
from scipy.stats.contingency import relative_risk

cases = [(19, 45, 26, 334), (20, 192, 25, 187), (6, 142, 39, 237), (83, 1273, 1489, 52300)]
random.seed(20261206)
for _ in range(40):
    a = random.randint(1, 60); c = random.randint(1, 300); b = random.randint(1, 120); d = random.randint(5, 900)
    cases.append((a, c, b, d))
out = {"scipy": scipy.__version__, "note": "ratio and range from scipy.stats.contingency.relative_risk(a, a+c, b, b+d); chi2 from chi2_contingency([[a,b],[c,d]], correction=True)", "cases": []}
for a, c, b, d in cases:
    rr = relative_risk(a, a + c, b, b + d)
    ci = rr.confidence_interval(0.95)
    chi = chi2_contingency([[a, b], [c, d]], correction=True)[0]
    out["cases"].append({"a": a, "b": b, "c": c, "d": d, "ratio": rr.relative_risk, "low": ci.low, "high": ci.high, "chi": chi})
print(json.dumps(out, indent=1))
