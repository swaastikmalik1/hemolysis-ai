"""PDF reports (ReportLab) for single predictions and batch analyses."""
import io
from datetime import datetime

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from core.config import DISCLAIMER, MODEL_LABELS
from services.features import LABELS

NAVY = colors.HexColor("#0F172A")
CRIMSON = colors.HexColor("#E11D48")
SLATE = colors.HexColor("#64748B")
LINE = colors.HexColor("#E2E8F0")
SOFT = colors.HexColor("#F8FAFC")

LIMITATIONS = [
    "The Sample Quality Patterns model was trained on a single retrospective dataset; its hold-out ROC-AUC is modest and results may not generalise to other laboratories.",
    "The Pre-Analytical Factors model was trained on synthetic (simulated) data and has no independent evaluation; its outputs are illustrative only.",
    "Risk categories are configurable cut-offs chosen for demonstration and are not clinically validated.",
    "SHAP values describe how the model used each input, not causal effects. Demographic attributes are not interpreted as causes.",
]

_ss = getSampleStyleSheet()
S = {
    "title": ParagraphStyle("t", parent=_ss["Title"], fontName="Helvetica-Bold", fontSize=17, textColor=NAVY, alignment=TA_LEFT, spaceAfter=2),
    "sub": ParagraphStyle("s", parent=_ss["Normal"], fontSize=9, textColor=SLATE, spaceAfter=10),
    "h": ParagraphStyle("h", parent=_ss["Heading2"], fontName="Helvetica-Bold", fontSize=11.5, textColor=NAVY, spaceBefore=12, spaceAfter=6),
    "p": ParagraphStyle("p", parent=_ss["Normal"], fontSize=9, leading=13, textColor=colors.HexColor("#334155")),
    "small": ParagraphStyle("sm", parent=_ss["Normal"], fontSize=7.8, leading=11, textColor=SLATE),
}


def _table(rows, widths, header=True):
    t = Table(rows, colWidths=widths, hAlign="LEFT")
    style = [("FONT", (0, 0), (-1, -1), "Helvetica", 8.5), ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
             ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
             ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), SOFT), ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8.5)]
    t.setStyle(TableStyle(style))
    return t


def _fig_to_image(fig, width_mm=170):
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=160, bbox_inches="tight")
    plt.close(fig)
    buf.seek(0)
    w, h = fig.get_size_inches()
    return Image(buf, width=width_mm * mm, height=width_mm * mm * h / w)


def _shap_chart(expl):
    items = [c for c in expl["contributions"]][:9][::-1]
    fig, ax = plt.subplots(figsize=(7.2, 3.2))
    vals = [c["contribution"] for c in items]
    ax.barh([c["label"] + (" *" if c["sensitive"] else "") for c in items], vals,
            color=["#E11D48" if v > 0 else "#0284C7" for v in vals], height=0.55)
    ax.axvline(0, color="#94A3B8", linewidth=0.8)
    ax.set_xlabel("SHAP contribution to predicted probability", fontsize=8)
    ax.tick_params(labelsize=7.5)
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    return _fig_to_image(fig)


def _header(story, project_title, heading):
    story.append(Paragraph("Hemolysis Analysis Report", S["title"]))
    story.append(Paragraph(f"{project_title}<br/>{heading} · Generated {datetime.now().strftime('%d %b %Y, %H:%M')}", S["sub"]))


def _footer(story):
    story.append(Paragraph("Important limitations", S["h"]))
    for line in LIMITATIONS:
        story.append(Paragraph(f"• {line}", S["p"]))
    story.append(Spacer(1, 8))
    story.append(Paragraph("Disclaimer", S["h"]))
    story.append(Paragraph(DISCLAIMER, S["small"]))


def _build(story) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                            title="Hemolysis Analysis Report", author="Hemolysis Analysis")
    doc.build(story)
    return buf.getvalue()


def prediction_report(rec: dict, notes: list[dict], project_title: str, recommendation: str) -> bytes:
    story = []
    _header(story, project_title, "Individual Prediction Report")
    W = 174 * mm
    summary = [["Prediction ID", rec["id"]], ["Date and time (UTC)", rec["created_at"][:19].replace("T", " ")],
               ["Model used", MODEL_LABELS[rec["model_type"]]], ["Model version", rec["model_version"]["label"]],
               ["Predicted probability", f"{rec['probability'] * 100:.2f}%"], ["Risk classification", rec["risk_category"]],
               ["Decision threshold", f"{rec['threshold']:.4f}"],
               ["Threshold-based prediction", "At/above threshold (flag)" if rec["predicted_label"] else "Below threshold"],
               ["Review status", rec["review_status"]]]
    story.append(Paragraph("Prediction summary", S["h"]))
    story.append(_table(summary, [W * 0.35, W * 0.65], header=False))
    story.append(Paragraph("Input parameters", S["h"]))
    story.append(_table([["Parameter", "Value"]] + [[LABELS.get(k, k), "—" if v is None else str(v)] for k, v in rec["inputs"].items()], [W * 0.5, W * 0.5]))
    if rec.get("explanation"):
        story.append(Paragraph("Explainability (SHAP)", S["h"]))
        story.append(Paragraph(f"Baseline (expected model output): {rec['explanation']['base_value']:.4f}. Red bars raised the output, blue bars lowered it. "
                               "* marks demographic attributes, shown for transparency only.", S["small"]))
        story.append(_shap_chart(rec["explanation"]))
    story.append(Paragraph("Potential risk factors (rule-based, general educational guidance)", S["h"]))
    if rec.get("observations"):
        for o in rec["observations"]:
            story.append(Paragraph(f"• <b>{o['label']}</b> ({o['rule']}): {o['text']}", S["p"]))
    else:
        story.append(Paragraph("No transparent handling rules were triggered for this record." if rec["model_type"] == "pre_analytical"
                               else "The Sample Quality Patterns model uses patient/encounter context only; collection-handling rules do not apply.", S["p"]))
    story.append(Paragraph("Review recommendation", S["h"]))
    story.append(Paragraph(recommendation, S["p"]))
    if rec.get("ai_summary"):
        story.append(Paragraph("AI-generated summary (labelled; may contain errors)", S["h"]))
        story.append(Paragraph(rec["ai_summary"]["text"].replace("\n", "<br/>"), S["p"]))
    if notes:
        story.append(Paragraph("Review notes", S["h"]))
        for n in notes:
            story.append(Paragraph(f"• {n['created_at'][:16].replace('T', ' ')} — {n.get('author', 'Reviewer')}: {n['note']}", S["p"]))
    _footer(story)
    return _build(story)


def batch_report(job: dict, project_title: str) -> bytes:
    story = []
    _header(story, project_title, "Batch Analysis Report")
    W = 174 * mm
    s = job.get("summary", {})
    story.append(Paragraph("Executive summary", S["h"]))
    story.append(Paragraph(
        f"The file <b>{job['filename']}</b> contained {job['total_rows']} records for {MODEL_LABELS[job['model_type']]}. "
        f"{s.get('processed', 0)} valid records were scored and {job['invalid_rows']} were rejected during validation. "
        f"{s.get('high', 0)} records ({(s.get('high', 0) / max(s.get('processed', 1), 1)) * 100:.1f}%) were at or above the decision threshold "
        f"of {s.get('threshold', 0):.4f}; the average predicted probability was {s.get('avg_probability', 0) * 100:.2f}%.", S["p"]))
    rows = [["Batch ID", job["id"]], ["Created (UTC)", job["created_at"][:19].replace("T", " ")], ["Model version", s.get("model_version", "—")],
            ["Total uploaded records", job["total_rows"]], ["Successfully processed", s.get("processed", 0)], ["Invalid records", job["invalid_rows"]],
            ["High", s.get("high", 0)], ["Moderate", s.get("moderate", 0)], ["Low", s.get("low", 0)],
            ["Average predicted probability", f"{s.get('avg_probability', 0) * 100:.2f}%"]]
    story.append(Spacer(1, 6))
    story.append(_table(rows, [W * 0.4, W * 0.6], header=False))
    fig, ax = plt.subplots(figsize=(7.2, 2.4))
    cats = ["Low", "Moderate", "High"]
    ax.bar(cats, [s.get(c.lower(), 0) for c in cats], color=["#059669", "#D97706", "#E11D48"], width=0.5)
    ax.set_ylabel("Records", fontsize=8)
    ax.tick_params(labelsize=8)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    story.append(Paragraph("Risk distribution", S["h"]))
    story.append(_fig_to_image(fig, 150))
    top = sorted(job.get("results", []), key=lambda r: r["probability"], reverse=True)[:15]
    if top:
        story.append(Paragraph("Highest predicted probabilities (top 15)", S["h"]))
        story.append(_table([["CSV row", "Prediction ID", "Probability", "Category"]] +
                            [[r["row"], r["prediction_id"], f"{r['probability'] * 100:.2f}%", r["risk_category"]] for r in top],
                            [W * 0.15, W * 0.35, W * 0.25, W * 0.25]))
    _footer(story)
    return _build(story)
