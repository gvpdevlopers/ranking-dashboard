import { Router } from 'express'
import * as imports from '../controllers/imports.js'
const router=Router()
router.get('/', imports.history)
router.post('/preview', imports.receive, imports.preview)
router.post('/:id/confirm', imports.confirm)
router.get('/:id', imports.status)
export default router
