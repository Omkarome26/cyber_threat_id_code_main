import { Routes, Route } from "react-router";
import AuthLayout from "./components/AuthLayout";
import Dashboard from "./pages/Dashboard";
import Threats from "./pages/Threats";
import Resolutions from "./pages/Resolutions";
import UrlScanner from "./pages/UrlScanner";
import HashChecker from "./pages/HashChecker";
import EmailAnalyzer from "./pages/EmailAnalyzer";
import Alerts from "./pages/Alerts";
import Analytics from "./pages/Analytics";
import ReportIssue from "./pages/ReportIssue";
import Issues from "./pages/Issues";
import AdminPanel from "./pages/AdminPanel";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/*"
        element={
          <AuthLayout>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/threats" element={<Threats />} />
              <Route path="/resolutions" element={<Resolutions />} />
              <Route path="/url-scanner" element={<UrlScanner />} />
              <Route path="/hash-checker" element={<HashChecker />} />
              <Route path="/email-analyzer" element={<EmailAnalyzer />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/report-issue" element={<ReportIssue />} />
              <Route path="/issues" element={<Issues />} />
              <Route path="/admin" element={<AdminPanel />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthLayout>
        }
      />
    </Routes>
  );
}
