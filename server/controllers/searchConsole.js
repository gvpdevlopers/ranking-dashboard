import SearchConsoleSettings from '../models/SearchConsoleSettings.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackingJob from '../models/TrackingJob.js'
import { acquireLock, releaseLock } from '../services/syncLock.js'
import { createGoogleClient, describeGoogleError } from '../services/searchConsole.js'
import { startSearchConsoleSync } from '../services/searchConsoleScheduler.js'

function validProperty(value) {
 if (typeof value !== 'string' || value.length > 2048) return false
 if (value.startsWith('sc-domain:')) return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(value.slice(10))
 try { const url = new URL(value); return ['http:','https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash && value.endsWith('/') } catch { return false }
}
export async function getSettings(req,res,next) { try {
 const settings = await SearchConsoleSettings.findById('search_console').lean()
 const jobs = await TrackingJob.find({jobType:'search_console'}).sort({createdAt:-1}).limit(20).lean()
 const lastSuccess = {}
 for (const platform of ['google_india','google_usa']) lastSuccess[platform] = await TrackingJob.findOne({jobType:'search_console',platform,status:'completed'}).sort({completedAt:-1}).lean()
 res.json({ settings:settings || {property:'',india:false,usa:false}, jobs, lastSuccess, schedulerEnabled:process.env.GSC_SCHEDULER_ENABLED !== 'false', schedule:'09:15 Asia/Kolkata', credentialsSource:process.env.GOOGLE_APPLICATION_CREDENTIALS ? 'service_account_file' : 'application_default' })
 } catch(error) { next(error) } }
export async function saveSettings(req,res,next) {
 const {property,india,usa} = req.body || {}; const value = typeof property === 'string' ? property.trim() : null
 if (value === null || typeof india !== 'boolean' || typeof usa !== 'boolean' || (value && !validProperty(value)) || (!value && (india || usa))) return res.status(400).json({error:'Enter an exact Search Console property (sc-domain:example.com or an http(s) URL prefix ending in /) and choose valid country settings.'})
 let owner,settings,error
 try { owner = await acquireLock(); if (!owner) { error=Object.assign(new Error('A Search Console sync or settings update is in progress.'),{status:409}) }
  else {const existing = await SearchConsoleSettings.findById('search_console').lean()
   if ((existing?.property || '') !== value && await RankingRecord.exists({source:'google_search_console'})) error=Object.assign(new Error('The property cannot be changed while Search Console history exists. This protects records from being mixed across properties.'),{status:409})
   else settings = await SearchConsoleSettings.findByIdAndUpdate('search_console',{$set:{property:value,india,usa}},{upsert:true,new:true,runValidators:true}).lean()}
 } catch(err) { error=err } finally { if(owner) {try {await releaseLock(owner)} catch(err) {error ||= err}} }
 if(error)return next(error)
 res.json({settings})
}
export async function testConnection(req,res,next) { try {
 const settings = await SearchConsoleSettings.findById('search_console').lean()
 if (!settings?.property) return res.status(400).json({error:'Save a Search Console property first.'})
 try { await createGoogleClient().sites.get({siteUrl:settings.property}); res.json({message:'Google credentials can access this Search Console property.'}) } catch(error) { res.status(502).json({error:describeGoogleError(error)}) }
 } catch(error) { next(error) } }
export async function sync(req,res,next) { try { const jobs=await startSearchConsoleSync('manual'); res.status(202).json({jobs}) } catch(error) { if(error.status) return res.status(error.status).json({error:error.message}); next(error) } }
