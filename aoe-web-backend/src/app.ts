import { config } from '@/config'
import { handleError } from '@/helpers/errorHandler'
import { h5p } from '@api/routes-root/h5p'
import { content } from '@api/routes-root/content'
import { embed } from '@api/routes-root/embed'
import { stream } from '@api/routes-root/stream'
import { metaRoutes } from '@api/routes-meta/oaipmh'
import ref from '@api/ref-routes-v1/ref'
import { v1 } from '@api/routes-v1/v1'
import { v2 } from '@api/routes-v2/v2'
import statisticsRouter from '@api/routes-v2/statistics'
import { registerOidcStrategy } from '@resource/oidcConfig'
import { checkAuthenticated } from '@services/authService'
import { startScheduledTasks, updateReferenceData } from '@util/aoeScheduler'
import morganLogger from '@util/morganLogger'
import * as log from '@util/winstonLogger'
import compression from 'compression'
import cors, { CorsOptions } from 'cors'
import express, { Express, Request, Response, Router, NextFunction } from 'express'
import passport from 'passport'
import session, { SessionOptions } from 'express-session'
import { PostgresSessionStore } from '@resource/sessionStore'
import { db } from './resource/postgresClient'
import { initializeIndices } from './search/es'
import { randomUUID } from 'crypto'
import { asyncLocalStorage } from './asyncLocalStorage'

// AWS WAF's managed SizeRestrictions_Cookie_HEADER rule counts values above this threshold.
const WAF_COOKIE_HEADER_LIMIT_BYTES = 10_240

export async function initApp() {
  const app: Express = express()

  app.use((req: Request, _res: Response, next: NextFunction) => {
    const requestId = req.headers['x-amz-cf-id'] ? String(req.headers['x-amz-cf-id']) : randomUUID()
    asyncLocalStorage.run({ requestId }, () => {
      // Node exposes incoming HTTP header values as Latin-1 strings.
      const cookieHeaderBytes = Buffer.byteLength(req.headers.cookie ?? '', 'latin1')
      if (cookieHeaderBytes > WAF_COOKIE_HEADER_LIMIT_BYTES) {
        log.info('Oversized Cookie header', { cookieHeaderBytes })
      }
      next()
    })
  })

  app.use(
    session({
      store: new PostgresSessionStore(),
      resave: config.SESSION_CONFIG_OPTIONS.resave as boolean,
      rolling: config.SESSION_CONFIG_OPTIONS.rolling as boolean,
      saveUninitialized: config.SESSION_CONFIG_OPTIONS.saveUninitialized as boolean,
      secret: config.SESSION_CONFIG_OPTIONS.secret as string,
      proxy: config.SESSION_CONFIG_OPTIONS.proxy,
      cookie: {
        domain: config.SESSION_COOKIE_OPTIONS.domain,
        httpOnly: config.SESSION_COOKIE_OPTIONS.httpOnly,
        maxAge: config.SESSION_COOKIE_OPTIONS.maxAge,
        sameSite: config.SESSION_COOKIE_OPTIONS.sameSite,
        path: config.SESSION_COOKIE_OPTIONS.path,
        secure: config.SESSION_COOKIE_OPTIONS.secure
      }
    } as SessionOptions)
  )

  app.use(passport.initialize())
  app.use(passport.session())

  app.disable('x-powered-by')

  // Load API root modules
  const apiRouterRoot: Router = Router()
  h5p(apiRouterRoot)
  content(apiRouterRoot)
  embed(apiRouterRoot)
  stream(apiRouterRoot)

  // Load reference API version 1.0
  const refRouterV1: Router = Router()
  ref(refRouterV1)

  // Load API version 1.0
  const apiRouterV1: Router = Router()
  v1(apiRouterV1)

  // Load API version 2.0
  const apiRouterV2: Router = Router()
  v2(apiRouterV2)

  // Load meta routes (OAI-PMH)
  const metaRouter: Router = Router()
  metaRoutes(metaRouter)

  // Process X-Forwarded-* headers behind a proxy server at localhost (127.0.0.1)
  app.set('trust proxy', '127.0.0.1')

  // CORS and Referer configurations for the development environments.
  if (['development', 'localhost'].includes(process.env.NODE_ENV as string)) {
    app.use(
      cors({
        allowedHeaders: [
          'Accept',
          'Authorization',
          'Content-Type',
          'Origin',
          'Range',
          'X-Requested-With'
        ],
        credentials: true,
        methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
        optionsSuccessStatus: 204,
        origin: true
      } as CorsOptions)
    )
  }

  app.use(compression())
  app.use(morganLogger)

  await registerOidcStrategy(app)

  app.get('/health', async (_req: Request, res: Response) => {
    await db.any('SELECT 1')
    res.json({ status: 'ok' })
  })

  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))
  app.use('/favicon.ico', express.static('./views/favicon.ico'))
  app.use('/ref/api/v1', refRouterV1)
  app.use('/', apiRouterRoot)
  app.use('/api/v1/', apiRouterV1)
  app.use('/api/v2/', apiRouterV2)
  app.use('/api/v2/statistics', checkAuthenticated, statisticsRouter)
  app.use('/meta', metaRouter)

  app.use(handleError)

  app.set('port', 3000)

  // Start scheduled maintenance processes
  initializeIndices()
  updateReferenceData()
  startScheduledTasks()

  return app
}
