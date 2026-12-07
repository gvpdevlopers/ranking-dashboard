import crypto from 'node:crypto'
import multer from 'multer'
import mongoose from 'mongoose'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import ImportRun from '../models/ImportRun.js'
import { inspectWorkbook } from '../services/workbookImport.js'
import { validateWorkbookArchive } from '../services/workbookArchive.js'
const sessions=new Map(), MAX_SESSIONS=10, TTL=30*60*1000
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}}).single('file')
export const receive=(req,res,next)=>upload(req,res,error=>error ? res.status(400).json({error:error.code==='LIMIT_FILE_SIZE'?'Workbook must be 5 MB or smaller':'Unable to receive workbook'}) : next())
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next)
function get(id){const entry=sessions.get(id);if(!entry || (entry.status!=='running' && Date.now()-entry.updated>TTL)) { sessions.delete(id);return null }return entry}
export const preview=wrap(async(req,res)=>{
 if(!req.file || !req.file.originalname.toLowerCase().endsWith('.xlsx'))return res.status(400).json({error:'Select an .xlsx workbook'})
 for(const [id,s] of sessions)if(s.status!=='running' && Date.now()-s.updated>TTL)sessions.delete(id)
 if(sessions.size>=MAX_SESSIONS)return res.status(429).json({error:'Too many import sessions; try again later'})
 const id=crypto.randomUUID();sessions.set(id,{status:'parsing',updated:Date.now()})
 let inspected;try{await validateWorkbookArchive(req.file.buffer);inspected=await inspectWorkbook(req.file.buffer)}catch{sessions.delete(id);return res.status(400).json({error:'Workbook could not be read or exceeds archive limits. Provide a valid .xlsx file.'})}
 const entry={...inspected,id,status:'review',updated:Date.now(),filename:req.file.originalname,sha256:crypto.createHash('sha256').update(req.file.buffer).digest('hex')};sessions.set(id,entry)
 res.json({id,filename:entry.filename,sha256:entry.sha256,report:entry.report})
})
export const history=wrap(async(req,res)=>{if(mongoose.connection.readyState!==1)return res.status(503).json({error:'Database is unavailable'});res.json(await ImportRun.find().sort({createdAt:-1}).limit(20).lean())})
export const status=wrap(async(req,res)=>{const entry=get(req.params.id);if(!entry)return res.status(404).json({error:'Import session expired or was not found'});res.json({id:entry.id,status:entry.status,progress:entry.progress,summary:entry.summary,error:entry.error,report:entry.report})})
export const confirm=wrap(async(req,res)=>{
 const entry=get(req.params.id);if(!entry)return res.status(404).json({error:'Import session expired or was not found'})
 if(entry.status!=='review')return res.status(409).json({error:'This import has already started'})
 const excludable = new Set(['Data row has no keyword', 'Value has no valid date header', 'Invalid ranking value: -'])
 const mayExclude = req.body?.excludeUnassignable === true && entry.report.invalid === entry.report.issues.length && entry.report.issues.every(issue => excludable.has(issue.message))
 if((entry.report.invalid && !mayExclude) || entry.report.extraSheets.length)return res.status(400).json({error:'Resolve workbook validation issues, or explicitly exclude eligible cells'})
 entry.exclusions = mayExclude ? entry.report.issues : []
 if(req.body?.googleMeaning!=='manual_exact' || req.body?.youtubeMeaning!=='first_channel_video')return res.status(400).json({error:'Confirm the historical measurement meanings before import'})
 if(mongoose.connection.readyState!==1)return res.status(503).json({error:'Database is unavailable'})
 entry.status='running';entry.updated=Date.now();entry.progress={completed:0,total:entry.rows.length};res.status(202).json({id:entry.id,status:entry.status})
 run(entry).catch(async error=>{entry.status='failed';entry.error=/^Conflicting existing record at |^Verification failed at /.test(error.message)?error.message:'Import failed. Check server logs and retry.';entry.updated=Date.now();try{await saveHistory(entry)}catch(historyError){console.error('Could not save import history:',historyError.message)}})
})
async function run(entry){
 const summary={keywordsProcessed:entry.report.uniqueKeywords,newKeywords:0,existingKeywords:0,recordsInserted:0,duplicatesSkipped:0,emptySkipped:entry.report.empty,invalidRecords:entry.report.invalid,excludedCells:entry.exclusions,unknownValues:entry.report.unknown,platforms:{},earliest:null,latest:null,samples:[]};entry.summary=summary
 const ids=new Map(), names=new Map(entry.names), sampleIndexes=new Set()
 // Check all existing matching records before any writes so conflicts cannot cause a partial import.
 const existingKeywords=await Keyword.find({normalizedKeyword:{$in:[...names.keys()]}}).select('_id normalizedKeyword').lean()
 const keywordIds=new Map(existingKeywords.map(k=>[k.normalizedKeyword,k._id]))
 if(keywordIds.size){const existing=await RankingRecord.find({keywordId:{$in:[...keywordIds.values()]},source:'excel_import'}).select('keywordId platform date metricType position status').lean();const byKey=new Map(existing.map(r=>[`${r.keywordId}|${r.platform}|${r.date.toISOString().slice(0,10)}|${r.metricType}`,r]));for(const row of entry.rows){const id=keywordIds.get(row.normalized);if(!id)continue;const metric=row.platform.startsWith('google')?'exact_rank':'channel_video_rank';const prior=byKey.get(`${id}|${row.platform}|${row.date}|${metric}`);if(prior && (prior.position!==row.position || prior.status!==row.status))throw new Error(`Conflicting existing record at ${row.sheet} ${row.cell}; no records were changed`)}}
 while(sampleIndexes.size<Math.min(4,entry.rows.length))sampleIndexes.add(crypto.randomInt(entry.rows.length))
 for(const [normalized,keyword] of names){let result;try{result=await Keyword.updateOne({normalizedKeyword:normalized},{$setOnInsert:{keyword,normalizedKeyword:normalized,isActive:true,tracking:[]}},{upsert:true})}catch(error){if(error.code!==11000)throw error;result={upsertedCount:0}}if(result.upsertedCount)summary.newKeywords++;else summary.existingKeywords++;const doc=await Keyword.findOne({normalizedKeyword:normalized}).select('_id').lean();if(!doc)throw new Error('Unable to resolve keyword');ids.set(normalized,doc._id)}
 for(const r of entry.rows){const metricType=r.platform.startsWith('google')?'exact_rank':'channel_video_rank';const date=new Date(`${r.date}T00:00:00.000Z`);const filter={keywordId:ids.get(r.normalized),platform:r.platform,date,source:'excel_import',metricType};let result;try{result=await RankingRecord.updateOne(filter,{$setOnInsert:{...filter,position:r.position,status:r.status,metadata:{sheet:r.sheet,cell:r.cell,workbookSha256:entry.sha256,measurement:r.platform.startsWith('youtube')?'first_matching_channel_video':'manual_website_position'}}},{upsert:true,runValidators:true})}catch(error){if(error.code!==11000)throw error;result={upsertedCount:0}}if(result.upsertedCount)summary.recordsInserted++;else { const existing=await RankingRecord.findOne(filter).select('position status').lean(); if(!existing || existing.position!==r.position || existing.status!==r.status)throw new Error(`Conflicting existing record at ${r.sheet} ${r.cell}; existing data was not overwritten`); summary.duplicatesSkipped++ } summary.platforms[r.platform]=(summary.platforms[r.platform]||0)+1;summary.earliest=!summary.earliest||r.date<summary.earliest?r.date:summary.earliest;summary.latest=!summary.latest||r.date>summary.latest?r.date:summary.latest;if(sampleIndexes.has(entry.progress.completed))summary.samples.push({sheet:r.sheet,cell:r.cell,keyword:r.keyword,date:r.date,position:r.position,status:r.status});entry.progress.completed++;entry.updated=Date.now()}
 for(const sample of summary.samples){const row=entry.rows.find(r=>r.sheet===sample.sheet && r.cell===sample.cell);const metricType=row.platform.startsWith('google')?'exact_rank':'channel_video_rank';const saved=await RankingRecord.findOne({keywordId:ids.get(row.normalized),platform:row.platform,date:new Date(`${row.date}T00:00:00.000Z`),source:'excel_import',metricType}).lean();if(!saved || saved.position!==row.position || saved.status!==row.status)throw new Error(`Verification failed at ${row.sheet} ${row.cell}`)}
 const verified=await RankingRecord.aggregate([{$match:{source:'excel_import'}},{$group:{_id:'$platform',count:{$sum:1},earliest:{$min:'$date'},latest:{$max:'$date'}}}]);
 const duplicateGroups=await RankingRecord.aggregate([{$match:{source:'excel_import'}},{$group:{_id:{keywordId:'$keywordId',platform:'$platform',date:'$date',source:'$source',metricType:'$metricType'},count:{$sum:1}}},{$match:{count:{$gt:1}}},{$count:'groups'}]);
 summary.verification={totalKeywords:await Keyword.countDocuments(),platforms:verified.map(v=>({platform:v._id,count:v.count,earliest:v.earliest.toISOString().slice(0,10),latest:v.latest.toISOString().slice(0,10)})),duplicateGroups:duplicateGroups[0]?.groups||0,verifiedSamples:summary.samples.length}; summary.verifiedSamples=summary.samples.length; entry.status='completed';entry.updated=Date.now();await saveHistory(entry)
}

async function saveHistory(entry){await ImportRun.updateOne({sessionId:entry.id},{$set:{filename:entry.filename,sha256:entry.sha256,status:entry.status,summary:entry.summary,error:entry.error}},{upsert:true})}
