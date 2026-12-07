import mongoose from 'mongoose'
import { PLATFORMS, SOURCES, METRICS } from './constants.js'
const schema = new mongoose.Schema({
  keywordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Keyword', required: true },
  platform: { type: String, enum: PLATFORMS, required: true },
  date: { type: Date, required: true, validate: { validator: d => d instanceof Date && !Number.isNaN(d.getTime()) && d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0, message: 'Date must be UTC midnight' } },
  source: { type: String, enum: SOURCES, required: true },
  metricType: { type: String, enum: METRICS, required: true },
  position: { type: Number, min: 1, default: null },
  status: { type: String, enum: ['ranked', 'not_found_within_depth', 'not_checked', 'error', 'available', 'no_data', 'unknown'], required: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false } })
schema.index({ keywordId: 1, platform: 1, date: 1, source: 1, metricType: 1 }, { unique: true })
schema.index({ platform: 1, date: -1 })
schema.index({ platform: 1, source: 1, metricType: 1, date: -1, keywordId: 1 })
export default mongoose.model('RankingRecord', schema)
