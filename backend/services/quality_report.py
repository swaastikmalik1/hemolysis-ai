"""PDF report for the ReCollect AI hospital quality analysis."""
from datetime import datetime

from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, Spacer

from services.reports import S, _build, _table

W = 174 * mm


def _pct(v):
    return "—" if v is None else f"{v * 100:.1f}%"


def _group_table(rows, use_rate, limit=40):
    head = ["Name", "Specimens", "Positive", "Rate", "Avg HI", "Status"] if use_rate else ["Name", "Specimens", "Avg HI", "Median HI", "Status"]
    body = [head]
    for r in rows[:limit]:
        if use_rate:
            body.append([r["name"][:34], f"{r['specimens']:,}", "—" if r["positive"] is None else f"{r['positive']:,}",
                         _pct(r["rate"]), f"{r['mean_hi']:.1f}", r["status"]])
        else:
            body.append([r["name"][:34], f"{r['specimens']:,}", f"{r['mean_hi']:.1f}", f"{r['median_hi']:.1f}", r["status"]])
    widths = [W * x for x in ((0.27, 0.12, 0.11, 0.1, 0.1, 0.3) if use_rate else (0.32, 0.14, 0.12, 0.12, 0.3))]
    return _table(body, widths)


def quality_report(res: dict, dataset: dict) -> bytes:
    story = [Paragraph("ReCollect AI — Hospital Hemolysis Quality Report", S["title"]),
             Paragraph(f"Dataset: {dataset['label']} ({dataset.get('original_filename') or 'demonstration'}) · "
                       f"Generated {datetime.now().strftime('%d %b %Y, %H:%M')}", S["sub"])]
    o, use_rate, st = res["overall"], res["use_rate"], res["settings"]
    cut = f"Global HI cutoff ≥ {st['global_cutoff']:g}" if st["global_cutoff"] is not None else "No global HI cutoff"
    if st["test_cutoffs"]:
        cut += f"; {len(st['test_cutoffs'])} test-specific cutoff(s)"
    flt = ", ".join(f"{k.replace('_', ' ')}: {v}" for k, v in (res.get("filters") or {}).items() if v) or "None"
    story.append(Paragraph(f"HI settings: {cut}. Minimum specimens per group: {st['min_specimens']}. Filters: {flt}.", S["p"]))

    story.append(Paragraph("Overall hospital quality overview", S["h"]))
    story.append(_table([["Total specimens", "Hemolysis-positive", "Observed rate", "Average HI"],
                         [f"{o['specimens']:,}", "—" if o["positive"] is None else f"{o['positive']:,}", _pct(o["rate"]), f"{o['mean_hi']:.1f}"]],
                        [W / 4] * 4))
    story.append(Paragraph(f"{res['test_records']:,} test-result records. Department source: {res['department_source']}.", S["small"]))

    for key, title in [("department", "Department-wise analysis"), ("nursing_unit", "Nursing unit / ward analysis"),
                       ("medical_service", "Medical service analysis"), ("encounter_type", "Encounter type analysis")]:
        rows = res[key]["rows"]
        if not rows:
            continue
        story.append(Paragraph(title, S["h"]))
        if key == "nursing_unit":
            rows = sorted(rows, key=lambda r: (r["status"] != "Higher than hospital average", -r["specimens"]))
        story.append(_group_table(rows, use_rate))
        if key == "nursing_unit" and len(rows) > 40:
            story.append(Paragraph(f"Showing 40 of {len(rows)} units (units above the hospital average first).", S["small"]))

    if res["tests"]:
        story.append(Paragraph("Test-wise analysis", S["h"]))
        body = [["Test", "Results", "Avg HI", "Cutoff", "Positive", "Rate"]]
        for t in res["tests"][:30]:
            body.append([t["name"][:40], f"{t['results']:,}", f"{t['mean_hi']:.1f}", "—" if t["cutoff"] is None else f"{t['cutoff']:g}",
                         "—" if t["positive"] is None else f"{t['positive']:,}", _pct(t["rate"])])
        story.append(_table(body, [W * x for x in (0.38, 0.12, 0.12, 0.12, 0.13, 0.13)]))

    story.append(Paragraph("Key findings and recommendations", S["h"]))
    if not res["findings"]:
        story.append(Paragraph("No area has an observed hemolysis level clearly above the hospital average.", S["p"]))
    for f in res["findings"][:25]:
        story.append(Paragraph(f"<b>FINDING:</b> {f['finding']}", S["p"]))
        story.append(Paragraph(f"<b>EVIDENCE:</b> {f['evidence']}", S["p"]))
        story.append(Paragraph(f"<b>AREA REQUIRING ATTENTION:</b> {f['area']}", S["p"]))
        story.append(Paragraph(f"<b>SUGGESTED INVESTIGATION:</b> {f['suggested']}", S["p"]))
        story.append(Spacer(1, 6))
    return _build(story)
