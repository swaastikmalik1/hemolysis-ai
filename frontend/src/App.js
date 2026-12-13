import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "@/layouts/AppLayout";
import Overview from "@/pages/Overview";
import HospitalQuality from "@/pages/HospitalQuality";
import QualityAssessment from "@/pages/QualityAssessment";
import BatchAnalysis from "@/pages/BatchAnalysis";
import ExplainableAI from "@/pages/ExplainableAI";
import Reports from "@/pages/Reports";

function App() {
  return (
    <BrowserRouter>
        <TooltipProvider delayDuration={150}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Overview />} />
              <Route path="/predict" element={<HospitalQuality />} />
              <Route path="/quality" element={<QualityAssessment />} />
              <Route path="/batch" element={<BatchAnalysis />} />
              <Route path="/xai" element={<ExplainableAI />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="*" element={<Overview />} />
            </Route>
          </Routes>
          <Toaster position="top-right" richColors closeButton />
        </TooltipProvider>
    </BrowserRouter>
  );
}

export default App;
