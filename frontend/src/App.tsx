import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { Layout } from "./components/Layout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ToastContainer } from "./components/ToastContainer";
import { LoginPage } from "./pages/LoginPage";
import { HomePage } from "./pages/public/HomePage";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const ForceViewMapPage = lazy(() => import("./pages/ForceViewMapPage").then((m) => ({ default: m.ForceViewMapPage })));
const AssetsPage = lazy(() => import("./pages/AssetsPage").then((m) => ({ default: m.AssetsPage })));
const FaultsPage = lazy(() => import("./pages/FaultsPage").then((m) => ({ default: m.FaultsPage })));
const FieldReportPage = lazy(() => import("./pages/FieldReportPage").then((m) => ({ default: m.FieldReportPage })));
const InventoryPage = lazy(() => import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage })));
const MaintenancePage = lazy(() => import("./pages/MaintenancePage").then((m) => ({ default: m.MaintenancePage })));
const ReportsPage = lazy(() => import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })));
const ReadinessPlannerPage = lazy(() => import("./pages/ReadinessPlannerPage").then((m) => ({ default: m.ReadinessPlannerPage })));
const AssistantPage = lazy(() => import("./pages/AssistantPage").then((m) => ({ default: m.AssistantPage })));
const SecurityPage = lazy(() => import("./pages/SecurityPage").then((m) => ({ default: m.SecurityPage })));
const PlatformPage = lazy(() => import("./pages/public/PlatformPage").then((m) => ({ default: m.PlatformPage })));
const GeospatialPage = lazy(() => import("./pages/public/GeospatialPage").then((m) => ({ default: m.GeospatialPage })));
const OperationsPage = lazy(() => import("./pages/public/OperationsPage").then((m) => ({ default: m.OperationsPage })));
const IntelligencePage = lazy(() => import("./pages/public/IntelligencePage").then((m) => ({ default: m.IntelligencePage })));
const SecurityOverviewPage = lazy(() => import("./pages/public/SecurityOverviewPage").then((m) => ({ default: m.SecurityOverviewPage })));
const MediaPage = lazy(() => import("./pages/public/MediaPage").then((m) => ({ default: m.MediaPage })));
const AboutPage = lazy(() => import("./pages/public/AboutPage").then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import("./pages/public/ContactPage").then((m) => ({ default: m.ContactPage })));

const RouteFallback: React.FC = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#080A09] font-mono text-xs uppercase tracking-widest text-[#A7B09F]">
    Loading SAINIK OS Module...
  </div>
);

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
              {/* Public Multi-Page Presentation Website */}
              <Route path="/" element={<HomePage />} />
              <Route path="/showcase" element={<HomePage />} />
              <Route path="/platform" element={<PlatformPage />} />
              <Route path="/geospatial" element={<GeospatialPage />} />
              <Route path="/operations" element={<OperationsPage />} />
              <Route path="/intelligence" element={<IntelligencePage />} />
              <Route path="/security-overview" element={<SecurityOverviewPage />} />
              <Route path="/media" element={<MediaPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginPage />} />

              {/* Strictly Protected Private Command Portal */}
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/map" element={<ForceViewMapPage />} />
                  <Route path="/assets" element={<AssetsPage />} />
                  <Route path="/faults" element={<FaultsPage />} />
                  <Route path="/inventory" element={<InventoryPage />} />
                  <Route path="/maintenance" element={<MaintenancePage />} />
                  <Route path="/planner" element={<ReadinessPlannerPage />} />
                  <Route path="/assistant" element={<AssistantPage />} />
                  <Route path="/security" element={<SecurityPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/field" element={<FieldReportPage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            <ToastContainer />
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
