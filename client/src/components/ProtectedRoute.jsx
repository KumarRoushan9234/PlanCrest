import { useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { forgetNext, rememberNext } from "../utils/redirect";
import FullPageLoader from "./FullPageLoader";
import Unreachable from "./Unreachable";
import WorkspaceGuard from "./WorkspaceGuard";

export default function ProtectedRoute() {
  const { isAuthenticated, loading, unreachable, checkAuthStatus } = useAuth();
  const { pathname, search } = useLocation();
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    wasSignedIn.current = true;
    forgetNext();
  }, [isAuthenticated]);

  if (loading) return <FullPageLoader />;
  if (unreachable) return <Unreachable onRetry={checkAuthStatus} />;
  if (!isAuthenticated) {
    // Come back to this page after signing in, so links from emails work. After signing out,
    // don't: the next person here may be someone else.
    if (!wasSignedIn.current && pathname !== "/dashboard") rememberNext(pathname + search);
    return <Navigate to="/login" replace />;
  }
  return <WorkspaceGuard><Outlet /></WorkspaceGuard>;
}
