export const pct = (p, d = 1) => (p === null || p === undefined ? "—" : `${(p * 100).toFixed(d)}%`);

export const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const MODEL_NAMES = {
  hemolysis: "Hemolysis Risk (Model A)",
  pre_analytical: "Sample Quality (Model B)",
};

export const CATEGORY_STYLES = {
  High: { text: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200", solid: "#E11D48" },
  Moderate: { text: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200", solid: "#D97706" },
  Low: { text: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", solid: "#059669" },
};

export const CATEGORY_COLORS = { Low: "#059669", Moderate: "#D97706", High: "#E11D48" };

export const LABELS = {
  PATIENT_AGE: "Age", PATIENT_SEX: "Sex", PATIENT_RACE: "Race", NURSING_UNIT: "Nursing Unit",
  ENCOUNTER_TYPE: "Encounter Type", MEDICAL_SERVICE: "Medical Service", SPECIMEN_TYPE: "Specimen Type",
  COLLECTION_DAY: "Collection Day", COLLECTION_TIME: "Collection Hour", needle_gauge: "Needle Gauge",
  collection_method: "Collection Method", collection_site: "Collection Site", tourniquet_time_min: "Tourniquet Time (min)",
  difficult_venipuncture: "Difficult Venipuncture", collection_attempts: "Collection Attempts", tube_fill: "Tube Fill",
  transport_method: "Transport Method", processing_delay_min: "Processing Delay (min)",
};

export const fmtValue = (k, v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (k === "difficult_venipuncture") return Number(v) === 1 ? "Yes" : "No";
  if (k === "COLLECTION_TIME") return `${String(v).padStart(2, "0")}:00`;
  if (k === "needle_gauge") return `${v}G`;
  return String(v);
};
