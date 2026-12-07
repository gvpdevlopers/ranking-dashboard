import { LayoutDashboard, KeyRound, Table2, History, ChartNoAxesCombined, Clock3, FileUp } from 'lucide-react'
export const groups = [
  { label: 'Workspace', items: [
    {path:'/', title:'Overview', icon:LayoutDashboard, description:'A clear view of your search performance across markets.'},
    {path:'/ranking-tracker', title:'Ranking Tracker', icon:Table2},
    {path:'/keywords', title:'Keywords', icon:KeyRound, description:'Your central list of tracked keywords.'},
  ]},
  { label: 'Insights', items: [
    {path:'/analytics', title:'Analytics', icon:ChartNoAxesCombined, description:'Explore ranking trends and historical performance.'},
    {path:'/tracking-history', title:'Tracking History', icon:History},
  ]},
  { label: 'Settings', items: [
    {path:'/automation', title:'Automation', icon:Clock3, description:'Manage tracking schedules and job history.'},
    {path:'/import-export', title:'Import / Export', icon:FileUp, description:'Bring historical ranking data into your workspace.'},
  ]},
]
export const pages = groups.flatMap(group => group.items)
