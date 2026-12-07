import mongoose from 'mongoose'
import { PLATFORMS } from './constants.js'
const schema = new mongoose.Schema({ platform: { type: String, enum: PLATFORMS, required: true }, scheduledDate: { type: Date, required: true }, status: { type: String, enum: ['pending', 'running', 'completed', 'failed', 'partial'], default: 'pending' }, totalKeywords: { type: Number, min: 0, default: 0 }, successfulCount: { type: Number, min: 0, default: 0 }, failedCount: { type: Number, min: 0, default: 0 }, noDataCount: { type:Number, min:0, default:0 }, recordsSaved: { type:Number, min:0, default:0 }, skippedCount: {type:Number,min:0,default:0}, latestAvailableDate: String, jobType: String, trigger: {type:String,enum:['manual','scheduled'],default:'manual'}, scheduleKey: String, startedAt: Date, completedAt: Date, errors: { type: [String], default: [] } }, { timestamps: true, suppressReservedKeysWarning: true })
schema.index({ platform: 1, scheduledDate: -1 })
schema.index({scheduleKey:1},{unique:true,sparse:true})
export default mongoose.model('TrackingJob', schema)
