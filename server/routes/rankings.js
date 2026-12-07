import { Router } from 'express'
import * as rankings from '../controllers/rankings.js'
const router=Router()
router.get('/config',rankings.config)
router.get('/grid',rankings.grid)
router.post('/grid',rankings.gridSave)
router.post('/manual',rankings.manual)
router.get('/platform',rankings.platform)
router.get('/history/:keywordId',rankings.history)
export default router
