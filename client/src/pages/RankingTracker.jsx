import {useEffect,useMemo,useRef,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {Youtube} from 'lucide-react'
import {api} from '../services/api'
import {errorMessage,platformOptions,today} from '../utils/ranking'
import './tracker.css'

const modes=p=>p.startsWith('google')?[
 {id:'manual|exact_rank',label:'Manual'}, {id:'google_search_console|average_position',label:'GSC',fullLabel:'Google Search Console'}
]:[{id:'manual|video_rank',label:'Manual'}, {id:'youtube_api|channel_video_rank',label:'YouTube API'}]
const dayShift=(day,n)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
const daysBetween=(a,b)=>{const out=[];if(!/^\d{4}-\d{2}-\d{2}$/.test(a)||!/^\d{4}-\d{2}-\d{2}$/.test(b)||a>b)return out;for(let d=a;d<=b&&out.length<93;d=dayShift(d,1))out.push(d);return out}
const cellKey=(id,date)=>`${id}|${date}`
const display=r=>!r?'':r.status==='ranked'||r.status==='available'?String(r.position):r.status==='not_found_within_depth'?'NF':r.status==='not_checked'?'NC':'?'
const parse=value=>{const v=value.trim();if(/^[1-9]\d*$/.test(v)&&Number.isSafeInteger(Number(v)))return {status:'ranked',position:Number(v)};if(/^(nf|not found)$/i.test(v))return {status:'not_found_within_depth',position:null};if(/^(nc|not checked)$/i.test(v))return {status:'not_checked',position:null};return null}
const previousValue=r=>r?.source==='manual'?{id:r._id,status:r.status,position:r.position??null}:null
const priority=r=>r.source==='manual'?(r.metricType==='video_rank'?3:2):1
const comparableKey=r=>`${r.keywordId}|${r.source}|${r.metricType}|${r.source==='youtube_api'?(r.metricType==='channel_video_rank'?(r.metadata?.channelSetKey||'missing-channels'):(r.metadata?.videoId||'missing-target')):''}`
const numeric=r=>r&&['ranked','available'].includes(r.status)&&typeof r.position==='number'&&r.position>0

export default function RankingTracker(){
 const [params]=useSearchParams(),initial=platformOptions.some(x=>x.id===params.get('platform'))?params.get('platform'):'google_india'
 const [platform,setPlatform]=useState(initial),[mode,setMode]=useState(modes(initial)[0].id),[from,setFrom]=useState(dayShift(today(),-13)),[to,setTo]=useState(today()),[addDate,setAddDate]=useState(''),[search,setSearch]=useState(''),[compare,setCompare]=useState(false),[compareMode,setCompareMode]=useState('calendar'),[prior,setPrior]=useState(dayShift(today(),-1)),[current,setCurrent]=useState(today()),[mobileDate,setMobileDate]=useState(today())
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saveState,setSaveState]=useState(''),[drafts,setDrafts]=useState({}),[failed,setFailed]=useState({})
 const recordsRef=useRef({}),allRef=useRef([]),draftsRef=useRef({}),queue=useRef(Promise.resolve()),pending=useRef(0),queued=useRef({}),cells=useRef({}),drag=useRef(null),loadMoreRef=useRef(null)
 const [source,metricType]=mode.split('|'),editable=source==='manual',dates=useMemo(()=>daysBetween(from,to),[from,to])
 useEffect(()=>{if(!dates.length)return;if(!dates.includes(current))setCurrent(dates.at(-1));if(!dates.includes(prior))setPrior(dates.at(-2)||dates[0]);if(!dates.includes(mobileDate))setMobileDate(dates.at(-1))},[dates,current,prior,mobileDate])
 const setDraft=(key,value)=>{draftsRef.current={...draftsRef.current,[key]:value};setDrafts(draftsRef.current)}
 useEffect(()=>{
  const controller=new AbortController();let nextPage=1,totalPages=1,fetching=false
  async function loadPage(initial=false){
   if(fetching||nextPage>totalPages||controller.signal.aborted)return
   fetching=true;if(initial){setLoading(true);setData(null);setError('')}
   try{
    const {data:result}=await api.get('/rankings/grid',{params:{platform,source,metricType,includeImports:editable,from,to,search,page:nextPage,limit:100},signal:controller.signal})
    if(controller.signal.aborted)return
    const map=initial?{}:{...recordsRef.current}
    result.records.forEach(r=>{const key=cellKey(r.keywordId,r.date.slice(0,10));if(!map[key]||priority(r)>priority(map[key]))map[key]=r})
    recordsRef.current=map;allRef.current=initial?[...(result.previous||[]),...result.records]:[...allRef.current,...(result.previous||[]),...result.records]
    if(initial){draftsRef.current={};setDrafts({});setFailed({});setData(result)}else{setData(old=>({...result,keywords:[...old.keywords,...result.keywords]}));setRecords(map)}
    totalPages=result.totalPages;nextPage++;setLoading(false)
   }catch(e){if(!controller.signal.aborted){setError(initial?errorMessage(e):'Could not load more keywords. Scroll again to retry.');setLoading(false)}}finally{fetching=false}
  }
  loadMoreRef.current=()=>loadPage(false)
  const timer=setTimeout(()=>loadPage(true),search?250:0)
  return()=>{clearTimeout(timer);controller.abort();loadMoreRef.current=null}
 },[platform,source,metricType,editable,from,to,search])
 const [records,setRecords]=useState({});useEffect(()=>{setRecords(recordsRef.current)},[data])
 function save(edits){
  if(!edits.length)return
  edits.forEach(e=>{queued.current[e.key]=e.text})
  pending.current++;setSaveState('Saving…')
  queue.current=queue.current.then(async()=>{
   const entries=edits.map(e=>({keywordId:e.id,date:e.date,...e.value,metricType:recordsRef.current[e.key]?.metricType||metricType,expected:previousValue(recordsRef.current[e.key])}))
   try{const {data:result}=await api.post('/rankings/grid',{platform,metricType,entries});const map={...recordsRef.current},failures={};for(const item of result.results){const edit=edits[item.index];if(item.error)failures[edit.key]=item.error;else{map[edit.key]=item.record;allRef.current=allRef.current.filter(r=>String(r._id)!==String(item.record._id));allRef.current.push(item.record);if(draftsRef.current[edit.key]===edit.text){const next={...draftsRef.current};delete next[edit.key];draftsRef.current=next}}}recordsRef.current=map;setRecords(map);setDrafts(draftsRef.current);setFailed(old=>{const next={...old};edits.forEach(e=>delete next[e.key]);return {...next,...failures}});if(Object.keys(failures).length)setError(`${Object.keys(failures).length} cell(s) could not be saved. Your entries remain available to retry.`);else setError('')}
   catch(e){setError(errorMessage(e));setFailed(old=>({...old,...Object.fromEntries(edits.map(x=>[x.key,'Save failed. Retry.']))}))}
   finally{edits.forEach(e=>{if(queued.current[e.key]===e.text)delete queued.current[e.key]});pending.current--;setSaveState(pending.current?'Saving…':'Saved')}
  })
 }
 function commit(id,date){const key=cellKey(id,date),text=draftsRef.current[key];if(text===undefined||queued.current[key]===text)return;const value=parse(text);if(!value){setFailed(x=>({...x,[key]:'Enter a positive whole number, NF, or NC.'}));setError('Invalid cell: enter a positive whole number, NF, or NC.');return}if(!queued.current[key]&&display(recordsRef.current[key])===text.trim().toUpperCase()){const next={...draftsRef.current};delete next[key];draftsRef.current=next;setDrafts(next);return}save([{id,date,key,text,value}])}
 function focus(row,col){const keyword=data?.keywords[row],date=dates[col];if(keyword&&date)cells.current[cellKey(keyword._id,date)]?.focus()}
 function keyboard(e,row,col,id,date){if(e.key==='Escape'){const key=cellKey(id,date),next={...draftsRef.current};delete next[key];draftsRef.current=next;setDrafts(next);setFailed(x=>{const n={...x};delete n[key];return n});e.currentTarget.blur();return}if(['Enter','Tab'].includes(e.key)){e.preventDefault();commit(id,date);focus(row+(e.key==='Enter'?1:0),col+(e.key==='Tab'?(e.shiftKey?-1:1):0));return}if(e.key.startsWith('Arrow')&&draftsRef.current[cellKey(id,date)]===undefined){e.preventDefault();focus(row+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0),col+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0))}}
 function paste(e,row,col){if(!editable)return;e.preventDefault();const lines=e.clipboardData.getData('text').replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map(line=>line.split('\t'));const edits=[];let invalid=0,overwrites=0
  lines.forEach((line,r)=>line.forEach((text,c)=>{const keyword=data.keywords[row+r],date=dates[col+c];if(!keyword||!date){invalid++;return}if(!text.trim())return;const value=parse(text);if(!value){invalid++;return}const key=cellKey(keyword._id,date);if(recordsRef.current[key])overwrites++;edits.push({id:keyword._id,date,key,text,value})}))
  if(invalid){setError(`Paste stopped: ${invalid} invalid or out-of-range cell(s). Use positive integers, NF, or NC, and add dates first.`);return}if(!edits.length)return;if(overwrites&&!window.confirm(`Update ${overwrites} existing manual cell(s) in this ${edits.length}-cell paste?`))return
  const next={...draftsRef.current};edits.forEach(x=>next[x.key]=x.text);draftsRef.current=next;setDrafts(next);save(edits)
 }
 function changePlatform(p){setPlatform(p);setMode(modes(p)[0].id)}
 function addColumn(){if(!addDate||addDate>today()){setError('Choose a valid date that is not in the future.');return}const a=addDate<from?addDate:from,b=addDate>to?addDate:to;if((new Date(b)-new Date(a))/86400000>92){setError('Choose a range of at most 93 days.');return}setFrom(a);setTo(b);setCurrent(addDate);setMobileDate(addDate);setAddDate('');setError('')}
 const blocked=saveState==='Saving…'||Object.keys(drafts).length>0
 const valueAt=(id,date)=>records[cellKey(id,date)]
 const changes=useMemo(()=>{const last=new Map(),result={};const ordered=[...allRef.current].sort((a,b)=>String(a.date).localeCompare(String(b.date)));for(const record of ordered){if(!numeric(record))continue;if(record.source==='youtube_api'&&!(record.metricType==='channel_video_rank'?record.metadata?.channelSetKey:record.metadata?.videoId))continue;const key=comparableKey(record),old=last.get(key);if(old&&old.date.slice(0,10)<record.date.slice(0,10))result[String(record._id)]=Math.round((old.position-record.position)*100)/100;if(!old||old.date.slice(0,10)!==record.date.slice(0,10))last.set(key,record)}return result},[records])
 function delta(id){const c=valueAt(id,current);if(!numeric(c))return null;if(compareMode==='available')return changes[String(c._id)]??null;const p=valueAt(id,compareMode==='selected'?prior:dayShift(current,-1));if(!numeric(p)||comparableKey(c)!==comparableKey(p)||(c.source==='youtube_api'&&!(c.metricType==='channel_video_rank'?c.metadata?.channelSetKey:c.metadata?.videoId)))return null;return Math.round((p.position-c.position)*100)/100}
 function startDrag(e){if(e.pointerType!=='mouse'||e.button!==0||e.target.closest('input,select,button,a'))return;drag.current={x:e.clientX,left:e.currentTarget.scrollLeft};e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.classList.add('dragging')}
 function moveDrag(e){if(drag.current)e.currentTarget.scrollLeft=drag.current.left-(e.clientX-drag.current.x)}
 function endDrag(e){drag.current=null;e.currentTarget.classList.remove('dragging')}
 return <div className="tracker">
 <div className="tracker-controls"><div className="tracker-tabs" role="tablist" aria-label="Platform">{platformOptions.map(p=><button key={p.id} role="tab" aria-label={p.label} title={p.label} aria-selected={p.id===platform} disabled={blocked} onClick={()=>changePlatform(p.id)}><span>{p.id.endsWith('india')?'IND':'USA'}</span>{p.id.startsWith('youtube')?<Youtube size={15} aria-hidden="true"/>:<span className="tracker-google-icon" aria-hidden="true">G</span>}</button>)}</div><div className="tracker-sources" role="tablist" aria-label="Data source">{modes(platform).map(m=><button key={m.id} role="tab" aria-label={m.fullLabel||m.label} title={m.fullLabel||m.label} aria-selected={mode===m.id} disabled={blocked} onClick={()=>setMode(m.id)}>{m.label}</button>)}</div>
 <div className="tracker-toolbar"><label><input aria-label="From date" type="date" value={from} max={to} disabled={blocked} onChange={e=>{setFrom(e.target.value)}}/></label><label><input aria-label="To date" type="date" value={to} min={from} max={today()} disabled={blocked} onChange={e=>{setTo(e.target.value);setCurrent(e.target.value);setMobileDate(e.target.value)}}/></label><label className="tracker-search"><input aria-label="Search keywords" value={search} disabled={blocked} onChange={e=>{setSearch(e.target.value)}} placeholder="Find a keyword"/></label><div className="tracker-actions"><label className="tracker-toggle"><input type="checkbox" checked={compare} onChange={e=>setCompare(e.target.checked)}/> Compare</label><Link className="tracker-link" to="/import-export">Import / Export</Link><span className="tracker-save" role="status">{Object.keys(failed).length?'Needs attention':saveState}</span></div></div></div>
 <div className="tracker-subbar"><label className="tracker-mobile-date">Date <select value={dates.includes(mobileDate)?mobileDate:dates.at(-1)} onChange={e=>setMobileDate(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label></div>
 {compare&&<div className="tracker-compare"><label>Compare <select value={compareMode} onChange={e=>setCompareMode(e.target.value)}><option value="selected">Selected dates</option><option value="available">Previous available</option><option value="calendar">Previous calendar day</option></select></label>{compareMode==='selected'&&<label>Previous <select value={prior} onChange={e=>setPrior(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label>}<label>Current <select value={current} onChange={e=>setCurrent(e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label></div>}
 {(error||Object.keys(failed).length>0)&&<div className="tracker-error" role="alert">{error||'Some entries need attention.'} {Object.keys(failed).length>0&&<button onClick={()=>{const edits=Object.keys(failed).map(key=>{const [id,date]=key.split('|'),text=draftsRef.current[key],value=parse(text||'');return value?{id,date,key,text,value}:null}).filter(Boolean);save(edits)}}>Retry valid entries</button>}</div>}
 {loading?<p className="tracker-message">Loading rankings…</p>:!data?.keywords.length?<p className="tracker-message">No active keywords found. <Link to="/keywords">Add or activate a keyword</Link>.</p>:<><div className="tracker-grid-wrap" onScroll={e=>{const el=e.currentTarget;if(el.scrollHeight-el.scrollTop-el.clientHeight<150)loadMoreRef.current?.()}} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}><table className="tracker-grid"><thead><tr><th>Keyword <span>{data.total}</span></th>{dates.map(date=><th key={date} className={date===mobileDate?'mobile-current':''}><span>{new Intl.DateTimeFormat('en-IN',{month:'short',day:'2-digit',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'))}</span><small>{date.slice(0,4)}</small></th>)}{compare&&<th className="tracker-change">Change</th>}<th className="tracker-add-column"><div className="tracker-add-control"><input aria-label="Date to add" type="date" value={addDate} max={today()} disabled={blocked} onChange={e=>setAddDate(e.target.value)}/><button className="button button-secondary" disabled={blocked||!addDate} onClick={addColumn}>Add date</button></div></th></tr></thead><tbody>{data.keywords.map((keyword,row)=><tr key={keyword._id}><th scope="row" title={keyword.keyword}>{keyword.keyword}</th>{dates.map((date,col)=>{const key=cellKey(keyword._id,date),r=records[key],d=drafts[key],problem=failed[key],change=r?changes[String(r._id)]:null;return <td key={date} className={`${date===mobileDate?'mobile-current':''} ${problem?'cell-error':''}`} title={problem||(r?`${r.source==='excel_import'?'Imported history':r.source==='manual'?'Manual':r.source} · ${r.metricType}${r.metadata?.videoId?` · ${r.metadata.videoId}`:''}`:'')}><div className="tracker-cell"><input ref={el=>{cells.current[key]=el}} aria-label={`${keyword.keyword}, ${date}`} aria-invalid={!!problem} readOnly={!editable} value={d??display(r)} onFocus={e=>e.currentTarget.select()} onChange={e=>setDraft(key,e.target.value)} onBlur={()=>editable&&commit(keyword._id,date)} onKeyDown={e=>keyboard(e,row,col,keyword._id,date)} onPaste={e=>paste(e,row,col)}/>{d===undefined&&change!=null&&<span className={`cell-movement ${change>0?'improved':change<0?'declined':'unchanged'}`} aria-label={change>0?`Improved ${change}`:change<0?`Declined ${Math.abs(change)}`:'Unchanged'}>{change>0?`↓ ${change}`:change<0?`↑ ${Math.abs(change)}`:'— 0'}</span>}</div></td>})}{compare&&<td className="tracker-change">{(()=>{const change=delta(keyword._id);return change==null?'—':<span className={change>0?'status-improved':change<0?'status-declined':''}>{change>0?`↑ ${change}`:change<0?`↓ ${Math.abs(change)}`:'— 0'}</span>})()}</td>}<td className="tracker-add-column" aria-hidden="true"/></tr>)}</tbody></table></div></>}
 </div>
}
