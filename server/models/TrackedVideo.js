import mongoose from 'mongoose'
const schema = new mongoose.Schema({
  keywordId: { type: mongoose.Schema.Types.ObjectId, ref: 'Keyword', required: true },
  platform: { type: String, enum: ['youtube_india', 'youtube_usa'], required: true },
  videoId: { type: String, required: true, match: /^[A-Za-z0-9_-]{11}$/ },
  videoUrl: { type: String, default: '', maxlength: 500 }, title: { type: String, default: '', maxlength: 300 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true })
schema.index({ keywordId: 1, platform: 1 }, { unique: true })
export default mongoose.model('TrackedVideo', schema)
