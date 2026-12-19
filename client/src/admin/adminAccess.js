export function getAdminAccessState({ isLoading, isAuthenticated, user }) {
  if (isLoading) return 'loading';
  if (!isAuthenticated) return 'login';
  if (user?.role !== 'admin') return 'denied';
  return 'allowed';
}
