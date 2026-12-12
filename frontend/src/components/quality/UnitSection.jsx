import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, errMsg } from "@/lib/api";
import { GroupTable, Section } from "./shared";

const PAGE = 20;

const NamesDialog = ({ open, onOpenChange, codes, settings, onSaved }) => {
  const [names, setNames] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setNames(settings.unit_names || {}); }, [open, settings]);
  const set = (code, k, v) => setNames({ ...names, [code]: { name: "", department: "", ...names[code], [k]: v } });
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put("/quality/settings", { ...settings, unit_names: names });
      toast.success("Unit names saved");
      onSaved(data);
      onOpenChange(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-white">
        <DialogHeader><DialogTitle>Unit names and departments</DialogTitle></DialogHeader>
        <p className="text-xs text-slate-500">Give unit codes your hospital's ward names. If you add departments here and your file has no department column, department analysis uses this mapping.</p>
        <div className="max-h-[55vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="py-2">Unit code</th><th>Ward / unit name</th><th>Department</th></tr></thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c} className="border-t border-slate-100">
                  <td className="py-1.5 pr-2 font-mono text-xs">{c}</td>
                  <td className="pr-2"><Input aria-label={`Name for ${c}`} value={names[c]?.name || ""} onChange={(e) => set(c, "name", e.target.value)} className="h-8" data-testid={`unit-name-${c}`} /></td>
                  <td><Input aria-label={`Department for ${c}`} value={names[c]?.department || ""} onChange={(e) => set(c, "department", e.target.value)} className="h-8" data-testid={`unit-dept-${c}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DialogFooter><Button onClick={save} disabled={busy} className="bg-slate-900 hover:bg-slate-800" data-testid="unit-names-save">{busy ? "Saving…" : "Save"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default function UnitSection({ block, useRate, codes, settings, onSettings }) {
  const [q, setQ] = useState("");
  const [onlyHigh, setOnlyHigh] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => block.rows
    .filter((r) => (!onlyHigh || r.status === "Higher than hospital average") && `${r.name} ${r.code}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.status === "Higher than hospital average") - (a.status === "Higher than hospital average") || (useRate ? (b.rate ?? 0) - (a.rate ?? 0) : b.mean_hi - a.mean_hi)),
  [block, q, onlyHigh, useRate]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const p = Math.min(page, pages);
  const high = block.rows.filter((r) => r.status === "Higher than hospital average").length;

  return (
    <Section n={4} title="Nursing Unit / Ward Analysis" testId="section-units"
      note={`${block.rows.length} units · ${high} require further quality investigation (observed level above the hospital average beyond statistical uncertainty).${block.missing ? ` ${block.missing.toLocaleString()} specimens have no unit recorded.` : ""}`}
      action={<Button variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="edit-unit-names">Edit unit names</Button>}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search unit" aria-label="Search unit" className="h-9 w-56" data-testid="unit-search" />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={onlyHigh} onChange={(e) => { setOnlyHigh(e.target.checked); setPage(1); }} data-testid="unit-only-high" />
          Only units requiring investigation
        </label>
      </div>
      <GroupTable rows={rows.slice((p - 1) * PAGE, p * PAGE)} useRate={useRate} label="Unit" testId="unit-table" />
      <div className="mt-3 flex items-center justify-end gap-2 text-xs text-slate-500">
        <Button size="sm" variant="outline" disabled={p <= 1} onClick={() => setPage(p - 1)} data-testid="unit-prev">Previous</Button>
        <span>{p} / {pages}</span>
        <Button size="sm" variant="outline" disabled={p >= pages} onClick={() => setPage(p + 1)} data-testid="unit-next">Next</Button>
      </div>
      <NamesDialog open={open} onOpenChange={setOpen} codes={codes} settings={settings} onSaved={onSettings} />
    </Section>
  );
}
