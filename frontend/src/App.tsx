import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { Layout } from "./components/Layout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ToastContainer } from "./components/ToastContainer";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ForceViewMapPage } from "./pages/ForceViewMapPage";
import { AssetsPage } from "./pages/AssetsPage";
import { FaultsPage } from "./pages/FaultsPage";
import { FieldReportPage } from "./pages/FieldReportPage";
import { InventoryPage } from "./pages/InventoryPage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { ReportsPage } from "./pages/ReportsPage";
import { ReadinessPlannerPage } from "./pages/ReadinessPlannerPage";
import { AssistantPage } from "./pages/AssistantPage";
import { SecurityPage } from "./pages/SecurityPage";
import { HomePage } from "./pages/public/HomePage";
import { PlatformPage } from "./pages/public/PlatformPage";
import { GeospatialPage } from "./pages/public/GeospatialPage";
import { OperationsPage } from "./pages/public/OperationsPage";
import { IntelligencePage } from "./pages/public/IntelligencePage";
import { SecurityOverviewPage } from "./pages/public/SecurityOverviewPage";
import { MediaPage } from "./pages/public/MediaPage";
import { AboutPage } from "./pages/public/AboutPage";
import { ContactPage } from "./pages/public/ContactPage";

const RootEntry: React.FC = () => {
  const { token, user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080A09] text-[#A7B09F]">
        <span className="font-mono-tech text-xs uppercase tracking-widest">
          Initializing Command Boundary...
        </span>
      </div>
    );
  }
  if (token && user) {
    return <Navigate to={user.role === "commander" ? "/dashboard" : "/field"} replace />;
  }
  return <HomePage />;
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <Routes>
              {/* Public Multi-Page Presentation Website */}
              <Route path="/" element={<RootEntry />} />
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
            <ToastContainer />
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
