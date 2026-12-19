import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { getAdminAccessState } from './adminAccess.js';

export default function AdminRoute() {
  const auth = useAuth();
  const location = useLocation();
  const access = getAdminAccessState(auth);

  if (access === 'loading') {
    return (
      <div className="container">
        <p role="status">Checking administrator access...</p>
      </div>
    );
  }

  if (access === 'login') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
      />
    );
  }

  if (access === 'denied') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
