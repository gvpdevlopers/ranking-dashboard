import { Router } from 'express'
import * as automation from '../controllers/automation.js'
const router=Router()
router.get('/overview',automation.overview)
router.put('/settings/:platform',automation.save)
router.get('/jobs',automation.jobs)
router.get('/jobs/:id',automation.job)
router.post('/run',automation.run)
export default router
