import { google } from 'googleapis'
import Keyword, { normalizeKeyword } from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingJob from '../models/TrackingJob.js'
import { parseDate } from '../utils/rankings.js'
import { renewLock,releaseLock } from './syncLock.js'
const scope='https://www.googleapis.com/auth/webmasters.readonly'
const codes={google_india:'ind',google_usa:'usa'}
export function createGoogleClient(){const auth=new google.auth.GoogleAuth({scopes:[scope]});return google.webmasters({version:'v3',auth})}
export function describeGoogleError(error){const status=Number(error?.response?.status||error?.status||error?.code);const reason=String(error?.response?.data?.error?.errors?.[0]?.reason||'').toLowerCase();if(error?.message==='Search Console results exceeded the safe query limit')return 'Search Console returned too many rows for this keyword; narrow the query or retry.';if(error?.message==='Search Console returned invalid metrics')return 'Search Console returned invalid metrics for this keyword.';if(error?.message?.includes('Sync lock was lost'))return 'Sync lock was lost; another process may be running.';if(status===429||reason.includes('ratelimit')||reason.includes('quota'))return 'Search Console quota or rate limit reached. Retry later.';if(status===401)return 'Google authentication failed. Check backend credentials.';if(status===403)return 'Search Console access denied. Check property access, API enablement, and credentials.';if(status===404)return 'Search Console property was not found or is inaccessible.';if(status>=500)return 'Google Search Console is temporarily unavailable.';return 'Search Console request failed. Check credentials, property access, and network connectivity.'}
const retryable=e=>{const n=Number(e?.response?.status||e?.status||e?.code);const reason=String(e?.response?.data?.error?.errors?.[0]?.reason||'').toLowerCase();return n===429||n>=500||reason.includes('ratelimit')||reason.includes('quota')}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function request(fn){for(let attempt=0;;attempt++){try{return await fn()}catch(error){if(attempt>=2||!retryable(error))throw error;await sleep((2**attempt)*1000)}}}
export const pacificDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const offsetDate=(date,days)=>{const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export const queryPattern=keyword=>'(?i)^'+keyword.trim().split(/\s+/u).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+')+'$'
export async function finalizedDates(client,property){
 const end=pacificDate(),start=offsetDate(end,-30)
 const {data}=await request(()=>client.searchanalytics.query({siteUrl:property,requestBody:{startDate:start,endDate:end,dimensions:['date'],type:'web',dataState:'final',rowLimit:1000}}))
 return [...new Set((data.rows||[]).map(row=>row.keys?.[0]).filter(date=>parseDate(date)&&date>=start&&date<=end))].sort().slice(-14)
}
export async function fetchKeyword(client,property,keyword,platform,dates){
 if(!dates.length)return []
 let startRow=0,all=[];const pageSize=25000
 for(;;){const {data}=await request(()=>client.searchanalytics.query({siteUrl:property,requestBody:{startDate:dates[0],endDate:dates.at(-1),dimensions:['date','query','country'],type:'web',dataState:'final',dimensionFilterGroups:[{groupType:'and',filters:[{dimension:'country',operator:'equals',expression:codes[platform]},{dimension:'query',operator:'includingRegex',expression:queryPattern(keyword.keyword)}]}],rowLimit:pageSize,startRow}}));const rows=data.rows||[];all.push(...rows);if(rows.length<pageSize)break;startRow+=pageSize;if(startRow>=50000)throw new Error('Search Console results exceeded the safe query limit')}
 const allowed=new Set(dates),byDate=new Map()
 for(const row of all){const [date,query,country]=row.keys||[];if(!allowed.has(date)||!parseDate(date)||String(country).toLowerCase()!==codes[platform]||typeof query!=='string'||normalizeKeyword(query)!==keyword.normalizedKeyword)continue
  const {clicks,impressions,position,ctr}=row
  if(![clicks,impressions,position,ctr].every(Number.isFinite)||clicks<0||impressions<=0||position<=0||ctr<0||ctr>1)throw new Error('Search Console returned invalid metrics')
  const item=byDate.get(date)||{date,clicks:0,impressions:0,weighted:0,queries:[]};item.clicks+=clicks;item.impressions+=impressions;item.weighted+=position*impressions;if(!item.queries.includes(query))item.queries.push(query);byDate.set(date,item)
 }
 return [...byDate.values()].map(item=>({date:item.date,position:item.weighted/item.impressions,metadata:{clicks:item.clicks,impressions:item.impressions,ctr:item.clicks/item.impressions,queries:item.queries,reportingTimezone:'America/Los_Angeles',property,searchType:'web',dataState:'final'}}))
}
export async function runSync({jobs,property,owner,client=createGoogleClient()}){
 let lost=false;const timer=setInterval(()=>renewLock(owner).then(ok=>{if(!ok)lost=true}).catch(()=>{lost=true}),30000);timer.unref?.()
 const guard=async()=>{if(lost||!await renewLock(owner))throw new Error('Sync lock was lost; another process may be running')}
 try{
  let dates,setupError
  try{await guard();await request(()=>client.sites.get({siteUrl:property}));dates=await finalizedDates(client,property)}catch(error){setupError=error}
  for(const job of jobs){
   const keywords=await Keyword.find({isActive:true,...(Array.isArray(job.keywordIds)?{_id:{$in:job.keywordIds}}:{})}).select('_id keyword normalizedKeyword').sort({normalizedKeyword:1}).lean()
   await TrackingJob.updateOne({_id:job._id},{$set:{status:'running',startedAt:new Date(),totalKeywords:keywords.length,latestAvailableDate:dates?.at(-1)||null}})
   let success=0,failed=0,noData=0,saved=0;const errors=[]
   if(setupError){failed=keywords.length;errors.push(describeGoogleError(setupError))}
   else if(!dates.length){success=keywords.length;noData=keywords.length}
   else for(let index=0;index<keywords.length;index++){
    const keyword=keywords[index]
    try{await guard();const records=await fetchKeyword(client,property,keyword,job.platform,dates);await guard();if(!records.length)noData++;for(const r of records){await guard();await RankingRecord.updateOne({keywordId:keyword._id,platform:job.platform,date:parseDate(r.date),source:'google_search_console',metricType:'average_position'},{$set:{position:r.position,status:'available',metadata:r.metadata}},{upsert:true,runValidators:true});saved++}success++}
    catch(error){failed++;const message=error.message==='Sync lock was lost; another process may be running'?error.message:describeGoogleError(error);if(errors.length<50)errors.push(`${keyword.keyword}: ${message}`);if(lost || /lock was lost/.test(error.message)){failed+=keywords.length-index-1;break}}
    await TrackingJob.updateOne({_id:job._id},{$set:{successfulCount:success,failedCount:failed,noDataCount:noData,recordsSaved:saved,errors}})
   }
   const state=setupError?'failed':failed?(success?'partial':'failed'):'completed'
   await TrackingJob.updateOne({_id:job._id},{$set:{status:state,totalKeywords:keywords.length,successfulCount:success,failedCount:failed,noDataCount:noData,recordsSaved:saved,errors,completedAt:new Date()}})
  }
 }catch(error){await TrackingJob.updateMany({_id:{$in:jobs.map(j=>j._id)},status:{$in:['pending','running']}},{$set:{status:'failed',errors:['Sync stopped unexpectedly. Check server logs and retry.'],completedAt:new Date()}});console.error('Search Console sync stopped:',error.name)}
 finally{clearInterval(timer);await releaseLock(owner)}
}
