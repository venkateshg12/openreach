import { Navigate, Outlet, useLocation } from "react-router-dom";
import RouteFallback from "@/components/common/RouteFallback";
import { useAuthStore } from "@/store/auth.store";

const PublicRoute = () => {
  const user = useAuthStore((state) => state.user);
  const isBootstrapped = useAuthStore((state) => state.isBootstrapped);
  const location = useLocation();

  if (!isBootstrapped) {
    return <RouteFallback />;
  }

  if (user) {
    // Redirect to the saved location, or default based on role
    const defaultHome = "/dashboard";
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || defaultHome;
    return <Navigate to={from} replace />;
  }

  return <Outlet />;
};

export default PublicRoute;
