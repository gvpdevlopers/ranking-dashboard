import mongoose from 'mongoose'
import Keyword, { normalizeKeyword } from '../models/Keyword.js'
import TrackedVideo from '../models/TrackedVideo.js'
import { acquireLock, releaseLock } from '../services/syncLock.js'
import { PLATFORMS } from '../models/constants.js'
const fail = (message, status = 400) => Object.assign(new Error(message), { status })
const validateId = id => { if (!mongoose.isValidObjectId(id)) throw fail('Invalid keyword ID') }
const asBool = (value, name) => { if (typeof value !== 'boolean') throw fail(`${name} must be true or false`); return value }
function validateBody(body) {
  if (!body || typeof body.keyword !== 'string') throw fail('Keyword is required')
  const keyword = body.keyword.trim().replace(/\s+/gu, ' ')
  if (!keyword || keyword.length > 300) throw fail('Keyword must contain 1 to 300 characters')
  const isActive = asBool(body.isActive, 'Active status')
  if (!Array.isArray(body.tracking)) throw fail('Tracking must be an array')
  const seen = new Set()
  const tracking = body.tracking.map(item => {
    if (!item || !PLATFORMS.includes(item.platform) || seen.has(item.platform)) throw fail('Invalid or duplicate tracking platform')
    seen.add(item.platform)
    const videoId = typeof item.videoId === 'string' ? item.videoId.trim() : ''
    if (item.platform.startsWith('youtube') && videoId && !/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw fail('YouTube video ID must contain 11 valid characters')
    if (!item.platform.startsWith('youtube') && videoId) throw fail('Only YouTube platforms support a video ID')
    return { platform: item.platform, videoId, videoUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}` : '', title: '' }
  })
  return { keyword, normalizedKeyword: normalizeKeyword(keyword), isActive, tracking }
}
async function saveKeywordWithVideos(id, body) {
 const validated=validateBody(body),owner=await acquireLock('youtube_tracking')
 if(!owner)throw fail('A YouTube tracking job is running; wait before editing keywords.',409)
 try {
  const previous=id?await Keyword.findById(id).lean():null
  const keyword=id?await Keyword.findByIdAndUpdate(id,validated,{new:true,runValidators:true}):await Keyword.create(validated)
  if(!keyword)throw fail('Keyword not found',404)
  for(const platform of ['youtube_india','youtube_usa']){
   const target=validated.tracking.find(t=>t.platform===platform)
   if(target?.videoId){const old=await TrackedVideo.findOne({keywordId:keyword._id,platform});const wasConfigured=previous?.tracking?.some(t=>t.platform===platform&&t.videoId);if(!old)await TrackedVideo.create({keywordId:keyword._id,platform,videoId:target.videoId,videoUrl:target.videoUrl,title:'',isActive:true});else if(old.videoId!==target.videoId||!wasConfigured)await TrackedVideo.updateOne({_id:old._id},{$set:{videoId:target.videoId,videoUrl:target.videoUrl,...(old.videoId!==target.videoId?{title:''}:{}),...(!wasConfigured?{isActive:true}:{})}})}
   else await TrackedVideo.updateOne({keywordId:keyword._id,platform},{$set:{isActive:false}})
  }
  return keyword
 }finally{await releaseLock(owner,'youtube_tracking')}
}
const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
export const list = asyncHandler(async (req, res) => {
  const { search = '', platform = 'all', country = 'all', status = 'all', sort = 'keyword', order = 'asc' } = req.query
  const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 10)
  if (typeof search !== 'string' || search.length > 300 || !['all','google','youtube'].includes(platform) || !['all','india','usa'].includes(country) || !['all','active','inactive'].includes(status) || !['keyword','isActive','createdAt','updatedAt'].includes(sort) || !['asc','desc'].includes(order) || !Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw fail('Invalid list parameters')
  const query = {}
  if (search.trim()) query.normalizedKeyword = { $regex: normalizeKeyword(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
  if (status !== 'all') query.isActive = status === 'active'
  if (platform !== 'all' || country !== 'all') query['tracking.platform'] = { $in: PLATFORMS.filter(p => (platform === 'all' || p.startsWith(platform + '_')) && (country === 'all' || p.endsWith('_' + country))) }
  const [items, total] = await Promise.all([Keyword.find(query).sort({ [sort === 'keyword' ? 'normalizedKeyword' : sort]: order === 'asc' ? 1 : -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(), Keyword.countDocuments(query)])
  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) })
})
export const create = asyncHandler(async (req,res) => { const item = await saveKeywordWithVideos(null,req.body); res.status(201).json(item) })
export const get = asyncHandler(async (req,res) => { validateId(req.params.id); const item=await Keyword.findById(req.params.id); if (!item) throw fail('Keyword not found',404); res.json(item) })
export const update = asyncHandler(async (req,res) => { validateId(req.params.id); const item=await saveKeywordWithVideos(req.params.id,req.body); if (!item) throw fail('Keyword not found',404); res.json(item) })
export const deactivate = asyncHandler(async (req,res) => { validateId(req.params.id); const item=await Keyword.findByIdAndUpdate(req.params.id,{isActive:false},{new:true,runValidators:true}); if (!item) throw fail('Keyword not found',404); res.json(item) })
export const bulk = asyncHandler(async (req,res) => {
  const { ids, isActive } = req.body || {}
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length) throw fail('Provide 1 to 100 distinct keyword IDs')
  ids.forEach(validateId); asBool(isActive, 'Active status')
  const result = await Keyword.updateMany({ _id: { $in: ids } }, { $set: { isActive } })
  res.json({ matched: result.matchedCount, modified: result.modifiedCount })
})
