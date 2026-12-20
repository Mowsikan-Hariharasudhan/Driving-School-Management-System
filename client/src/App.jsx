import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import CookieBanner from './components/CookieBanner';
import Layout from './components/Layout';
import { DashboardSkeleton } from './components/SkeletonLoader';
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
import AssistantPage from './pages/AssistantPage';
import ProfilePage from './pages/ProfilePage';
import HelpPage from './pages/HelpPage';
import CallerFormPage from './pages/CallerFormPage';
import LessonCheckInPage from './pages/LessonCheckInPage';
import NotFoundPage from './pages/NotFoundPage';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ padding: 24, minHeight: '100vh', background: '#f4f5f7' }}>
        <DashboardSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

function HelpRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Layout><HelpPage /></Layout>;
  return <HelpPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/help" element={<HelpRoute />} />
            <Route path="/enquiry/fill/:token" element={<CallerFormPage />} />
            <Route path="/checkin/:token" element={<LessonCheckInPage />} />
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
            <Route path="/assistant" element={<Protected><AssistantPage /></Protected>} />
            <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
            <Route path="/config" element={<Protected><ConfigPage /></Protected>} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <CookieBanner />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
