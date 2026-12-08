import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import DashboardLayout from './layouts/DashboardLayout'
import Placeholder from './pages/Placeholder'
import { pages } from './utils/navigation'
const Overview=lazy(()=>import('./pages/Overview'))
const Keywords=lazy(()=>import('./pages/Keywords'))
const ImportPage=lazy(()=>import('./pages/ImportPage'))
const ManualTracking=lazy(()=>import('./pages/ManualTracking'))
const PlatformPage=lazy(()=>import('./pages/PlatformPage'))
const Analytics=lazy(()=>import('./pages/Analytics'))
const SearchConsole=lazy(()=>import('./pages/SearchConsole'))
const Automation=lazy(()=>import('./pages/Automation'))
const TrackingHistory=lazy(()=>import('./pages/TrackingHistory'))
const Comparisons=lazy(()=>import('./pages/Comparisons'))
const YouTubeHistory=lazy(()=>import('./pages/YouTubeHistory'))
const RankingTracker=lazy(()=>import('./pages/RankingTracker'))
const platformPaths={'/india-google':'google_india','/india-youtube':'youtube_india','/usa-google':'google_usa','/usa-youtube':'youtube_usa'}
const loading=<div className="ranking-empty" role="status">Loading page…</div>
const pageFor=page=>page.path==='/'?<Overview/>:page.path==='/ranking-tracker'?<RankingTracker/>:page.path==='/tracking-history'?<TrackingHistory/>:page.path==='/keywords'?<Keywords/>:page.path==='/import-export'?<ImportPage/>:page.path==='/manual-tracking'?<ManualTracking/>:page.path==='/analytics'?<Analytics/>:page.path==='/automation'?<Automation/>:page.path==='/comparisons'?<Comparisons/>:platformPaths[page.path]?<PlatformPage key={page.path} platform={platformPaths[page.path]}/>:<Placeholder page={page}/>
export default function App(){return <Routes><Route element={<DashboardLayout/>}>{pages.map(page=><Route key={page.path} path={page.path} element={<Suspense fallback={loading}>{pageFor(page)}</Suspense>}/>)}{['/manual-tracking','/comparisons',...Object.keys(platformPaths)].map(path=><Route key={path} path={path} element={<Suspense fallback={loading}>{pageFor({path})}</Suspense>}/>)}<Route path="/search-console" element={<Suspense fallback={loading}><SearchConsole/></Suspense>}/><Route path="/youtube-history/:platform/:keywordId/:videoId" element={<Suspense fallback={loading}><YouTubeHistory/></Suspense>}/><Route path="*" element={<Placeholder page={{title:'Page not found',description:'The page you requested does not exist.'}}/>}/></Route></Routes>}
