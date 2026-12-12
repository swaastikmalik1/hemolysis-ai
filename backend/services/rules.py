"""Transparent rule-based guidance. General educational observations only — not laboratory SOPs."""
from core.config import HEMO

PRE_RULES = [
    {"id": "tourniquet", "label": "Prolonged tourniquet time", "field": "tourniquet_time_min",
     "test": lambda v: v["tourniquet_time_min"] > 1,
     "rule": "Tourniquet time > 1 minute",
     "text": "Tourniquet time is above 1 minute. Prolonged tourniquet application is commonly discussed as a pre-analytical factor; consider reviewing the collection record."},
    {"id": "difficult", "label": "Difficult venipuncture", "field": "difficult_venipuncture",
     "test": lambda v: v["difficult_venipuncture"] == 1,
     "rule": "Difficult venipuncture = Yes",
     "text": "The draw was documented as difficult. Consider reviewing the specimen appearance and collection notes before processing."},
    {"id": "attempts", "label": "Repeated collection attempts", "field": "collection_attempts",
     "test": lambda v: v["collection_attempts"] >= 2,
     "rule": "Collection attempts ≥ 2",
     "text": "More than one collection attempt was recorded. Repeated attempts may warrant review of the specimen."},
    {"id": "gauge", "label": "Small-bore needle", "field": "needle_gauge",
     "test": lambda v: v["needle_gauge"] >= 25,
     "rule": "Needle gauge ≥ 25",
     "text": "A small-bore (25G) needle was used. Verify that the device was appropriate for the specimen requirements."},
    {"id": "iv", "label": "Collection via IV catheter", "field": "collection_method",
     "test": lambda v: v["collection_method"] == "IV catheter",
     "rule": "Collection method = IV catheter",
     "text": "The sample was drawn through an IV catheter. Consider reviewing line-draw handling for this specimen."},
    {"id": "underfill", "label": "Underfilled tube", "field": "tube_fill",
     "test": lambda v: v["tube_fill"] == "Underfilled",
     "rule": "Tube fill = Underfilled",
     "text": "The tube was recorded as underfilled. Verify tube fill against the specimen requirements."},
    {"id": "delay", "label": "Processing delay", "field": "processing_delay_min",
     "test": lambda v: v["processing_delay_min"] > 30,
     "rule": "Processing delay > 30 minutes",
     "text": "Processing delay exceeds 30 minutes. Consider reviewing handling and storage conditions before analysis."},
    {"id": "pneumatic", "label": "Pneumatic tube transport", "field": "transport_method",
     "test": lambda v: v["transport_method"] == "Pneumatic tube",
     "rule": "Transport method = Pneumatic tube",
     "text": "The sample was transported by pneumatic tube. Consider reviewing transport and handling conditions."},
    {"id": "site", "label": "Hand/wrist draw site", "field": "collection_site",
     "test": lambda v: v["collection_site"] == "Hand/wrist",
     "rule": "Collection site = Hand/wrist",
     "text": "The draw site was the hand/wrist. Consider noting the site when reviewing specimen quality."},
]

RULE_CATALOG = [{"id": r["id"], "label": r["label"], "rule": r["rule"], "field": r["field"]} for r in PRE_RULES]


def categorize(prob: float, threshold: float, moderate: float) -> str:
    moderate = min(moderate, threshold)
    if prob >= threshold:
        return "High"
    return "Moderate" if prob >= moderate else "Low"


def observations(model_type: str, values: dict) -> list[dict]:
    if model_type == HEMO:
        return []
    return [{"id": r["id"], "label": r["label"], "rule": r["rule"], "text": r["text"]} for r in PRE_RULES if r["test"](values)]


def review_recommendation(model_type: str, category: str, obs: list[dict]) -> str:
    if category == "High":
        base = ("The model output is at or above the decision threshold. Suggested: flag for laboratory review and "
                "confirm specimen integrity with a hemolysis index or visual inspection before reporting results.")
    elif category == "Moderate":
        base = "The model output is below the decision threshold but elevated. Suggested: routine processing with attention to specimen appearance."
    else:
        base = "The model output is low relative to the configured cut-offs. Suggested: routine processing; no additional review indicated by the model."
    if obs:
        base += f" {len(obs)} collection/handling observation(s) may also warrant review."
    return base


def review_status(category: str) -> str:
    return "Pending review" if category == "High" else "Not flagged"
