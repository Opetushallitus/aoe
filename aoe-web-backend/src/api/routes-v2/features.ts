import { Request, Response, Router } from 'express'
import { config } from '@/config'

export default (router: Router): void => {
  router.get('/features', (_req: Request, res: Response) => {
    res.json({ newMaterialForm: config.APPLICATION_CONFIG.isNewMaterialFormEnabled })
  })
}
