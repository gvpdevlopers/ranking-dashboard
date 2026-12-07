import { Router } from 'express'
import * as keywords from '../controllers/keywords.js'
const router = Router()
router.get('/', keywords.list)
router.post('/', keywords.create)
router.patch('/bulk-status', keywords.bulk)
router.get('/:id', keywords.get)
router.put('/:id', keywords.update)
router.delete('/:id', keywords.deactivate)
export default router
