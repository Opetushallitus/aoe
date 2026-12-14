import { Router } from 'express'
import collection from './collection'
import features from './features'
import material from './material'
import metadata from './metadata'
import process from './process'
import search from './search'

/**
 * API modules and versions available in runtime environment.
 * Modify this module to pick up and drop off API v2.0 modules.
 *
 * @param router express.Router
 */
export const v2 = (router: Router): void => {
  collection(router)
  features(router)
  material(router)
  metadata(router)
  process(router)
  search(router)
}
