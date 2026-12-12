import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errMsg } from "@/lib/api";
import { Pick } from "./shared";

export default function HiSettings({ settings, orderables, onSaved }) {
  const [glob, setGlob] = useState("");
  const [minN, setMinN] = useState(30);
  const [tests, setTests] = useState([]);
  const [newTest, setNewTest] = useState("");
  const [newCut, setNewCut] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setGlob(settings.global_cutoff ?? "");
    setMinN(settings.min_specimens);
    setTests(Object.entries(settings.test_cutoffs || {}));
  }, [settings]);

  const add = () => {
    if (!newTest || !(Number(newCut) > 0)) return;
    setTests([...tests.filter(([t]) => t !== newTest), [newTest, Number(newCut)]]);
    setNewTest("");
    setNewCut("");
  };

  const save = async () => {
    setBusy(true);
    try {
      const body = { ...settings, global_cutoff: glob === "" ? null : Number(glob), min_specimens: Number(minN) || 30, test_cutoffs: Object.fromEntries(tests) };
      const { data } = await api.put("/quality/settings", body);
      toast.success("HI settings saved");
      onSaved(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6" data-testid="hi-settings">
      <h2 className="text-base font-semibold text-slate-900">HI settings</h2>
      <p className="mt-1 text-xs text-slate-500">
        Enter your laboratory-approved hemolysis index cutoff. A specimen is hemolysis-positive when any of its results is at or above the applicable cutoff.
        Test-specific cutoffs override the general cutoff. With no cutoff, the dashboard compares average HI only.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div className="w-48"><Label htmlFor="hi-cutoff" className="text-xs">General HI cutoff (≥)</Label>
          <Input id="hi-cutoff" type="number" min="0" value={glob} onChange={(e) => setGlob(e.target.value)} placeholder="Not configured" className="mt-1 h-9" data-testid="hi-cutoff-input" /></div>
        <div className="w-48"><Label htmlFor="min-n" className="text-xs">Minimum specimens per group</Label>
          <Input id="min-n" type="number" min="5" value={minN} onChange={(e) => setMinN(e.target.value)} className="mt-1 h-9" data-testid="min-specimens-input" /></div>
      </div>
      <div className="mt-4">
        <div className="text-xs font-medium text-slate-600">Test-specific cutoffs</div>
        <div className="mt-2 flex flex-wrap gap-2" data-testid="test-cutoff-list">
          {tests.map(([t, c]) => (
            <span key={t} className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs">
              {t}: ≥ {c}
              <button type="button" aria-label={`Remove ${t}`} onClick={() => setTests(tests.filter(([x]) => x !== t))} className="text-slate-400 hover:text-slate-700"><X className="h-3 w-3" /></button>
            </span>
          ))}
          {!tests.length && <span className="text-xs text-slate-400">None</span>}
        </div>
        {orderables.length > 0 && (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Pick label="Test" value={newTest} allLabel={null} options={orderables} onChange={setNewTest} testId="test-cutoff-test" className="min-w-[240px]" />
            <div className="w-32"><Label htmlFor="test-cut" className="text-xs">Cutoff (≥)</Label>
              <Input id="test-cut" type="number" min="0" value={newCut} onChange={(e) => setNewCut(e.target.value)} className="mt-1 h-9" data-testid="test-cutoff-value" /></div>
            <Button variant="outline" size="sm" className="h-9" onClick={add} data-testid="test-cutoff-add"><Plus className="mr-1 h-4 w-4" />Add</Button>
          </div>
        )}
      </div>
      <Button onClick={save} disabled={busy} className="mt-5 bg-slate-900 hover:bg-slate-800" data-testid="hi-settings-save">{busy ? "Saving…" : "Save settings"}</Button>
    </div>
  );
}
