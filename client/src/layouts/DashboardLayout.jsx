import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Activity, Menu, X, ChevronRight } from 'lucide-react'
import { groups, pages } from '../utils/navigation'

export default function DashboardLayout() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const current = pages.find(page => page.path === location.pathname) || (location.pathname==='/search-console'?{title:'Search Console'}:null)
  useEffect(() => { setOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!open) return
    const onKey = event => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return <div className="app-shell">
    {open && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'sidebar--open' : ''}`} aria-label="Main navigation">
      <div className="brand"><div className="brand-mark"><Activity size={20} strokeWidth={2.2}/></div><div><strong>Rank<span> / </span>Monitor</strong><small>SEARCH INTELLIGENCE</small></div><button className="icon-button close-menu" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={19}/></button></div>
      <nav className="navigation">{groups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(({path,title,icon:Icon,country,platform}) => <NavLink end={path === '/'} key={path} to={path} className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.7}/><span>{country ? <><span className="country">{country}</span><span className="platform">{platform}</span></> : title}</span></NavLink>)}</div>)}</nav>
      <div className="sidebar-footer"><div className="workspace-icon">R</div><div><strong>Ranking workspace</strong><span>Search & video</span></div><span className="footer-dot"/></div>
    </aside>
    <div className="main-shell"><header className="topbar"><button className="icon-button open-menu" aria-label="Open navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={20}/></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={14}/><strong>{current?.title || 'Not found'}</strong></div><div className="topbar-right"><span className="topbar-label">RANKING DASHBOARD</span><span className="avatar">R</span></div></header><main id="main-content" className="page-container"><Outlet /></main></div>
  </div>
}
