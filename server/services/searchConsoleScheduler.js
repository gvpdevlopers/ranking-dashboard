import cron from 'node-cron'
import SearchConsoleSettings from '../models/SearchConsoleSettings.js'
import TrackingJob from '../models/TrackingJob.js'
import TrackingConfig from '../models/TrackingConfig.js'
import { acquireLock, releaseLock } from './syncLock.js'
import { runSync } from './searchConsole.js'

const localDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export async function startSearchConsoleSync(trigger = 'manual', options = {}) {
 const owner = await acquireLock()
 if (!owner) { const error = new Error('A Search Console sync or settings update is already in progress.'); error.status = 409; throw error }
 let started = false
 const jobs = []
 try {
  const interrupted = await TrackingJob.find({ jobType:'search_console', status: { $in:['pending','running'] } })
  for (const job of interrupted) {
   job.status = 'failed'; job.failedCount = Math.max(job.failedCount, job.totalKeywords - job.successfulCount); job.errors.push('Previous sync was interrupted.'); job.completedAt = new Date(); await job.save()
  }
  const config = await SearchConsoleSettings.findById('search_console').lean()
  let platforms = [config?.india && 'google_india', config?.usa && 'google_usa'].filter(Boolean)
  if (options.platform) { if (!['google_india','google_usa'].includes(options.platform)) { const e=new Error('Invalid Google platform.'); e.status=400; throw e } platforms=trigger==='manual'?[options.platform]:platforms.filter(p=>p===options.platform) }
  const configs=await TrackingConfig.find({platform:{$in:platforms}}).lean()
  if(trigger==='scheduled' && new Date(`${localDate()}T00:00:00Z`).getUTCDay()!==1) platforms=platforms.filter(p=>configs.find(c=>c.platform===p)?.frequency!=='weekly')
  if (!config?.property || !platforms.length) { const error = new Error('Save a Search Console property and enable at least one country first.'); error.status = 400; throw error }
  const day = localDate()
  for (const platform of platforms) {
   try {
    const job=await TrackingJob.create({ jobType:'search_console', platform, trigger, scheduledDate:new Date(`${day}T00:00:00.000Z`), ...(trigger === 'scheduled' ? { scheduleKey:`gsc:${platform}:${day}` } : {}) }); jobs.push({...job.toObject(), keywordIds:configs.find(c=>c.platform===platform)?.configuration?.keywordIds})
   } catch (error) { if (trigger !== 'scheduled' || error.code !== 11000) throw error }
  }
  if (!jobs.length) return []
  started = true
  const {platform:unusedPlatform,...syncOptions}=options
  void runSync({ jobs, property:config.property, owner, ...syncOptions }).catch(() => console.error('Search Console sync failed unexpectedly.'))
  return jobs
 } catch (error) {
  if (jobs.length) await TrackingJob.updateMany({_id:{$in:jobs.map(job=>job._id)}},{$set:{status:'failed',errors:['Unable to start sync.'],completedAt:new Date()}})
  throw error
 } finally { if (!started) await releaseLock(owner) }
}
// Run a missed daily check after startup, without creating a second schedule.
// Database locks and the scheduled job's unique key protect concurrent instances.
export function isAfterDailyCheck(now = new Date()) {
 const parts = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Kolkata', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(now)
 const hour = Number(parts.find(p => p.type === 'hour')?.value)
 const minute = Number(parts.find(p => p.type === 'minute')?.value)
 return hour > 9 || (hour === 9 && minute >= 15)
}
let scheduler = null
export function startSearchConsoleScheduler() {
 if (process.env.GSC_SCHEDULER_ENABLED === 'false') return null
 if (scheduler) return scheduler
 const run = () => startSearchConsoleSync('scheduled').catch(error => {
  if (error.status !== 400 && error.status !== 409) console.error('Search Console scheduled sync could not start.')
 })
 scheduler = cron.schedule('15 9 * * *', run, { timezone:'Asia/Kolkata' })
 if (isAfterDailyCheck()) void run()
 return scheduler
}
