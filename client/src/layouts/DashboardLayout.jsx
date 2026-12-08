import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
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
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {open && <button className="sidebar-overlay" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside id="main-navigation" className={`sidebar ${open ? 'sidebar--open' : ''}`} aria-label="Main navigation">
      <div className="brand"><NavLink to="/" className="brand-link" aria-label="Glow Ventures ? Overview"><img src="/glow-ventures-logo.png" alt="Glow Ventures" /></NavLink><button className="icon-button close-menu" aria-label="Close navigation" onClick={() => setOpen(false)}><X size={19}/></button></div>
      <nav className="navigation">{groups.map(group => <div className="nav-group" key={group.label}><div className="nav-label">{group.label}</div>{group.items.map(({path,title,icon:Icon,country,platform}) => <NavLink end={path === '/'} key={path} to={path} className={({isActive}) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.7}/><span>{country ? <><span className="country">{country}</span><span className="platform">{platform}</span></> : title}</span></NavLink>)}</div>)}</nav>
    </aside>
    <div className="main-shell"><header className="topbar"><button className="icon-button open-menu" aria-label="Open navigation" aria-controls="main-navigation" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={20}/></button><div className="shell-page-title">{current?.title || 'Not found'}</div></header><main id="main-content" className="page-container" tabIndex={-1}><Outlet /></main></div>
  </div>
}
