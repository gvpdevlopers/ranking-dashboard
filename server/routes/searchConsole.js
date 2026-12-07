import { Router } from 'express'
import { getSettings,saveSettings,testConnection,sync } from '../controllers/searchConsole.js'
const router=Router()
router.get('/settings',getSettings)
router.put('/settings',saveSettings)
router.post('/test',testConnection)
router.post('/sync',sync)
export default router
