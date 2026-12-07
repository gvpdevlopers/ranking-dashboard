import 'dotenv/config'
import app from './app.js'
import { connectDatabase, connectionHelp } from './config/db.js'
import { startSearchConsoleScheduler } from './services/searchConsoleScheduler.js'
import { startYouTubeScheduler } from './services/youtube.js'
if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI) { console.error('MONGODB_URI is required in production.'); process.exit(1) }
const port = Number(process.env.PORT || 5000)
if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error('PORT must be a valid port number'); process.exit(1) }
if (process.env.MONGODB_URI) {
  try { await connectDatabase(process.env.MONGODB_URI) } catch (error) { console.error('MongoDB connection failed:', error.name); console.error(connectionHelp(error)); process.exit(1) }
} else { console.warn('MONGODB_URI is not set; starting without a database connection.') }
if (process.env.MONGODB_URI) { startSearchConsoleScheduler(); startYouTubeScheduler() }
const host = process.env.HOST || '127.0.0.1'
app.listen(port, host, () => console.log(`API listening on ${host}:${port}`))
