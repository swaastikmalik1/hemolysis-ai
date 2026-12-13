import { PageHeader } from "@/components/common";
import PredictionModule from "@/components/PredictionModule";

const DEFAULTS = {
  needle_gauge: 22, collection_method: "Straight needle", collection_site: "Antecubital", tourniquet_time_min: 1,
  difficult_venipuncture: 0, collection_attempts: 1, tube_fill: "Adequate", transport_method: "Manual", processing_delay_min: 15,
};

export default function QualityAssessment() {
  return (
    <>
      <PageHeader title="Sample Quality Assessment" />
      <PredictionModule
        modelType="pre_analytical"
        defaults={DEFAULTS}
        formTitle="Collection & handling parameters"
        submitLabel="Assess sample quality"
      />
    </>
  );
}
