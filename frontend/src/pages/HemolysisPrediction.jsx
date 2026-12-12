import { PageHeader, Tag } from "@/components/common";
import PredictionModule from "@/components/PredictionModule";

const DEFAULTS = {
  PATIENT_AGE: 55, PATIENT_SEX: "Female", PATIENT_RACE: "White", NURSING_UNIT: "UNIT_10", ENCOUNTER_TYPE: "Inpatient",
  MEDICAL_SERVICE: "Medical", SPECIMEN_TYPE: "Blood", COLLECTION_DAY: 15, COLLECTION_TIME: 8,
};

export default function HemolysisPrediction() {
  return (
    <>
      <PageHeader
        eyebrow="Module A · Hemolysis risk prediction"
        title="Hemolysis Risk Prediction"
        description="Estimates the probability that a specimen exceeds its test-specific hemolysis redraw threshold, using the patient and encounter context the model was trained on."
        actions={<><Tag tone="blue">Trained on prepared_data.csv</Tag><Tag>Threshold from threshold.txt</Tag></>}
      />
      <PredictionModule
        modelType="hemolysis"
        defaults={DEFAULTS}
        formTitle="Specimen context"
        formSubtitle="Inputs match the trained pipeline schema exactly (9 features, order preserved)."
        submitLabel="Predict hemolysis risk"
        notice="Probability is a model output, not a diagnosis. Sex and race are part of the trained schema and are shown for transparency only; they are not interpreted as causes."
      />
    </>
  );
}
