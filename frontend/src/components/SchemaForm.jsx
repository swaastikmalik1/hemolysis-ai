import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { InfoTip, Tag } from "@/components/common";
import { cn } from "@/lib/utils";

const BLANK = "__blank__";
const testId = (key) => `field-${key.toLowerCase().replace(/_/g, "-")}`;

export function validateClient(fields, values) {
  const errors = {};
  for (const f of fields) {
    const v = values[f.key];
    if ((v === "" || v === null || v === undefined) && !f.allow_blank) {
      errors[f.key] = `${f.label} is required`;
    } else if ((f.kind === "number" || f.kind === "integer") && v !== "" && v !== null) {
      const n = Number(v);
      if (Number.isNaN(n)) errors[f.key] = `${f.label} must be numeric`;
      else if (n < f.min || n > f.max) errors[f.key] = `${f.label} must be between ${f.min} and ${f.max}`;
      else if (f.kind === "integer" && !Number.isInteger(n)) errors[f.key] = `${f.label} must be a whole number`;
    }
  }
  return errors;
}

const DayPicker = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-600 hover:bg-slate-50" data-testid="collection-date-picker-btn">
          <CalendarDays className="h-3.5 w-3.5" /> Pick date
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto bg-white p-0" align="end">
        <Calendar mode="single" onSelect={(d) => { if (d) { onChange(d.getDate()); setOpen(false); } }} />
      </PopoverContent>
    </Popover>
  );
};

const Control = ({ f, value, onChange, invalid }) => {
  const base = cn("h-10 rounded-lg border-slate-200 bg-white", invalid && "border-rose-400 focus-visible:ring-rose-200");
  if (f.key === "COLLECTION_TIME") {
    const hh = value === "" || value === null ? "" : `${String(value).padStart(2, "0")}:00`;
    return <Input type="time" step="3600" value={hh} onChange={(e) => onChange(e.target.value ? Number(e.target.value.split(":")[0]) : "")} className={base} data-testid={testId(f.key)} />;
  }
  if (f.kind === "boolean") {
    return (
      <div className="flex h-10 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3">
        <Switch checked={Number(value) === 1} onCheckedChange={(c) => onChange(c ? 1 : 0)} data-testid={testId(f.key)} />
        <span className="text-sm text-slate-700">{Number(value) === 1 ? "Yes" : "No"}</span>
      </div>
    );
  }
  if (f.kind === "category") {
    const v = value === null || value === "" ? (f.allow_blank ? BLANK : undefined) : String(value);
    return (
      <Select value={v} onValueChange={(x) => onChange(x === BLANK ? null : typeof f.options[0] === "number" ? Number(x) : x)}>
        <SelectTrigger className={base} data-testid={testId(f.key)}><SelectValue placeholder={`Select ${f.label.toLowerCase()}`} /></SelectTrigger>
        <SelectContent className="max-h-72 bg-white">
          {f.allow_blank && <SelectItem value={BLANK}>Not recorded (imputed)</SelectItem>}
          {f.options.map((o) => <SelectItem key={o} value={String(o)}>{f.key === "needle_gauge" ? `${o}G` : String(o)}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }
  const slider = f.key === "tourniquet_time_min" || f.key === "processing_delay_min";
  return (
    <div className="flex items-center gap-3">
      {slider && <Slider className="flex-1" min={f.min} max={f.max} step={f.step || 1} value={[Number(value) || 0]} onValueChange={([x]) => onChange(x)} data-testid={`${testId(f.key)}-slider`} />}
      <Input type="number" min={f.min} max={f.max} step={f.step || 1} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
        className={cn(base, slider ? "w-24" : "flex-1")} data-testid={testId(f.key)} />
      {f.key === "COLLECTION_DAY" && <DayPicker value={value} onChange={onChange} />}
    </div>
  );
};

export default function SchemaForm({ fields, values, onChange, errors }) {
  return (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
      {fields.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label className="flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
            {f.label}
            <InfoTip text={f.description} />
            {f.sensitive && <Tag className="ml-auto">sensitive</Tag>}
          </Label>
          <Control f={f} value={values[f.key]} invalid={!!errors[f.key]} onChange={(v) => onChange({ ...values, [f.key]: v })} />
          {errors[f.key] && <p className="text-xs text-rose-600" data-testid={`${testId(f.key)}-error`}>{errors[f.key]}</p>}
        </div>
      ))}
    </div>
  );
}
