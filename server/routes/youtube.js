import { Router } from 'express'
import * as youtube from '../controllers/youtube.js'
const router=Router()
router.get('/videos',youtube.list)
router.put('/videos',youtube.saveVideo)
router.get('/history/:keywordId',youtube.history)
router.get('/status',youtube.status)
router.put('/schedule',youtube.schedule)
router.post('/run',youtube.run)
export default router
