import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { socketService } from '../../shared/api/socket';
import { clearLocalUserSession } from '../../modules/user/services/authService';
import { clearCurrentRide } from '../../modules/user/services/currentRideService';

const clearUserSession = () => {
  clearCurrentRide();
  clearLocalUserSession();
};

const UserAccountInvalidationListener = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const isUserRoute =
      !location.pathname.startsWith('/admin') &&
      !location.pathname.startsWith('/user-import') &&
      !location.pathname.startsWith('/driver-import') &&
      !location.pathname.startsWith('/owner') &&
      !location.pathname.startsWith('/taxi/driver');

    if (!isUserRoute) {
      return undefined;
    }

    const handleLogout = (loginState = null) => {
      clearUserSession();
      socketService.disconnect();
      navigate('/taxi/user/login', { replace: true, state: loginState });
    };

    const handleAuthStale = (event) => {
      const staleToken = event.detail?.token || '';
      const currentUserToken =
        localStorage.getItem('userToken') || localStorage.getItem('token') || '';
      const currentAdminToken = localStorage.getItem('adminToken') || '';

      if (
        event.detail?.role === 'user' &&
        (!staleToken || staleToken === currentUserToken)
      ) {
        handleLogout(event.detail?.message ? { error: event.detail.message } : null);
        return;
      }

      if (
        event.detail?.role === 'admin' &&
        (!staleToken || staleToken === currentAdminToken)
      ) {
        socketService.disconnect();
        navigate('/admin/login');
      }
    };

    window.addEventListener('app:auth-stale', handleAuthStale);

    return () => {
      window.removeEventListener('app:auth-stale', handleAuthStale);
    };
  }, [location.pathname, navigate]);

  // Admin pages. By the time 'app:auth-stale' fires, axiosInstance has already
  // removed the rejected token, and an expired token carries no role, so the
  // only reliable sign is that no admin token is left. 'storage' covers signing
  // out in another tab.
  useEffect(() => {
    const isProtectedAdminRoute =
      /^\/admin(\/|$)/.test(location.pathname) &&
      !location.pathname.startsWith('/admin/login');

    if (!isProtectedAdminRoute) {
      return undefined;
    }

    const returnToLogin = () => {
      if (localStorage.getItem('adminToken')) return;
      socketService.disconnect();
      navigate('/admin/login', { replace: true });
    };

    const handleStorage = (event) => {
      if (event.key === 'adminToken' || event.key === null) returnToLogin();
    };

    window.addEventListener('app:auth-stale', returnToLogin);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('app:auth-stale', returnToLogin);
      window.removeEventListener('storage', handleStorage);
    };
  }, [location.pathname, navigate]);

  return null;
};

export default UserAccountInvalidationListener;
