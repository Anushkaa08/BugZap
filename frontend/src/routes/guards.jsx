import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { PageLoader } from '../components/common'
import { useAuth } from '../context/AuthContext'

/** Renders child routes only for signed-in users; otherwise redirects to /login. */
export function ProtectedRoute({ roles }) {
  const { user, initializing } = useAuth()
  const location = useLocation()
  if (initializing) return <PageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

/** Login/register pages: signed-in users are sent to the app. */
export function PublicOnlyRoute() {
  const { user, initializing } = useAuth()
  if (initializing) return <PageLoader />
  if (user) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
