import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import CookieBanner from './components/CookieBanner';
import { PageSkeleton } from './components/SkeletonLoader';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import EnquiriesPage from './pages/EnquiriesPage';
import LearnersPage from './pages/LearnersPage';
import CreateLearnerPage from './pages/CreateLearnerPage';
import UsersPage from './pages/UsersPage';
import SchedulingPage from './pages/SchedulingPage';
import InstructorDashboardPage from './pages/InstructorDashboardPage';
import RoutesPage from './pages/RoutesPage';
import TrainingPage from './pages/TrainingPage';
import LicencePage from './pages/LicencePage';
import FleetPage from './pages/FleetPage';
import VehicleAllotmentPage from './pages/VehicleAllotmentPage';
import VehicleInspectionPage from './pages/VehicleInspectionPage';
import LeavesPage from './pages/LeavesPage';
import FinancePage from './pages/FinancePage';
import ConfigPage from './pages/ConfigPage';
import HelpContactPage from './pages/HelpContactPage';
import NotFoundPage from './pages/NotFoundPage';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="main-area" style={{ maxWidth: 1200, margin: '0 auto', paddingTop: 24 }}>
        <PageSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

function MaybeLayout({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="main-area" style={{ maxWidth: 1200, margin: '0 auto', paddingTop: 24 }}>
        <PageSkeleton />
      </div>
    );
  }
  if (user) return <Layout>{children}</Layout>;
  return <div className="main-area" style={{ maxWidth: 1120, margin: '0 auto' }}>{children}</div>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Protected><DashboardPage /></Protected>} />
            <Route path="/enquiries" element={<Protected><EnquiriesPage /></Protected>} />
            <Route path="/learners" element={<Protected><LearnersPage /></Protected>} />
            <Route path="/learners/new" element={<Protected><CreateLearnerPage /></Protected>} />
            <Route path="/users" element={<Protected><UsersPage /></Protected>} />
            <Route path="/scheduling" element={<Protected><SchedulingPage /></Protected>} />
            <Route path="/instructor" element={<Protected><InstructorDashboardPage /></Protected>} />
            <Route path="/routes" element={<Protected><RoutesPage /></Protected>} />
            <Route path="/training" element={<Protected><TrainingPage /></Protected>} />
            <Route path="/licences" element={<Protected><LicencePage /></Protected>} />
            <Route path="/fleet" element={<Protected><FleetPage /></Protected>} />
            <Route path="/vehicle-allotment" element={<Protected><VehicleAllotmentPage /></Protected>} />
            <Route path="/instructor/vehicle-inspection" element={<Protected><VehicleInspectionPage /></Protected>} />
            <Route path="/leaves" element={<Protected><LeavesPage /></Protected>} />
            <Route path="/finance" element={<Protected><FinancePage /></Protected>} />
            <Route path="/config" element={<Protected><ConfigPage /></Protected>} />
            <Route path="/help" element={<MaybeLayout><HelpContactPage /></MaybeLayout>} />
            <Route path="*" element={<MaybeLayout><NotFoundPage /></MaybeLayout>} />
          </Routes>
          <CookieBanner />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
