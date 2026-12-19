import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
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

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Loading FirstGear ERP...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
