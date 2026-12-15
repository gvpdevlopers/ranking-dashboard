import cron from 'node-cron'
import mongoose from 'mongoose'
import Keyword from '../models/Keyword.js'
import TrackedVideo from '../models/TrackedVideo.js'
import TrackingConfig from '../models/TrackingConfig.js'
import TrackingJob from '../models/TrackingJob.js'
import RankingRecord from '../models/RankingRecord.js'
import YouTubeQuota from '../models/YouTubeQuota.js'
import YouTubeRequestLog from '../models/YouTubeRequestLog.js'
import { acquireLock, renewLock, releaseLock } from './syncLock.js'
const lockId='youtube_tracking', platforms=['youtube_india','youtube_usa']
const calendar=(zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
export const todayIndia=()=>calendar('Asia/Kolkata')
export const todayPacific=()=>calendar('America/Los_Angeles')
export const quotaLimit=()=>{const n=Number(process.env.YOUTUBE_DAILY_SEARCH_LIMIT||100);return Number.isSafeInteger(n)&&n>=1&&n<=100000?n:100}
const fail=(message,status=400)=>Object.assign(new Error(message),{status})
const safeReason=(status,reason)=>{const r=String(reason||'').toLowerCase();if(r.includes('quotaexceeded')||r.includes('dailylimitexceeded'))return 'YouTube daily quota exceeded. Try after the Pacific-time reset.';if(status===429||r.includes('ratelimit'))return 'YouTube rate limit reached. Try again later.';if(status===401||status===403)return 'YouTube API access denied. Check the API key, restrictions, and API enablement.';if(status>=500)return 'YouTube API is temporarily unavailable.';return 'YouTube request failed. Check the API key and network connection.'}
const isQuota=(reason)=>/quotaexceeded|dailylimitexceeded/i.test(reason||'')
async function reserveQuota(){
 const day=todayPacific(),limit=quotaLimit()
 await YouTubeQuota.updateOne({_id:day},{$setOnInsert:{used:0,quotaExceeded:false}},{upsert:true})
 const quota=await YouTubeQuota.findOneAndUpdate({_id:day,used:{$lt:limit},quotaExceeded:false},{$inc:{used:1}},{new:true})
 if(!quota)throw fail('Local YouTube daily request budget is exhausted or Google reported quota exceeded. Try after the Pacific-time reset.',429)
 return day
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function requestSearchPage({keyword,video,job,apiKey,fetcher=fetch,guard,channelIds,pageToken,pageSize}){
 for(let attempt=1;attempt<=3;attempt++){
  await guard();const quotaDate=await reserveQuota();const log=await YouTubeRequestLog.create({jobId:job._id,keywordId:keyword._id,platform:video.platform,quotaDate,attempt})
  let status,reason
  try{
   const url=new URL('https://www.googleapis.com/youtube/v3/search');for(const [k,v] of Object.entries({part:'snippet',q:keyword.keyword,type:'video',order:'relevance',maxResults:String(pageSize),...(pageToken?{pageToken}:{}),regionCode:video.platform==='youtube_india'?'IN':'US',key:apiKey}))url.searchParams.set(k,v)
   const response=await fetcher(url,{signal:AbortSignal.timeout(30000)});status=response.status;const body=await response.json();reason=body?.error?.errors?.[0]?.reason||body?.error?.status||''
   if(!response.ok){await YouTubeRequestLog.updateOne({_id:log._id},{$set:{outcome:'failed',httpStatus:status,reason:safeReason(status,reason)}});if(isQuota(reason)){await YouTubeQuota.updateOne({_id:quotaDate},{$set:{quotaExceeded:true}});throw fail(safeReason(status,reason),429)}
    if(attempt<3&&(status===429||status>=500||/ratelimit/i.test(reason))){await sleep(attempt*1000);continue}throw fail(safeReason(status,reason),status||502)}
   if(!Array.isArray(body.items)||body.items.length>pageSize||body.items.some(item=>typeof item?.id?.videoId!=='string')){await YouTubeRequestLog.updateOne({_id:log._id},{$set:{outcome:'failed',httpStatus:status,reason:'YouTube returned an invalid search response.'}});throw fail('YouTube returned an invalid search response.',502)}
   await YouTubeRequestLog.updateOne({_id:log._id},{$set:{outcome:'success',httpStatus:status}})
   if(channelIds&&body.items.some(item=>typeof item?.snippet?.channelId!=='string'))throw fail('YouTube returned results without channel IDs.',502);const index=body.items.findIndex(item=>channelIds?channelIds.includes(item.snippet.channelId):item.id.videoId===video.videoId);const matched=index<0?null:body.items[index];return {position:index<0?null:index+1,resultCount:body.items.length,matched,nextPageToken:body.nextPageToken}
  }catch(error){if(error.status)throw error;await YouTubeRequestLog.updateOne({_id:log._id},{$set:{outcome:'failed',reason:'YouTube request failed or timed out.'}});if(attempt<3){await sleep(attempt*1000);continue}throw fail('YouTube request failed or timed out.',502)}
 }
}
export async function requestSearch(args){
 const depth=args.job.maxRankDepth??100;let count=0,pageToken
 while(count<depth){
  const page=await requestSearchPage({...args,pageToken,pageSize:Math.min(50,depth-count)})
  if(page.position!==null)return {position:count+page.position,resultCount:count+page.resultCount,matched:page.matched}
  count+=page.resultCount
  if(!page.nextPageToken||count>=depth||page.resultCount===0)break
  if(page.nextPageToken===pageToken)throw fail('YouTube returned an invalid next page token.',502)
  pageToken=page.nextPageToken
 }
 return {position:null,resultCount:count,matched:null}
}
export async function runYouTubeJobs({jobs,owner,fetcher=fetch}){
 let lost=false;const timer=setInterval(()=>renewLock(owner,lockId).then(ok=>{if(!ok)lost=true}).catch(()=>{lost=true}),30000);timer.unref?.()
 const guard=async()=>{if(lost||!await renewLock(owner,lockId))throw fail('Tracking lock was lost.',409)}
 try{for(const job of jobs){let success=0,failed=0,skipped=0,saved=0;const errors=[];await TrackingJob.updateOne({_id:job._id},{$set:{status:'running',startedAt:new Date(),totalKeywords:job.targets.length}})
  for(let i=0;i<job.targets.length;i++){const target=job.targets[i];try{
   await guard();const channelMode=Array.isArray(job.channelIds)&&job.channelIds.length>0,video=channelMode?{platform:job.platform}:await TrackedVideo.findById(target._id).lean(),keyword=await Keyword.findOne({_id:target.keywordId,isActive:true}).lean();if(!keyword||(!channelMode&&(!video?.isActive||video.videoId!==target.videoId))){skipped++;continue}
   const date=new Date(`${todayIndia()}T00:00:00Z`),filter={keywordId:keyword._id,platform:job.platform,date,source:'youtube_api',metricType:channelMode?'channel_video_rank':'video_rank'}
   const prior=await RankingRecord.findOne(filter).lean();if(prior){if(channelMode?prior.metadata?.channelSetKey!==job.channelIds.slice().sort().join(','):prior.metadata?.videoId!==video.videoId)throw fail('The tracking target changed after today?s check; retry tomorrow.',409);skipped++;continue}
   const result=await requestSearch({keyword,video,job,apiKey:process.env.YOUTUBE_API_KEY,fetcher,guard,...(channelMode?{channelIds:job.channelIds}:{})});await guard();if(result.position>job.maxRankDepth){result.position=null;result.matched=null}
   await RankingRecord.create({...filter,position:result.position,status:result.position?'ranked':'not_found_within_depth',metadata:{...(channelMode?{channelSetKey:job.channelIds.slice().sort().join(','),channelId:result.matched?.snippet?.channelId||null,videoId:result.matched?.id?.videoId||null,videoUrl:result.matched?`https://www.youtube.com/watch?v=${result.matched.id.videoId}`:null,title:result.matched?.snippet?.title||''}:{videoId:video.videoId,videoUrl:video.videoUrl,title:video.title}),maxRankDepth:job.maxRankDepth||100,resultCount:result.resultCount,regionCode:job.platform==='youtube_india'?'IN':'US',checkedAt:new Date()}});saved++;success++
  }catch(error){failed++;if(errors.length<50)errors.push(`${target.keywordText}: ${error.message}`);if([401,403,429].includes(error.status)||error.message==='Tracking lock was lost.'){failed+=job.targets.length-i-1;break}}
  finally{await TrackingJob.updateOne({_id:job._id},{$set:{successfulCount:success,failedCount:failed,skippedCount:skipped,recordsSaved:saved,errors}})}
  }
  await TrackingJob.updateOne({_id:job._id},{$set:{status:failed?(success||skipped?'partial':'failed'):'completed',successfulCount:success,failedCount:failed,skippedCount:skipped,recordsSaved:saved,errors,completedAt:new Date()}})
 }}catch(error){await TrackingJob.updateMany({_id:{$in:jobs.map(j=>j._id)},status:{$in:['pending','running']}},{$set:{status:'failed',errors:['Tracking stopped unexpectedly. Retry the job.'],completedAt:new Date()}});console.error('YouTube tracking stopped:',error.name)}finally{clearInterval(timer);await releaseLock(owner,lockId)}
}
export async function startYouTubeJobs({trigger='manual',platform,keywordIds,fetcher}={}){
 if(!process.env.YOUTUBE_API_KEY)throw fail('Set YOUTUBE_API_KEY on the backend and restart it before tracking.')
 if(platform&&!platforms.includes(platform))throw fail('Select a valid YouTube platform.')
 if(keywordIds!==undefined&&(!Array.isArray(keywordIds)||!keywordIds.length||keywordIds.length>100||new Set(keywordIds).size!==keywordIds.length||keywordIds.some(id=>!mongoose.isValidObjectId(id))))throw fail('Select between 1 and 100 distinct keywords.')
 const owner=await acquireLock(lockId);if(!owner)throw fail('A YouTube tracking job is already running.',409);let started=false;const jobs=[]
 try{const stale=await TrackingJob.find({jobType:'youtube_tracking',status:{$in:['pending','running']}});for(const j of stale){j.status='failed';j.failedCount=Math.max(j.failedCount,j.totalKeywords-j.successfulCount-j.skippedCount);j.errors.push('Previous run was interrupted.');j.completedAt=new Date();await j.save()}
  let selected=platform?[platform]:platforms;if(trigger==='scheduled'){const configs=await TrackingConfig.find({platform:{$in:selected},enabled:true}).lean();selected=configs.filter(c=>c.frequency!=='weekly'||new Date(`${todayIndia()}T00:00:00Z`).getUTCDay()===1).map(c=>c.platform)}
  const day=todayIndia()
  for(const p of selected){const config=await TrackingConfig.findOne({platform:p}).lean();const allowed=config?.configuration?.keywordIds;const chosen=keywordIds&&Array.isArray(allowed)?keywordIds.filter(id=>allowed.map(String).includes(String(id))):keywordIds||allowed;const channelIds=config?.configuration?.channelIds||[];let valid;if(channelIds.length){const keywords=await Keyword.find({isActive:true,...(Array.isArray(chosen)?{_id:{$in:chosen}}:{})}).select('keyword').sort({_id:1}).lean();valid=keywords.map(k=>({keywordId:k._id,keywordText:k.keyword}))}else{const filter={platform:p,isActive:true,...(Array.isArray(chosen)?{keywordId:{$in:chosen}}:{})};const targets=await TrackedVideo.find(filter).populate({path:'keywordId',match:{isActive:true},select:'keyword'}).sort({_id:1}).lean();valid=targets.filter(t=>t.keywordId).map(t=>({...t,keywordText:t.keywordId.keyword,keywordId:t.keywordId._id}))}if(!valid.length)continue
   try{const job=await TrackingJob.create({jobType:'youtube_tracking',platform:p,trigger,scheduledDate:new Date(`${day}T00:00:00Z`),totalKeywords:valid.length,...(trigger==='scheduled'?{scheduleKey:`yt:${p}:${day}`}:{})});jobs.push({...job.toObject(),targets:valid,channelIds,maxRankDepth:config?.maxRankDepth||100})}catch(e){if(trigger!=='scheduled'||e.code!==11000)throw e}
  }
  if(!jobs.length){if(trigger==='manual')throw fail('No active configured videos match your selection.');return []}
  started=true;void runYouTubeJobs({jobs,owner,...(fetcher?{fetcher}:{})}).catch(()=>console.error('YouTube tracking failed unexpectedly.'));return jobs.map(({targets,...job})=>job)
 }catch(error){if(jobs.length)await TrackingJob.updateMany({_id:{$in:jobs.map(j=>j._id)}},{$set:{status:'failed',errors:['Unable to start tracking.'],completedAt:new Date()}});throw error}finally{if(!started)await releaseLock(owner,lockId)}
}
export function isAfterYouTubeDailyCheck(now=new Date()){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);return Number(parts.find(part=>part.type==='hour')?.value)>=10}
let youtubeScheduler=null
export function startYouTubeScheduler(){if(process.env.YOUTUBE_SCHEDULER_ENABLED==='false')return null;if(youtubeScheduler)return youtubeScheduler;const run=()=>startYouTubeJobs({trigger:'scheduled'}).catch(e=>{if(![400,409].includes(e.status))console.error('YouTube scheduled tracking could not start.')});youtubeScheduler=cron.schedule('0 10 * * *',run,{timezone:'Asia/Kolkata'});if(isAfterYouTubeDailyCheck())void run();return youtubeScheduler}
