import { Router } from 'express'
import * as analytics from '../controllers/analytics.js'
const router=Router()
router.get('/',analytics.get)
router.get('/export',analytics.exportCsv)
export default router
