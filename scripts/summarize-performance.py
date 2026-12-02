"""Aggregate only verified comparisons; never treat traced runs as benchmarks."""
import collections
import json
import statistics
from pathlib import Path

ROOT = Path("outputs/performance")
NAMES = [
    "verified-before-1000.json",
    "verified-after-1000.json",
    "verified-official-1000.json",
    "verified-next-1000.json",
    "verified-production-1000.json",
    "verified-final-production-1000.json",
    "verified-delivery-1000.json",
] + sorted(path.name for path in ROOT.glob("verified-scale-*.json"))

summary = {}
for name in NAMES:
    path = ROOT / name
    if not path.exists():
        continue
    rows = json.loads(path.read_text(encoding="utf-8"))
    groups = {}
    for theme in ("light", "dark"):
        selected = [row for row in rows if row["theme"] == theme]
        if not selected:
            continue
        assert len(selected) == 3, "Require three complete runs per theme"
        assert all(row.get("fixtureVerified") and row.get("themeVerified")
                   and not row.get("traced") for row in selected)
        groups[theme] = {
            "runs": len(selected),
            **{key: statistics.median(row[key] for row in selected)
               for key in ("meanMs", "p95Ms", "scriptSeconds", "taskSeconds", "heapBytes")},
            "slowFramePercent": statistics.median(
                100 * row["over33ms"] / row["frames"] for row in selected),
            "longTasks": statistics.median(len(row["longTasks"]) for row in selected),
        }
    summary[name] = groups
(ROOT / "verified-summary.json").write_text(
    json.dumps(summary, indent=2), encoding="utf-8")

traces = {}
allowed = {"Paint", "Layout", "UpdateLayoutTree", "CompositeLayers", "RasterTask",
           "FunctionCall", "RunTask", "MinorGC", "MajorGC"}
for path in ROOT.glob("verified-trace-*.trace.json"):
    counts, duration = collections.Counter(), collections.Counter()
    for event in json.loads(path.read_text(encoding="utf-8")).get("traceEvents", []):
        if event.get("ph") == "X" and event.get("name") in allowed:
            counts[event["name"]] += 1
            duration[event["name"]] += event.get("dur", 0) / 1000
    traces[path.name] = {
        "count": dict(counts), "durationMs": dict(duration),
        "warning": "Nested durations are not additive CPU; traced runs excluded from comparisons",
    }
(ROOT / "verified-trace-summary.json").write_text(
    json.dumps(traces, indent=2), encoding="utf-8")
print(json.dumps(summary, indent=2))
