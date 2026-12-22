// App shell: sign-in gate, navigation by role, and page routing.

import AuthPage from './features/auth/AuthPage.jsx'
import Admin from './features/admin/Admin.jsx'
import MyReports from './features/reports/MyReports.jsx'
import NewReport from './features/reports/NewReport.jsx'
import Analytics from './features/tickets/Analytics.jsx'
import Queue from './features/tickets/Queue.jsx'
import TicketDetail from './features/tickets/TicketDetail.jsx'
import { useAuth } from './shared/auth-context.js'
import { navigate, useRoute } from './shared/hooks.js'

// Links shown to each kind of user.
function linksFor(role) {
  if (role === 'admin') return [['/', 'Queue'], ['/report', 'Report'], ['/mine', 'My reports'], ['/analytics', 'Analytics'], ['/admin', 'Admin']]
  if (role === 'staff') return [['/', 'Queue'], ['/report', 'Report'], ['/mine', 'My reports'], ['/analytics', 'Analytics']]
  return [['/', 'Report'], ['/mine', 'My reports']]
}

// Picks the page for the current path and role.
function Page({ path, isStaff, role }) {
  const ticket = path.match(/^\/tickets\/([0-9a-f-]+)$/i)
  if (isStaff && ticket) return <TicketDetail ticketId={ticket[1]} />
  if (path === '/mine') return <MyReports />
  if (path === '/report') return <NewReport />
  if (isStaff && path === '/analytics') return <Analytics />
  if (role === 'admin' && path === '/admin') return <Admin />
  return isStaff && path === '/' ? <Queue /> : <NewReport />
}

export default function App() {
  const { user, loading, logout } = useAuth()
  const path = useRoute()

  if (loading) return <p className="muted center">Loading…</p>
  if (!user) return <AuthPage />

  const isStaff = user.role === 'staff' || user.role === 'admin'

  return (
    <>
      <header className="topbar">
        <strong>Secluva</strong>
        <nav>
          {linksFor(user.role).map(([to, label]) => (
            <a key={to} href={`#${to}`} className={path === to ? 'active' : ''}>{label}</a>
          ))}
        </nav>
        <span className="muted">{user.displayName} ({user.role})</span>
        <button className="secondary" onClick={() => { logout(); navigate('/') }}>Sign out</button>
      </header>
      <main>
        <Page path={path} isStaff={isStaff} role={user.role} />
      </main>
    </>
  )
}
