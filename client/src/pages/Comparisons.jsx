import CustomSelect from '../components/CustomSelect'
import { useState } from 'react'
import PlatformPage from './PlatformPage'
import { platformOptions } from '../utils/ranking'
import './rankings.css'
export default function Comparisons(){
 const [platform,setPlatform]=useState('google_india')
 return <div><div className="ranking-banner"><strong>Compare positions over time</strong><p>Choose a platform below, then select the measurement, source and comparison method. Different sources and measurement types stay separate.</p></div><div className="ranking-filters"><label>Platform<CustomSelect value={platform} onChange={e=>setPlatform(e.target.value)}>{platformOptions.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</CustomSelect></label></div><PlatformPage key={platform} platform={platform} comparisonOnly/></div>
}
