"""
Quarterly fairness report — server-generated PDF (reportlab).
Covers score distributions, drop-off by stage, and a bias-flag summary.
"""

import io
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

STAGES = ["applied", "screen", "interview", "final", "offer", "rejected"]
STAGE_LABELS = {
    "applied": "Applied",
    "screen": "Screen",
    "interview": "Interview",
    "final": "Final",
    "offer": "Offer",
    "rejected": "Rejected",
}
ACCENT = colors.HexColor("#e11d6b")
HEAD_BG = colors.HexColor("#f0f1f4")


def _table(data, col_widths):
    t = Table(data, colWidths=col_widths, hAlign="LEFT")
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HEAD_BG),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1b2333")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dfe3ea")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fafbfc")]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return t


def build_fairness_pdf(job_title: str, candidates: list, audit_logs: list) -> bytes:
    """Return PDF bytes for the fairness report."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        title="Quarterly Fairness Report",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle(
        "h1", parent=styles["Title"], fontSize=20, textColor=colors.HexColor("#1b2333")
    )
    h2 = ParagraphStyle(
        "h2", parent=styles["Heading2"], fontSize=12, textColor=ACCENT, spaceBefore=14
    )
    body = ParagraphStyle(
        "body",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#3a4252"),
        leading=14,
    )
    sub = ParagraphStyle(
        "sub", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#9aa1ad")
    )

    total = len(candidates)
    story = []

    # Header
    story.append(Paragraph("Quarterly Fairness Report", h1))
    story.append(Paragraph(f"Role: {job_title}", sub))
    story.append(
        Paragraph(
            f"Generated {datetime.now(timezone.utc).strftime('%d %b %Y')} · {total} candidate(s)",
            sub,
        )
    )

    # 1. Stage distribution
    story.append(Paragraph("Stage distribution", h2))
    counts = {s: sum(1 for c in candidates if c.get("stage") == s) for s in STAGES}
    rows = [["Stage", "Candidates", "% of total"]]
    for s in STAGES:
        pct = f"{round(counts[s] / total * 100)}%" if total else "0%"
        rows.append([STAGE_LABELS[s], str(counts[s]), pct])
    story.append(_table(rows, [60 * mm, 40 * mm, 40 * mm]))

    # 2. Drop-off funnel (active stages only)
    story.append(Paragraph("Pipeline drop-off", h2))
    active = [s for s in STAGES if s != "rejected"]
    funnel = [["Stage", "Reached", "Drop-off from previous"]]
    prev = None
    for s in active:
        cnt = counts[s]
        drop = "—" if prev is None or prev == 0 else f"{round((prev - cnt) / prev * 100)}%"
        funnel.append([STAGE_LABELS[s], str(cnt), drop])
        prev = cnt
    story.append(_table(funnel, [60 * mm, 40 * mm, 50 * mm]))

    # 3. AI score distribution
    story.append(Paragraph("AI score distribution", h2))
    scores = [l["score"] for l in audit_logs if l.get("score") is not None]
    if scores:
        avg = round(sum(scores) / len(scores))
        groups = [
            ("Strong (70–100)", sum(1 for s in scores if s >= 70)),
            ("Moderate (40–69)", sum(1 for s in scores if 40 <= s < 70)),
            ("Weak (0–39)", sum(1 for s in scores if s < 40)),
        ]
        srows = [["Band", "Candidates", "% of scored"]]
        for label, cnt in groups:
            srows.append([label, str(cnt), f"{round(cnt / len(scores) * 100)}%"])
        story.append(_table(srows, [60 * mm, 40 * mm, 40 * mm]))
        story.append(Spacer(1, 6))
        story.append(
            Paragraph(
                f"Average AI score: <b>{avg}</b> across {len(scores)} scored candidate(s).", body
            )
        )
    else:
        story.append(
            Paragraph("No AI scores recorded yet — run screening to populate this section.", body)
        )

    # 4. Bias flag summary
    story.append(Paragraph("Bias flag summary", h2))
    story.append(
        Paragraph(
            "Criterio does not collect demographic data, so automated demographic bias detection "
            "is not performed. Review the AI reasoning in the audit log for score clustering by "
            "name, education, or background, and keep job descriptions neutral. A large drop-off "
            "concentrated at a single stage, or a wide gap between average AI score and advancement "
            "rate, can indicate process bias worth investigating.",
            body,
        )
    )

    doc.build(story)
    return buf.getvalue()
