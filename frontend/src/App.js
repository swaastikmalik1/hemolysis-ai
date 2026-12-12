import { BrowserRouter, Route, Routes } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "@/layouts/AppLayout";
import AuthPage from "@/pages/AuthPage";
import Overview from "@/pages/Overview";
import HemolysisPrediction from "@/pages/HemolysisPrediction";
import QualityAssessment from "@/pages/QualityAssessment";
import BatchAnalysis from "@/pages/BatchAnalysis";
import Analytics from "@/pages/Analytics";
import ExplainableAI from "@/pages/ExplainableAI";
import Reports from "@/pages/Reports";

function App() {
  return (
    <BrowserRouter>
      <ClerkAuthProvider>
        <TooltipProvider delayDuration={150}>
          <Routes>
            <Route path="/sign-in/*" element={<AuthPage><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthPage>} />
            <Route path="/sign-up/*" element={<AuthPage><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthPage>} />
            <Route element={<AppLayout />}>
              <Route path="/" element={<Overview />} />
              <Route path="/predict" element={<HemolysisPrediction />} />
              <Route path="/quality" element={<QualityAssessment />} />
              <Route path="/batch" element={<BatchAnalysis />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/xai" element={<ExplainableAI />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="*" element={<Overview />} />
            </Route>
          </Routes>
          <Toaster position="top-right" richColors closeButton />
        </TooltipProvider>
      </ClerkAuthProvider>
    </BrowserRouter>
  );
}

export default App;
