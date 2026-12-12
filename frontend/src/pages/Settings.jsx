import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, Loading, Notice, PageHeader, Panel } from "@/components/common";
import { useApi } from "@/hooks/useApi";
import { api, errMsg } from "@/lib/api";

const NumField = ({ label, hint, value, onChange, testId }) => (
  <div className="space-y-1.5">
    <Label className="text-[13px] text-slate-700">{label}</Label>
    <Input type="number" min="0" max="1" step="0.01" value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-40" data-testid={testId} />
    {hint && <p className="text-xs text-slate-500">{hint}</p>}
  </div>
);

const TextField = ({ label, value, onChange, testId, area, placeholder }) => (
  <div className="space-y-1.5">
    <Label className="text-[13px] text-slate-700">{label}</Label>
    {area ? <Textarea rows={4} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} placeholder={placeholder} />
      : <Input value={value} onChange={(e) => onChange(e.target.value)} className="h-10" data-testid={testId} placeholder={placeholder} />}
  </div>
);

const KEYS = ["hemolysis_moderate_cutoff", "pre_threshold", "pre_moderate_cutoff", "ai_summary_enabled", "ai_summary_auto", "project_title", "project_overview", "team_members", "supervisor", "institution", "academic_year"];

export default function Settings() {
  const { data, loading, error } = useApi("/settings");
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setS(Object.fromEntries(KEYS.map((k) => [k, data[k]]))); }, [data]);
  if (loading || (!s && !error)) return <Loading />;
  if (error) return <ErrorState message={error} />;
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v }));

  const save = async () => {
    const body = { ...s, hemolysis_moderate_cutoff: Number(s.hemolysis_moderate_cutoff), pre_threshold: Number(s.pre_threshold), pre_moderate_cutoff: Number(s.pre_moderate_cutoff) };
    if (body.pre_moderate_cutoff > body.pre_threshold) return toast.error("Model B moderate cut-off must not exceed its threshold");
    if (data.hemolysis_threshold && body.hemolysis_moderate_cutoff > data.hemolysis_threshold) return toast.error("Model A moderate cut-off must not exceed the saved threshold");
    setBusy(true);
    try {
      await api.put("/settings", body);
      toast.success("Settings saved — applies to new predictions");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow="Settings" title="Workspace settings" description="Configure risk-category cut-offs, AI summaries and the academic project details shown on the About page and in reports."
        actions={<Button onClick={save} disabled={busy} className="rounded-full bg-slate-900" data-testid="settings-save-btn">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save settings</Button>} />
      <div className="space-y-6">
        <Panel title="Risk categories" subtitle="Demonstration cut-offs on predicted probability — not clinically validated">
          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-4">
              <div className="font-display text-sm font-medium">Model A · Hemolysis</div>
              <p className="text-xs text-slate-500">High ≥ saved threshold <b className="font-mono">{data.hemolysis_threshold?.toFixed(4)}</b> (threshold.txt, read-only).</p>
              <NumField label="Moderate cut-off" value={s.hemolysis_moderate_cutoff} onChange={set("hemolysis_moderate_cutoff")} testId="settings-hemo-moderate" hint="Probabilities between this and the threshold are 'Moderate'." />
            </div>
            <div className="space-y-4">
              <div className="font-display text-sm font-medium">Model B · Pre-analytical</div>
              <p className="text-xs text-slate-500">No threshold file exists for Model B; the project's app.py used 0.50.</p>
              <NumField label="Decision threshold (High ≥)" value={s.pre_threshold} onChange={set("pre_threshold")} testId="settings-pre-threshold" />
              <NumField label="Moderate cut-off" value={s.pre_moderate_cutoff} onChange={set("pre_moderate_cutoff")} testId="settings-pre-moderate" />
            </div>
          </div>
          <div className="mt-6"><Notice>Changes apply to new predictions only. Stored records keep the threshold and cut-offs used at prediction time.</Notice></div>
        </Panel>
        <Panel title="AI summaries" subtitle="Plain-language summaries for the Sample Quality module, written by an AI model and labelled as AI-generated">
          <div className="space-y-4">
            <label className="flex items-center gap-3 text-sm"><Switch checked={s.ai_summary_enabled} onCheckedChange={set("ai_summary_enabled")} data-testid="settings-ai-enabled" />Enable AI summaries</label>
            <label className="flex items-center gap-3 text-sm"><Switch checked={s.ai_summary_auto} onCheckedChange={set("ai_summary_auto")} disabled={!s.ai_summary_enabled} data-testid="settings-ai-auto" />Generate automatically after each assessment</label>
          </div>
        </Panel>
        <Panel title="Project details" subtitle="Leave fields blank if you prefer not to show them. Nothing is pre-filled with invented names.">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2"><TextField label="Project title" value={s.project_title} onChange={set("project_title")} testId="settings-project-title" /></div>
            <div className="md:col-span-2"><TextField label="Project overview" value={s.project_overview} onChange={set("project_overview")} testId="settings-project-overview" area /></div>
            <TextField label="Team members" value={s.team_members} onChange={set("team_members")} testId="settings-team" placeholder="e.g. comma-separated names" />
            <TextField label="Supervisor / guide" value={s.supervisor} onChange={set("supervisor")} testId="settings-supervisor" />
            <TextField label="Institution / department" value={s.institution} onChange={set("institution")} testId="settings-institution" />
            <TextField label="Academic year" value={s.academic_year} onChange={set("academic_year")} testId="settings-year" />
          </div>
        </Panel>
      </div>
    </>
  );
}
