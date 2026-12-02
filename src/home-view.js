// Preserve an existing signed-in session, but show sign-in first to new visitors.
export function homeView({loading,session,guestBrowse}) {
 if (loading) return 'loading';
 return session || guestBrowse ? 'menu' : 'login';
}
