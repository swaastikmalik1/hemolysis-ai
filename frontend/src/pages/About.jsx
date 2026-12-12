import { ArrowRight, Boxes, Database, FlaskConical, Lightbulb, ShieldAlert, Sparkles, Target, Telescope } from "lucide-react";
import { ErrorState, Loading, Panel, Tag } from "@/components/common";
import { useApi } from "@/hooks/useApi";

const Section = ({ icon: Icon, title, children, testId }) => (
  <Panel testId={testId}>
    <div className="flex gap-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-600 ring-1 ring-slate-200"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-base font-medium text-slate-900">{title}</h3>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-600">{children}</div>
      </div>
    </div>
  </Panel>
);

const Arch = () => (
  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" data-testid="architecture-diagram">
    {["React + Tailwind UI", "FastAPI services", "scikit-learn pipelines + SHAP", "MongoDB records", "ReportLab PDFs"].map((s, i, a) => (
      <span key={s} className="flex items-center gap-2"><span className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-slate-700">{s}</span>{i < a.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-300" />}</span>
    ))}
  </div>
);

export default function About() {
  const { data, loading, error } = useApi("/settings");
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;
  const people = [["Team", data.team_members], ["Supervisor", data.supervisor], ["Institution", data.institution], ["Academic year", data.academic_year]].filter(([, v]) => v);
  return (
    <div className="space-y-6">
      <div className="panel fade-up overflow-hidden">
        <div className="grid lg:grid-cols-[1.4fr_1fr]">
          <div className="p-8 sm:p-10">
            <div className="eyebrow mb-3">About the project · CSE major project</div>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-slate-900 sm:text-4xl" data-testid="about-project-title">{data.project_title}</h1>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base" data-testid="about-project-overview">{data.project_overview}</p>
            {people.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">{people.map(([k, v]) => <div key={k}><span className="text-slate-400">{k}: </span><span className="font-medium text-slate-800">{v}</span></div>)}</div>
            )}
          </div>
          <div className="hidden bg-cover bg-center lg:block" style={{ backgroundImage: "url(https://images.unsplash.com/photo-1606206591513-adbfbdd7a177?crop=entropy&cs=srgb&fm=jpg&q=80&w=1200)" }} role="img" aria-label="Blood collection tubes in a laboratory rack" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={Target} title="Problem statement" testId="about-problem">
          <p>Hemolysis is one of the most frequent pre-analytical errors in clinical laboratories. Hemolyzed specimens can interfere with test results and often require recollection, which costs time, resources and patient comfort.</p>
          <p>Most hemolysis is detected only after the sample reaches the analyser. This project explores whether patterns in specimen context and collection/handling data can help flag higher-risk samples earlier for review.</p>
        </Section>
        <Section icon={Lightbulb} title="Objectives">
          <ul className="list-disc space-y-1 pl-4">
            <li>Estimate the probability that a specimen exceeds its hemolysis redraw threshold.</li>
            <li>Identify pre-analytical collection and handling parameters that may warrant review.</li>
            <li>Explain individual predictions transparently with SHAP.</li>
            <li>Analyse risk patterns across saved records and training data.</li>
            <li>Explore opportunities to reduce avoidable specimen recollection.</li>
          </ul>
        </Section>
        <Section icon={FlaskConical} title="Proposed methodology">
          <p><b>Model A:</b> hemolysis index results were merged with test-specific redraw thresholds (prepare_data.py) to create a binary label. A Random Forest pipeline (imputation, scaling, one-hot encoding) was trained with a patient-grouped train/test split, and the decision threshold was chosen to maximise F1 on the hold-out split (train_model.py).</p>
          <p><b>Model B:</b> a Random Forest pipeline was trained on simulated collection and handling parameters (pre_analytical_model.py).</p>
        </Section>
        <Section icon={Boxes} title="System architecture">
          <p>A modular web application: a React dashboard calls a FastAPI backend with separate routes, services, model inference and database layers. Prediction records, batch jobs, review notes, settings and model/dataset metadata are stored persistently.</p>
          <Arch />
        </Section>
        <Section icon={Database} title="Dataset overview">
          <p><b>prepared_data.csv</b> — ~101k laboratory orders with patient/encounter context, hemolysis index and redraw threshold. Identifier columns are hidden in the app.</p>
          <p><b>pre_analytical_hemolysis_data.csv</b> — 5,000 synthetic records labelled <span className="font-mono text-xs">SYNTHETIC_NOT_CLINICAL</span>.</p>
        </Section>
        <Section icon={Sparkles} title="Machine learning models & explainable AI">
          <p>Both models are scikit-learn Random Forest pipelines. Explanations use SHAP TreeExplainer (interventional, probability output) with one-hot contributions summed back to the original features. Demographic attributes are shown for transparency but never interpreted as causes.</p>
          <div className="flex flex-wrap gap-2"><Tag>Random Forest</Tag><Tag>SHAP</Tag><Tag>Grouped hold-out</Tag><Tag>Max-F1 threshold</Tag></div>
        </Section>
        <Section icon={ShieldAlert} title="Limitations" testId="about-limitations">
          <ul className="list-disc space-y-1 pl-4">
            <li>Not clinically validated; not a diagnostic device. Outputs must not drive specimen rejection.</li>
            <li>Model A shows modest discrimination on its single hold-out split (see Model Information).</li>
            <li>Model B is trained on synthetic data and has no independent evaluation.</li>
            <li>Associations and SHAP contributions do not establish causation.</li>
            <li>No regulatory compliance (e.g. HIPAA) is claimed.</li>
          </ul>
        </Section>
        <Section icon={Telescope} title="Future scope">
          <ul className="list-disc space-y-1 pl-4">
            <li>Train Model B on real, de-identified collection records with a proper hold-out set.</li>
            <li>External validation across sites and probability calibration.</li>
            <li>Integrating measured hemolysis index feedback to monitor model drift.</li>
            <li>Linking both models through an explicit, validated feature mapping.</li>
          </ul>
        </Section>
      </div>
    </div>
  );
}
