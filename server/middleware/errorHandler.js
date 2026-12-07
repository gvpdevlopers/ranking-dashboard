import mongoose from 'mongoose'
export function notFound(req, res) { res.status(404).json({ error: 'Route not found' }) }
export function errorHandler(err, req, res, next) {
  if (err.code === 11000) return res.status(409).json({ error: 'This keyword already exists. Check inactive keywords as well.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON request body.' })
  if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) return res.status(400).json({ error: 'Invalid request data.' })
  if (err.status) return res.status(err.status).json({ error: err.message })
  console.error('Unhandled API error:', err.name || 'Error')
  res.status(500).json({ error: 'Internal server error' })
}
