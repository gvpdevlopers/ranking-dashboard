import mongoose from 'mongoose'
import { PLATFORMS } from './constants.js'
const schema = new mongoose.Schema({ platform: { type: String, enum: PLATFORMS, required: true, unique: true }, enabled: { type: Boolean, default: false }, frequency: { type: String, enum: ['daily', 'weekly'], default: 'daily' }, timezone: { type: String, default: 'Asia/Kolkata', enum: ['Asia/Kolkata'] }, maxRankDepth: { type: Number, min: 1, max: 100, default: 100 }, configuration: { type: mongoose.Schema.Types.Mixed, default: {} } }, { timestamps: true })
export default mongoose.model('TrackingConfig', schema)
