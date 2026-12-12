"""Optional AI-written plain-language summary (Emergent Universal Key). Always labelled AI-generated."""
import os

from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

from core.config import MODEL_LABELS
from services.features import LABELS

PROVIDER, MODEL = "anthropic", "claude-sonnet-5-5"
SYSTEM_PROMPT = (
    "You write short, cautious, plain-language summaries of outputs from an academic machine-learning prototype "
    "that estimates hemolysis risk for blood specimens. Rules: use only the data provided; never state that the "
    "specimen IS hemolyzed; describe the probability as a model estimate; mention that confirmation requires a "
    "laboratory hemolysis index or validated measurement; do not give clinical or treatment advice; do not "
    "interpret demographic attributes (sex, race) as causes; distinguish model contribution from causation. "
    "Write 3 short paragraphs, maximum 140 words total, no headings, no bullet points, no markdown."
)


def build_prompt(rec: dict) -> str:
    inputs = "\n".join(f"- {LABELS.get(k, k)}: {v}" for k, v in rec["inputs"].items())
    contribs = ""
    if rec.get("explanation"):
        top = [c for c in rec["explanation"]["contributions"] if not c["sensitive"]][:5]
        contribs = "\n".join(f"- {c['label']} ({c['value']}): {'raised' if c['contribution'] > 0 else 'lowered'} the output by {abs(c['contribution']):.4f}" for c in top)
    obs = "\n".join(f"- {o['label']}: {o['rule']}" for o in rec.get("observations", [])) or "- none triggered"
    return (f"Model: {MODEL_LABELS[rec['model_type']]}\nPredicted probability: {rec['probability']:.4f}\n"
            f"Decision threshold: {rec['threshold']:.4f}\nRisk category (configurable, not clinical): {rec['risk_category']}\n"
            f"Inputs:\n{inputs}\nSHAP contributions (model behaviour, not causes):\n{contribs or '- unavailable'}\n"
            f"Rule-based handling observations:\n{obs}\n\nWrite the summary.")


async def stream_summary(rec: dict):
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"summary-{rec['id']}",
                   system_message=SYSTEM_PROMPT).with_model(PROVIDER, MODEL)
    async for ev in chat.stream_message(UserMessage(text=build_prompt(rec))):
        if isinstance(ev, TextDelta):
            yield ev.content
        elif isinstance(ev, StreamDone):
            break
