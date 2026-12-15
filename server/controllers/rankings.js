import mongoose from 'mongoose'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingConfig from '../models/TrackingConfig.js'
import { PLATFORMS, SOURCES, METRICS } from '../models/constants.js'
import { allowedMetric, comparePositions, parseDate } from '../utils/rankings.js'
const fail=(message,status=400)=>Object.assign(new Error(message),{status})
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next)
const checkPlatform=p=>{if(!PLATFORMS.includes(p))throw fail('Invalid platform')}
const checkId=id=>{if(!mongoose.isValidObjectId(id))throw fail('Invalid keyword ID')}
const todayKolkata=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const options=(q)=>{const {platform,source='excel_import',metricType,comparison='available'}=q;checkPlatform(platform);if(!SOURCES.includes(source)||!METRICS.includes(metricType)||!allowedMetric(platform,metricType))throw fail('Invalid source or incompatible metric');if(!['available','calendar'].includes(comparison))throw fail('Invalid comparison mode');return{platform,source,metricType,comparison}}
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const pageParams=q=>{const page=Number(q.page??1),limit=Number(q.limit??20);if(!Number.isInteger(page)||page<1||!Number.isInteger(limit)||limit<1||limit>100)throw fail('Invalid pagination');return{page,limit}}
export const config=wrap(async(req,res)=>{checkPlatform(req.query.platform);const config=await TrackingConfig.findOne({platform:req.query.platform}).select('maxRankDepth').lean();res.json({maxRankDepth:config?.maxRankDepth??100,configured:!!config})})
export const grid=wrap(async(req,res)=>{
 const o=options(req.query),{page,limit}=pageParams(req.query),{from,to,search=''}=req.query
 const allowed=o.platform.startsWith('google_')?{manual:['exact_rank'],excel_import:['exact_rank'],google_search_console:['average_position']}:{manual:['video_rank','channel_video_rank'],excel_import:['channel_video_rank'],youtube_api:['video_rank','channel_video_rank']}
 if(!allowed[o.source]?.includes(o.metricType))throw fail('Source and measurement are incompatible')
 const start=parseDate(from),end=parseDate(to)
 if(!start||!end||start>end||(end-start)/86400000>92)throw fail('Choose a date range of at most 93 days')
 if(typeof search!=='string'||search.length>300)throw fail('Invalid search')
 const filter={isActive:true};if(search.trim())filter.normalizedKeyword={$regex:escapeRegex(search.trim().toLowerCase())}
 const [keywords,total]=await Promise.all([Keyword.find(filter).select('keyword tracking').sort({normalizedKeyword:1,_id:1}).skip((page-1)*limit).limit(limit).lean(),Keyword.countDocuments(filter)])
 const combined=req.query.includeImports==='true'&&o.source==='manual'
 const scope={keywordId:{$in:keywords.map(k=>k._id)},platform:o.platform,...(combined?{$or:o.platform.startsWith('google_')?[{source:'manual',metricType:'exact_rank'},{source:'excel_import',metricType:'exact_rank'}]:[{source:'manual',metricType:{$in:['video_rank','channel_video_rank']}},{source:'excel_import',metricType:'channel_video_rank'}]}:{source:o.source,metricType:o.metricType})}
 const [records,previous]=await Promise.all([
  RankingRecord.find({...scope,date:{$gte:start,$lte:end}}).select('keywordId date position status metadata source metricType').sort({date:1}).lean(),
  RankingRecord.aggregate([{$match:{...scope,date:{$lt:start},status:{$in:['ranked','available']},position:{$gt:0}}},{$sort:{date:-1}},{$group:{_id:{keywordId:'$keywordId',source:'$source',metricType:'$metricType',videoId:{$cond:[{$eq:['$metricType','channel_video_rank']},'$metadata.channelSetKey','$metadata.videoId']}},record:{$first:'$$ROOT'}}},{$replaceRoot:{newRoot:'$record'}},{$project:{keywordId:1,date:1,position:1,status:1,metadata:1,source:1,metricType:1}}])
 ])
 res.json({keywords,records,previous,total,page,limit,totalPages:Math.ceil(total/limit)})
})
export const gridSave=wrap(async(req,res)=>{
 const {platform,metricType,entries}=req.body||{};checkPlatform(platform)
 const validMetrics=platform.startsWith('google_')?['exact_rank']:['video_rank','channel_video_rank']
 if(!validMetrics.includes(metricType))throw fail('Choose a compatible manual measurement')
 if(!Array.isArray(entries)||!entries.length||entries.length>500)throw fail('Provide between 1 and 500 cells')
 const keys=new Set(), ids=new Set();const rows=entries.map((entry,i)=>{
  checkId(entry.keywordId);const date=parseDate(entry.date);if(!date||entry.date>todayKolkata())throw fail(`Cell ${i+1}: choose a valid date that is not in the future`)
  if(!['ranked','not_found_within_depth','not_checked'].includes(entry.status))throw fail(`Cell ${i+1}: invalid status`)
  if(entry.status==='ranked'&&(!Number.isSafeInteger(entry.position)||entry.position<1))throw fail(`Cell ${i+1}: position must be a positive integer`)
  if(entry.status!=='ranked'&&entry.position!=null)throw fail(`Cell ${i+1}: this status cannot have a position`)
  if(entry.expected!==null&&(!entry.expected||!mongoose.isValidObjectId(entry.expected.id)||!['ranked','not_found_within_depth','not_checked'].includes(entry.expected.status)||(entry.expected.position!==null&&(!Number.isSafeInteger(entry.expected.position)||entry.expected.position<1))))throw fail(`Cell ${i+1}: invalid version`)
  const key=`${entry.keywordId}|${entry.date}`;if(keys.has(key))throw fail(`Cell ${i+1}: duplicate cell`);keys.add(key);ids.add(entry.keywordId)
  const cellMetric=entry.metricType||metricType;if(!validMetrics.includes(cellMetric))throw fail(`Cell ${i+1}: incompatible measurement`)
  return {...entry,date,metricType:cellMetric}
 })
 if(await Keyword.countDocuments({_id:{$in:[...ids]},isActive:true})!==ids.size)throw fail('All keywords must exist and be active')
 const config=await TrackingConfig.findOne({platform}).select('maxRankDepth').lean(),depth=config?.maxRankDepth??100
 const results=await Promise.all(rows.map(async(row,index)=>{
  const key={keywordId:row.keywordId,platform,date:row.date,source:'manual',metricType:row.metricType}
  const update={position:row.status==='ranked'?row.position:null,status:row.status,metadata:row.status==='not_found_within_depth'?{maxRankDepth:depth}:{}}
  try{
   let record
   if(row.expected===null)record=await RankingRecord.create({...key,...update})
   else record=await RankingRecord.findOneAndUpdate({...key,_id:row.expected.id,position:row.expected.position,status:row.expected.status},{$set:{position:update.position,status:update.status,...(row.status==='not_found_within_depth'?{'metadata.maxRankDepth':depth}:{})},...(row.status==='not_found_within_depth'?{}:{$unset:{'metadata.maxRankDepth':1}})},{new:true,runValidators:true}).lean()
   if(!record)return {index,error:'This cell changed elsewhere. Reload before editing it.'}
   return {index,record}
  }catch(error){if(error.code===11000)return {index,error:'A manual record already exists. Reload before editing it.'};console.error('Tracker save failed:',error.name);return {index,error:'Could not save this cell. Retry.'}}
 }))
 res.status(results.some(r=>r.error)?207:200).json({results})
})
export const manual=wrap(async(req,res)=>{
 const {platform,date,metricType,entries}=req.body||{};checkPlatform(platform);const parsed=parseDate(date)
 if(!parsed||date>todayKolkata())throw fail('Choose a valid date that is not in the future (Asia/Kolkata)')
 const validMetrics=platform.startsWith('google_')?['exact_rank']:['channel_video_rank','video_rank']
 if(!validMetrics.includes(metricType))throw fail('Metric is incompatible with this platform')
 if(!Array.isArray(entries)||entries.length<1||entries.length>100)throw fail('Enter between 1 and 100 records')
 const ids=new Set(), validated=entries.map((item,index)=>{checkId(item.keywordId);if(ids.has(item.keywordId))throw fail(`Row ${index+1}: keyword appears more than once`);ids.add(item.keywordId);if(!['ranked','not_found_within_depth'].includes(item.status))throw fail(`Row ${index+1}: select a valid status`);if(item.status==='ranked'&&(!Number.isSafeInteger(item.position)||item.position<1))throw fail(`Row ${index+1}: position must be a positive integer`);if(item.status==='not_found_within_depth'&&item.position!=null)throw fail(`Row ${index+1}: not found must not have a position`);return{keywordId:item.keywordId,position:item.status==='ranked'?item.position:null,status:item.status}})
 const keywords=await Keyword.find({_id:{$in:[...ids]},isActive:true}).select('_id').lean();if(keywords.length!==ids.size)throw fail('Every keyword must exist and be active')
 const config=await TrackingConfig.findOne({platform}).select('maxRankDepth').lean();const depth=config?.maxRankDepth??100
 const docs=validated.map(row=>({...row,platform,date:parsed,source:'manual',metricType,metadata:row.status==='not_found_within_depth'?{maxRankDepth:depth}: {}}))
 // Unordered insert keeps duplicate rows separate while preserving the unique index under concurrent submissions.
 let inserted=[],errors=[]
 try{inserted=await RankingRecord.insertMany(docs,{ordered:false})}catch(error){if(error.code!==11000 && !error.writeErrors?.length)throw error;inserted=error.insertedDocs||[];errors=(error.writeErrors||[]).map(e=>({index:e.index,keywordId:validated[e.index]?.keywordId,error:e.code===11000?'Manual record already exists for this keyword, platform, date and metric':'Could not save record'}));if(!errors.length && error.code===11000)throw fail('A manual record already exists for this keyword, platform, date and metric',409)}
 res.status(errors.length?(inserted.length?207:409):201).json({inserted:inserted.length,errors,maxRankDepth:depth,depthConfigured:!!config})
})
export const platform=wrap(async(req,res)=>{
 const o=options(req.query),{page,limit}=pageParams(req.query),search=req.query.search??''
 if(typeof search!=='string'||search.length>300)throw fail('Invalid search')
 const match={};if(search.trim())match.normalizedKeyword={$regex:escapeRegex(search.trim().toLowerCase())}
 const [keywords,total]=await Promise.all([Keyword.find(match).sort({normalizedKeyword:1,_id:1}).skip((page-1)*limit).limit(limit).select('keyword isActive').lean(),Keyword.countDocuments(match)])
 const ids=keywords.map(k=>k._id)
 const latest=await RankingRecord.aggregate([{$match:{keywordId:{$in:ids},platform:o.platform,source:o.source,metricType:o.metricType}},{$sort:{date:-1,_id:-1}},{$group:{_id:'$keywordId',current:{$first:'$$ROOT'}}}])
 const currentById=new Map(latest.map(x=>[String(x._id),x.current]))
 const lookup=await Promise.all(keywords.map(async keyword=>{const current=currentById.get(String(keyword._id));if(!current)return {keyword,current:null,previous:null,change:null};if(o.source==='youtube_api'&&!(o.metricType==='channel_video_rank'?current.metadata?.channelSetKey:current.metadata?.videoId))return {keyword,current,previous:null,change:null};const before=new Date(current.date);const dateFilter=o.comparison==='calendar'?{$eq:new Date(before.getTime()-86400000)}:{$lt:before};const previous=await RankingRecord.findOne({keywordId:keyword._id,platform:o.platform,source:o.source,metricType:o.metricType,date:dateFilter,...(o.source==='youtube_api'?(o.metricType==='channel_video_rank'?{'metadata.channelSetKey':current.metadata.channelSetKey}:{'metadata.videoId':current.metadata.videoId}):{}),...(o.comparison==='available'?{status:{$in:['ranked','available']},position:{$gt:0}}:{})}).sort({date:-1}).lean();return{keyword,current,previous,change:comparePositions(current,previous)}}))
 res.json({items:lookup,total,page,limit,totalPages:Math.ceil(total/limit),...o})
})
export const history=wrap(async(req,res)=>{
 const {keywordId}=req.params;checkId(keywordId);const o=options(req.query),{page,limit}=pageParams(req.query),{from,to}=req.query
 const start=from?parseDate(from):null,end=to?parseDate(to):null;if((from&&!start)||(to&&!end)||(start&&end&&start>end))throw fail('Invalid date range')
 const keyword=await Keyword.findById(keywordId).select('keyword isActive').lean();if(!keyword)throw fail('Keyword not found',404)
 const filter={keywordId,platform:o.platform,source:o.source,metricType:o.metricType};if(start||end){filter.date={};if(start)filter.date.$gte=start;if(end)filter.date.$lte=end}
 const [items,total]=await Promise.all([RankingRecord.find(filter).sort({date:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),RankingRecord.countDocuments(filter)])
 res.json({keyword,items,total,page,limit,totalPages:Math.ceil(total/limit),...o})
})
