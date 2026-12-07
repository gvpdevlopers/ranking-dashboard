import mongoose from 'mongoose'
import Keyword from '../models/Keyword.js'
import RankingRecord from '../models/RankingRecord.js'
import TrackedVideo from '../models/TrackedVideo.js'
import TrackingConfig from '../models/TrackingConfig.js'
import TrackingJob from '../models/TrackingJob.js'
import ImportRun from '../models/ImportRun.js'
import SearchConsoleSettings from '../models/SearchConsoleSettings.js'
import SyncLock from '../models/SyncLock.js'
import YouTubeQuota from '../models/YouTubeQuota.js'
import YouTubeRequestLog from '../models/YouTubeRequestLog.js'
// Report common connection failures without printing the URI, credentials, or hostnames.
export function connectionHelp(error) {
  const servers = error?.reason?.servers ? [...error.reason.servers.values()] : []
  const codes = servers.flatMap(server => [server.error?.code, server.error?.cause?.code]).filter(Boolean)
  if (codes.includes('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR')) return 'Atlas closed the TLS connection. Check that your current public IP is allowed in Atlas Network Access, the cluster is running, and outbound TLS traffic is permitted.'
  if (codes.some(code => ['ECONNREFUSED','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH'].includes(code))) return 'MongoDB could not be reached. Check the server status, network access, and firewall.'
  if (['ENOTFOUND','ESERVFAIL','ETIMEOUT','ECONNREFUSED'].includes(error?.code)) return 'MongoDB DNS lookup failed. Check the cluster hostname, DNS, and network connection.'
  if (error?.code === 18 || error?.codeName === 'AuthenticationFailed') return 'MongoDB authentication failed. Check the database user and password in server/.env.'
  return 'Check the MongoDB connection settings and database availability. Do not share your connection string or credentials.'
}
export async function connectDatabase(uri) {
  if (!uri) throw new Error('MONGODB_URI is required to connect to MongoDB')
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
  await Promise.all([Keyword.init(), RankingRecord.init(), TrackedVideo.init(), TrackingConfig.init(), TrackingJob.init(), ImportRun.init(), SearchConsoleSettings.init(), SyncLock.init(), YouTubeQuota.init(), YouTubeRequestLog.init()])
  // Copy pre-existing keyword video targets once without changing existing tracker settings.
  const cursor = Keyword.find({ 'tracking.videoId': { $regex: '^[A-Za-z0-9_-]{11}$' } }).select('_id tracking').lean().cursor()
  for await (const keyword of cursor) for (const target of keyword.tracking) {
    if (['youtube_india','youtube_usa'].includes(target.platform) && /^[A-Za-z0-9_-]{11}$/.test(target.videoId || '')) {
      try { await TrackedVideo.updateOne({keywordId:keyword._id,platform:target.platform},{$setOnInsert:{videoId:target.videoId,videoUrl:`https://www.youtube.com/watch?v=${target.videoId}`,title:target.title||'',isActive:true}},{upsert:true,runValidators:true}) } catch (error) { if (error.code!==11000) throw error }
    }
  }
  console.log('MongoDB connected and indexes ready')
}
