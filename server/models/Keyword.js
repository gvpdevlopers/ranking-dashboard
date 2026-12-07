import mongoose from 'mongoose'
import { PLATFORMS } from './constants.js'
export const normalizeKeyword = value => value.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US')
const trackingSchema = new mongoose.Schema({
  platform: { type: String, enum: PLATFORMS, required: true },
  videoId: { type: String, default: '', match: /^[A-Za-z0-9_-]{0,11}$/ },
  videoUrl: { type: String, default: '', maxlength: 500 },
  title: { type: String, default: '', maxlength: 300 },
}, { _id: false })
const schema = new mongoose.Schema({
  keyword: { type: String, required: true, trim: true, maxlength: 300 },
  normalizedKeyword: { type: String, required: true, unique: true, maxlength: 300 },
  isActive: { type: Boolean, default: true, index: true },
  tracking: { type: [trackingSchema], default: [] },
}, { timestamps: true })
schema.index({ 'tracking.platform': 1, isActive: 1 })
export default mongoose.model('Keyword', schema)
