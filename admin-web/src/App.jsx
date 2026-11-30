import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import { useAuth } from './context/AuthContext';
import ControlRoomPage from './pages/ControlRoomPage';
import LeaderboardPage from './pages/LeaderboardPage';
import LoginPage from './pages/LoginPage';
import QRStudioPage from './pages/QRStudioPage';
import RoundsPage from './pages/RoundsPage';
import SimulatorPage from './pages/SimulatorPage';
import TeamsPage from './pages/TeamsPage';

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-dm-navy-dark text-white">
        <div className="rounded-xl border border-dm-gold/40 bg-dm-navy px-6 py-4 text-center shadow-xl">
          <p className="font-mono text-xs uppercase tracking-widest text-dm-gold-bright">
            Dunder Mifflin Scranton
          </p>
          <p className="mt-1 text-sm text-slate-200">Verifying Regional Management session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/leaderboard" element={<LeaderboardPage />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/rounds" replace />} />
        <Route path="rounds" element={<RoundsPage />} />
        <Route path="qr-studio" element={<QRStudioPage />} />
        <Route path="teams" element={<TeamsPage />} />
        <Route path="control" element={<ControlRoomPage />} />
        <Route path="simulator" element={<SimulatorPage />} />
      </Route>

      <Route path="/" element={<Navigate to="/admin/rounds" replace />} />
      <Route path="*" element={<Navigate to="/admin/rounds" replace />} />
    </Routes>
  );
}
