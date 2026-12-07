import { Router } from 'express'
import { get, trend } from '../controllers/overview.js'
const router=Router()
router.get('/',get)
router.get('/trend',trend)
export default router
