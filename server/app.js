import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import { notFound, errorHandler } from './middleware/errorHandler.js'
import keywordRoutes from './routes/keywords.js'
import importRoutes from './routes/imports.js'
import rankingRoutes from './routes/rankings.js'
import analyticsRoutes from './routes/analytics.js'
import searchConsoleRoutes from './routes/searchConsole.js'
import youtubeRoutes from './routes/youtube.js'
import automationRoutes from './routes/automation.js'
import overviewRoutes from './routes/overview.js'
const app = express()
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }))
app.use(express.json({ limit: '1mb' }))
app.get('/api/health', (req, res) => res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }))
app.use('/api/keywords', (req, res, next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({ error: 'Database is unavailable' }), keywordRoutes)
app.use('/api/imports', importRoutes)
app.use('/api/rankings', (req, res, next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({ error: 'Database is unavailable' }), rankingRoutes)
app.use('/api/analytics', (req,res,next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({error:'Database is unavailable'}), analyticsRoutes)
app.use('/api/search-console', (req,res,next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({error:'Database is unavailable'}), searchConsoleRoutes)
app.use('/api/youtube', (req,res,next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({error:'Database is unavailable'}), youtubeRoutes)
app.use('/api/automation', (req,res,next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({error:'Database is unavailable'}), automationRoutes)
app.use('/api/overview', (req,res,next) => mongoose.connection.readyState === 1 ? next() : res.status(503).json({error:'Database is unavailable'}), overviewRoutes)
app.use(notFound)
app.use(errorHandler)
export default app
