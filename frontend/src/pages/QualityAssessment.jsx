import { PageHeader, Tag } from "@/components/common";
import PredictionModule from "@/components/PredictionModule";

const DEFAULTS = {
  needle_gauge: 22, collection_method: "Straight needle", collection_site: "Antecubital", tourniquet_time_min: 1,
  difficult_venipuncture: 0, collection_attempts: 1, tube_fill: "Adequate", transport_method: "Manual", processing_delay_min: 15,
};

export default function QualityAssessment() {
  return (
    <>
      <PageHeader
        eyebrow="Module B · Pre-analytical sample quality"
        title="Sample Quality Assessment"
        description="Assesses collection and handling parameters with the pre-analytical model, and highlights parameters that may warrant laboratory review."
        actions={<><Tag tone="amber">Synthetic training data</Tag><Tag>Not clinically validated</Tag></>}
      />
      <PredictionModule
        modelType="pre_analytical"
        defaults={DEFAULTS}
        formTitle="Collection & handling parameters"
        formSubtitle="Inputs match pre_analytical_model.py (9 features). Categories come from the training dataset."
        submitLabel="Assess sample quality"
        notice="This model was trained on simulated data (SYNTHETIC_NOT_CLINICAL). It cannot confirm hemolysis without a laboratory hemolysis index or validated measurement."
      />
    </>
  );
}
