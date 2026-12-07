import { ArrowUpRight, ChartNoAxesCombined, Globe2, Search, Youtube } from 'lucide-react'
import { Link } from 'react-router-dom'
const platforms = [
 {region:'INDIA', name:'Google', path:'/india-google', icon:Search},
 {region:'INDIA', name:'YouTube', path:'/india-youtube', icon:Youtube},
 {region:'USA', name:'Google', path:'/usa-google', icon:Search},
 {region:'USA', name:'YouTube', path:'/usa-youtube', icon:Youtube},
]
export default function Placeholder({ page }) {
 const Icon = page.icon || ChartNoAxesCombined
 if (page.path === '/') return <><div className="page-heading"><div><div className="eyebrow"><span/> WORKSPACE OVERVIEW</div><h1>Overview</h1><p>{page.description}</p></div><span className="status-pill"><span/> Workspace ready</span></div>
 <section className="intro-panel"><div className="intro-copy"><span className="section-kicker">YOUR RANKING WORKSPACE</span><h2>See the bigger picture,<br/><em>one keyword at a time.</em></h2><p>Your search and video tracking will come together here as your workspace is set up.</p><Link className="button button-primary" to="/keywords">Explore keywords <ArrowUpRight size={16}/></Link></div><div className="intro-visual" aria-hidden="true"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-center"><Globe2 size={36} strokeWidth={1.2}/></div><span className="visual-tag tag-top">SEARCH</span><span className="visual-tag tag-bottom">VIDEO</span></div></section>
 <div className="section-heading"><div><span className="section-kicker">YOUR COVERAGE</span><h2>Tracked platforms</h2><p>Choose a market to view its workspace.</p></div><span className="section-count">04 <span>MARKETS</span></span></div><div className="platform-grid">{platforms.map(({region,name,path,icon:PlatformIcon}, index) => <Link to={path} className="platform-card" key={path}><div className="platform-top"><span className={`platform-icon ${name === 'YouTube' ? 'video' : ''}`}><PlatformIcon size={19}/></span><ArrowUpRight className="card-arrow" size={17}/></div><div className="platform-meta">{region} <span> / </span> {String(index+1).padStart(2,'0')}</div><h3>{name}</h3><p>View workspace</p></Link>)}</div>
 <div className="empty-note"><span className="note-icon"><ChartNoAxesCombined size={19}/></span><div><strong>Ready for your first measurements</strong><p>Ranking data and trends will appear here once tracking is set up.</p></div></div></>
 return <><div className="page-heading"><div><div className="eyebrow"><span/> {page.country ? `${page.country.toUpperCase()} / ${page.platform.toUpperCase()}` : 'WORKSPACE'}</div><h1>{page.title}</h1><p>{page.description}</p></div></div><section className="placeholder-panel"><div className="placeholder-icon"><Icon size={25} strokeWidth={1.6}/></div><span className="section-kicker">COMING IN A LATER PHASE</span><h2>{page.title}</h2><p>This workspace is being prepared. Its tools and data will be added in a future phase.</p><Link to="/" className="button button-secondary">Back to overview</Link></section></>
}
