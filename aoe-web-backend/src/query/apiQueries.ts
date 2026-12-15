import { config } from '@/config'
import {
  EducationalMaterialMetadata,
  localizedText
} from '@/controllers/educationalMaterialMetadataSchema'
import { StatusError } from '@/helpers/errorHandler'
import { isOfficeMimeType } from '@/helpers/officeToPdfConverter'
import { db, pgp } from '@resource/postgresClient'
import { updateEsDocument } from '@search/es'
import { hasDownloadableFiles } from '@search/esQueries'
import { hasAccesstoPublication } from '@services/authService'
import { aoeThumbnailDownloadUrl } from '@services/urlService'
import { idParamSchema } from '@util/requestValidator'
import * as log from '@util/winstonLogger'
import * as pgLib from 'pg-promise'
import { z } from 'zod'
import { updateViewCounter } from './analyticsQueries'
import { insertDataToDisplayName } from './fileHandling'
import {
  insertEducationalMaterialName,
  storedLanguages,
  upsertMaterialDescription
} from './langTextQueries'
import { getOwnerName } from './materialQueries'

import type { NextFunction, Request, Response } from 'express'
import type { ITask } from 'pg-promise'
import pg from 'pg-promise/typescript/pg-subset'

const createEducationalMaterialBodySchema = z.object({ name: localizedText })
// node-pg returns a bigint column as a string.
const createdIdSchema = z.object({ id: z.coerce.number().int().positive() })

export const createEducationalMaterial = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const body = createEducationalMaterialBodySchema.safeParse(req.body)
  if (!body.success) {
    next(new StatusError(400, 'Invalid name'))
    return
  }
  try {
    const id = await db.tx(async (t) => {
      const { id } = createdIdSchema.parse(
        await t.one('INSERT INTO educationalmaterial (usersusername) VALUES ($1) RETURNING id', [
          req.session.passport.user.uid
        ])
      )
      await insertEducationalMaterialName(t, id, body.data.name)
      return id
    })
    res.status(200).json({ id })
  } catch (err) {
    next(new StatusError(500, 'Creating educational material failed', err))
  }
}

export async function addLinkToMaterial(req: Request, res: Response, next: NextFunction) {
  try {
    await db.tx(async (t: any) => {
      const insertIntoMaterialQuery =
        'insert into material (link, educationalmaterialid, materiallanguagekey, priority) values ($1,$2,$3,$4) returning id, link;'
      const newLink = await t.one(insertIntoMaterialQuery, [
        req.body.link,
        req.params.edumaterialid,
        req.body.language,
        req.body.priority
      ])

      const displayName = req.body.displayName

      const insertIntoMaterialDisplayNameQuery =
        'INSERT INTO materialdisplayname (displayname, language, materialid) (SELECT $1,$2,$3 where $3 in (select id from material where educationalmaterialid = $4)) ON CONFLICT (language, materialid) DO UPDATE Set displayname = $1;'
      for (const language of storedLanguages(displayName)) {
        await t.none(insertIntoMaterialDisplayNameQuery, [
          displayName[language] || '',
          language,
          newLink.id,
          req.params.edumaterialid
        ])
      }

      const setUpdateTimestamp = 'update educationalmaterial set updatedat = now() where id = $1;'
      await t.none(setUpdateTimestamp, [req.params.edumaterialid])

      const response = {
        id: req.params.edumaterialid,
        link: newLink
      }
      res.status(200).json(response)
    })
  } catch (err) {
    next(new StatusError(500, 'Issue adding link to material', err))
  }
}

export async function getMaterial(req: Request, res: Response, next: NextFunction) {
  try {
    const query =
      'SELECT * FROM educationalmaterial where obsoleted != 1 order by id desc limit 100;'
    const data = await db.any(query)
    res.status(200).json(data)
  } catch (err) {
    next(new StatusError(500, 'Issue getting materials ', err))
  }
}

// Create a reusable transaction mode (serializable + read-only + deferrable):
const mode = new pgLib.txMode.TransactionMode({
  tiLevel: pgLib.txMode.isolationLevel.serializable,
  readOnly: true,
  deferrable: true
})

/**
 *
 * @param req
 * @param res
 * @param next
 * @param {boolean} resDisabled Request metadata in post processes without handling the HTTP response.
 */
export const getEducationalMaterialMetadata = async (
  req: Request,
  res: Response,
  next: NextFunction,
  resDisabled?: boolean
): Promise<void> => {
  const rawId = resDisabled ? (res.locals.id as string) : (req.params.edumaterialid as string)
  const eduMaterialId: number = parseInt(rawId, 10)

  if (Number.isNaN(eduMaterialId)) {
    if (resDisabled) {
      log.error(
        `Invalid material id '${rawId}' (parsed to NaN) at ${req.method} ${req.originalUrl}`
      )
      return next(new StatusError(400, `Invalid material id: '${rawId}'`))
    }
    return next(new StatusError(404, `Material not found: '${rawId}'`))
  }
  // A malformed version date would fail inside Postgres as a 500; it is a bad URL, not a fault.
  const publishedAt = req.params.publishedat as string | undefined
  if (publishedAt !== undefined && Number.isNaN(Date.parse(publishedAt))) {
    return next(new StatusError(404, `Material version not found: '${publishedAt}'`))
  }

  db.tx({ mode }, async (t: any): Promise<any> => {
    const queries: any = []
    let query
    query =
      'SELECT id, createdat, publishedat, updatedat, archivedat, timerequired, agerangemin, agerangemax, ' +
      'licensecode, l.license, obsoleted, originalpublishedat, expires, suitsallearlychildhoodsubjects, ' +
      'suitsallpreprimarysubjects, suitsallbasicstudysubjects, suitsalluppersecondarysubjects, ' +
      'suitsallvocationaldegrees, suitsallselfmotivatedsubjects, suitsallbranches, ' +
      'suitsalluppersecondarysubjectsnew, ratingcontentaverage, ratingvisualaverage, viewcounter, ' +
      'downloadcounter ' +
      'FROM educationalmaterial AS m ' +
      'LEFT JOIN licensecode AS l ON l.code = m.licensecode ' +
      "WHERE id = $1 AND obsoleted != '1'"
    let response = await t.any(query, [eduMaterialId])
    const isPublished = !!(response[0] && response[0].publishedat)
    queries.push(response)

    query = 'SELECT * FROM materialname ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM materialdescription ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM educationalaudience ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM learningresourcetype ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM accessibilityfeature ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM accessibilityhazard ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM keyword ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM educationallevel ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM educationaluse ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM publisher ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM author ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM isbasedon ' + 'WHERE educationalmaterialid = $1'
    const isbasedon = await t.any(query, [eduMaterialId])
    response = await t.batch(
      isbasedon.map((q: any) =>
        t
          .any('SELECT * FROM isbasedonauthor WHERE isbasedonid = $1', [q.id])
          .then((authors: any) => {
            q.author = authors
            return q
          })
      )
    )
    queries.push(response)
    query = 'SELECT * FROM alignmentobject ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    // Get all materials from material table if not published else get from version table.
    if (!isPublished) {
      query =
        'SELECT m.id, m.materiallanguagekey AS language, link, m.priority, filepath, originalfilename, filesize, ' +
        'mimetype, filekey, filebucket, pdfkey, fp.s3_object_prefix AS preview_prefix, fp.entry_path AS preview_entry_path, fp.record_id IS NOT NULL AS preview_extracted' +
        ' FROM material AS m ' +
        'LEFT JOIN record AS r ON m.id = r.materialid ' +
        'LEFT JOIN file_preview AS fp ON fp.record_id = r.id AND fp.source_file_key = r.filekey AND fp.success ' +
        'WHERE m.educationalmaterialid = $1 AND m.obsoleted = 0 ' +
        'ORDER BY m.priority, m.id'
      response = await t.any(query, [eduMaterialId])
    } else {
      if (req.params.publishedat) {
        query =
          'SELECT m.id, m.materiallanguagekey AS language, link, version.priority, filepath, ' +
          'originalfilename, filesize, mimetype, filekey, filebucket, version.publishedat, pdfkey, ' +
          'fp.s3_object_prefix AS preview_prefix, fp.entry_path AS preview_entry_path, fp.record_id IS NOT NULL AS preview_extracted' +
          ' FROM (SELECT materialid, publishedat, priority FROM versioncomposition ' +
          'WHERE publishedat = $2) AS version ' +
          'LEFT JOIN material AS m ON m.id = version.materialid ' +
          'LEFT JOIN record AS r ON m.id = r.materialid ' +
          'LEFT JOIN file_preview AS fp ON fp.record_id = r.id AND fp.source_file_key = r.filekey AND fp.success ' +
          'WHERE m.educationalmaterialid = $1 AND m.obsoleted = 0 ' +
          'ORDER BY priority'
        response = await t.any(query, [eduMaterialId, req.params.publishedat])
      } else {
        query =
          'SELECT m.id, m.materiallanguagekey AS language, link, version.priority, filepath, ' +
          'originalfilename, filesize, mimetype, filekey, filebucket, version.publishedat, pdfkey, ' +
          'fp.s3_object_prefix AS preview_prefix, fp.entry_path AS preview_entry_path, fp.record_id IS NOT NULL AS preview_extracted' +
          ' FROM (SELECT materialid, publishedat, priority FROM versioncomposition WHERE publishedat = ' +
          '(SELECT MAX(publishedat) FROM versioncomposition WHERE educationalmaterialid = $1)) AS version ' +
          'LEFT JOIN material AS m ON m.id = version.materialid ' +
          'LEFT JOIN record AS r ON m.id = r.materialid ' +
          'LEFT JOIN file_preview AS fp ON fp.record_id = r.id AND fp.source_file_key = r.filekey AND fp.success ' +
          'WHERE m.educationalmaterialid = $1 AND m.obsoleted = 0 ' +
          'ORDER BY priority'
        response = await t.any(query, [eduMaterialId])
      }
    }
    queries.push(response)

    query =
      'SELECT dn.id, dn.displayname, dn.language, dn.materialid FROM material AS m ' +
      'RIGHT JOIN materialdisplayname AS dn ON m.id = dn.materialid ' +
      'WHERE m.educationalmaterialid = $1 AND m.obsoleted = 0'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query = 'SELECT * FROM educationalaudience ' + 'WHERE educationalmaterialid = $1'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)

    query =
      'SELECT * FROM thumbnail ' + 'WHERE educationalmaterialid = $1 AND obsoleted = 0 LIMIT 1'
    response = await t.oneOrNone(query, [eduMaterialId])
    queries.push(response)
    // get all attachments from attachment table if not published else get from version table
    if (!isPublished) {
      query =
        'SELECT attachment.id, filepath, originalfilename, filesize, mimetype, filekey, filebucket, ' +
        'defaultfile, kind, label, srclang, materialid FROM material ' +
        'INNER JOIN attachment ON material.id = attachment.materialid ' +
        'WHERE material.educationalmaterialid = $1 AND material.obsoleted = 0 AND attachment.obsoleted = 0'
      response = await t.any(query, [eduMaterialId])
    } else {
      if (req.params.publishedat) {
        query =
          'SELECT attachment.id, filepath, originalfilename, filesize, mimetype, filekey, ' +
          'filebucket, defaultfile, kind, label, srclang, materialid FROM attachmentversioncomposition AS v ' +
          'INNER JOIN attachment ON v.attachmentid = attachment.id ' +
          'WHERE versioneducationalmaterialid = $1 AND attachment.obsoleted = 0 AND versionpublishedat = $2'
        response = await t.any(query, [eduMaterialId, req.params.publishedat])
      } else {
        query =
          'SELECT attachment.id, filepath, originalfilename, filesize, mimetype, filekey, ' +
          'filebucket, defaultfile, kind, label, srclang, materialid FROM attachmentversioncomposition AS v ' +
          'INNER JOIN attachment ON v.attachmentid = attachment.id ' +
          'WHERE versioneducationalmaterialid = $1 AND attachment.obsoleted = 0 AND versionpublishedat = ' +
          '(SELECT MAX(publishedat) FROM versioncomposition WHERE educationalmaterialid = $1)'
        response = await t.any(query, [eduMaterialId, req.params.publishedat])
      }
    }
    queries.push(response)

    query =
      'SELECT DISTINCT publishedat ' +
      'FROM versioncomposition ' +
      'WHERE educationalmaterialid = $1 ' +
      'ORDER BY publishedat DESC'
    response = await t.any(query, [eduMaterialId])
    queries.push(response)
    if (req.params.publishedat) {
      query =
        'SELECT urn FROM educationalmaterialversion WHERE educationalmaterialid = $1 AND publishedat = $2'
      response = await t.oneOrNone(query, [eduMaterialId, req.params.publishedat])
      queries.push(response)
    } else {
      query =
        'SELECT urn ' +
        'FROM educationalmaterialversion ' +
        'WHERE educationalmaterialid = $1 AND publishedat = ' +
        '(SELECT MAX(publishedat) FROM educationalmaterialversion WHERE educationalmaterialid = $1)'
      response = await t.oneOrNone(query, [eduMaterialId])
      queries.push(response)
    }
    return t.batch(queries)
  })
    .then(async (data: any) => {
      const jsonObj: any = {}
      if (!data[0][0]) {
        return res.status(200).json(jsonObj)
      }
      const uid = req?.session?.passport?.user.uid || ''

      const owner = await isOwner(eduMaterialId, uid)
      // add displayname object to material object
      for (const element of data[14]) {
        const nameobj = {
          fi: '',
          sv: '',
          en: ''
        }
        for (const element2 of data[15]) {
          if (element2.materialid === element.id) {
            if (element2.language === 'fi') {
              nameobj.fi = element2.displayname
            } else if (element2.language === 'sv') {
              nameobj.sv = element2.displayname
            } else if (element2.language === 'en') {
              nameobj.en = element2.displayname
            }
          }
        }
        element.displayName = nameobj
      }
      jsonObj.id = data[0][0].id
      jsonObj.materials = data[14]
      for (const i in jsonObj.materials) {
        const preview = materialPreviewSchema.parse(jsonObj.materials[i])
        delete jsonObj.materials[i]['preview_prefix']
        delete jsonObj.materials[i]['preview_entry_path']
        delete jsonObj.materials[i]['preview_extracted']
        let ext = ''
        if (jsonObj.materials[i] && jsonObj.materials[i]['originalfilename']) {
          ext = jsonObj.materials[i]['originalfilename']
            .substring(
              jsonObj.materials[i]['originalfilename'].lastIndexOf('.'),
              jsonObj.materials[i]['originalfilename'].length
            )
            .toLowerCase()
        }
        if (ext === '.h5p') {
          if (preview.preview_prefix) {
            jsonObj.materials[i]['mimetype'] = 'application/h5p'
            jsonObj.materials[i]['filepath'] = new URL(
              `/${preview.preview_prefix}`,
              process.env.HTML_BASE_URL
            ).href.replace(/\/+$/, '')
            continue
          }
          // Without a successful extraction the package is download-only.
        } else if (
          jsonObj.materials[i] &&
          jsonObj.materials[i]['pdfkey'] &&
          isOfficeMimeType(jsonObj.materials[i]['mimetype'])
        ) {
          jsonObj.materials[i]['filepath'] =
            config.MEDIA_FILE_PROCESS.conversionToPdfApi + jsonObj.materials[i]['pdfkey']
        } else if (preview.preview_extracted) {
          // Extracted to S3 by filePreviewService. Without an entry the ZIP has no preview.
          if (preview.preview_prefix && preview.preview_entry_path) {
            jsonObj.materials[i]['mimetype'] = 'text/html'
            jsonObj.materials[i]['filepath'] = new URL(
              `/${preview.preview_prefix}${preview.preview_entry_path}`,
              process.env.HTML_BASE_URL
            ).href
          }
        }
      }
      jsonObj.owner = owner
      jsonObj.ownerName = await getOwnerName(String(eduMaterialId))
      jsonObj.name = data[1]
      jsonObj.createdAt = data[0][0].createdat
      jsonObj.updatedAt = data[0][0].updatedat
      jsonObj.publishedAt = data[0][0].publishedat
      jsonObj.archivedAt = data[0][0].archivedat
      jsonObj.suitsAllEarlyChildhoodSubjects = data[0][0].suitsallearlychildhoodsubjects
      jsonObj.suitsAllPrePrimarySubjects = data[0][0].suitsallpreprimarysubjects
      jsonObj.suitsAllBasicStudySubjects = data[0][0].suitsallbasicstudysubjects
      jsonObj.suitsAllUpperSecondarySubjects = data[0][0].suitsalluppersecondarysubjects
      jsonObj.suitsAllVocationalDegrees = data[0][0].suitsallvocationaldegrees
      jsonObj.suitsAllSelfMotivatedSubjects = data[0][0].suitsallselfmotivatedsubjects
      jsonObj.suitsAllBranches = data[0][0].suitsallbranches
      jsonObj.suitsAllUpperSecondarySubjectsNew = data[0][0].suitsalluppersecondarysubjectsnew
      jsonObj.ratingContentAverage = data[0][0].ratingcontentaverage
      jsonObj.ratingVisualAverage = data[0][0].ratingvisualaverage
      jsonObj.viewCounter = data[0][0].viewcounter
      jsonObj.downloadCounter = data[0][0].downloadcounter
      jsonObj.author = data[11]
      jsonObj.publisher = data[10]
      jsonObj.description = data[2]
      jsonObj.keywords = data[7]
      jsonObj.learningResourceTypes = data[4]
      jsonObj.timeRequired = data[0][0].timerequired
      const typicalAgeRange: any = {}
      typicalAgeRange.typicalAgeRangeMin = data[0][0].agerangemin
      typicalAgeRange.typicalAgeRangeMax = data[0][0].agerangemax
      jsonObj.expires = data[0][0].expires
      jsonObj.typicalAgeRange = typicalAgeRange
      jsonObj.educationalAlignment = data[13]
      jsonObj.educationalLevels = data[8]
      jsonObj.educationalUses = data[9]
      jsonObj.accessibilityFeatures = data[5]
      jsonObj.accessibilityHazards = data[6]
      const license: any = {}
      license.value = data[0][0].license
      license.key = data[0][0].licensecode
      jsonObj.license = license
      jsonObj.isBasedOn = data[12]
      jsonObj.educationalRoles = data[16]
      jsonObj.thumbnail = data[17]
      if (jsonObj.thumbnail) {
        jsonObj.thumbnail.filepath = await aoeThumbnailDownloadUrl(jsonObj.thumbnail.filekey)
      }
      jsonObj.attachments = data[18]
      jsonObj.versions = data[19]
      jsonObj.hasDownloadableFiles = jsonObj.materials
        ? hasDownloadableFiles(jsonObj.materials)
        : false
      jsonObj.urn = data[20] ? data[20].urn : data[20]
      !resDisabled && res.status(200).json(jsonObj)

      // Pass response (metadata) to the next function in the request chain.
      res.locals = jsonObj

      if (
        !resDisabled &&
        (!req.isAuthenticated() || !(await hasAccesstoPublication(jsonObj.id, req)))
      ) {
        updateViewCounter(jsonObj.id).catch((error) => {
          log.error('View counter update failed', error)
        })
      }
      next()
    })
    .catch((err: unknown) => {
      next(
        err instanceof StatusError ? err : new StatusError(500, 'Issue getting material data', err)
      )
    })
}

export async function getUserMaterial(req: Request, res: Response, next: NextFunction) {
  try {
    db.task(async (t: any) => {
      const params: any = []
      let query
      query =
        "SELECT id, publishedat, expires, viewcounter, downloadcounter FROM educationalmaterial WHERE usersusername = $1 and obsoleted != '1';"
      params.push(req.session.passport.user.uid)
      return t
        .map(query, params, async (q: any) => {
          query = 'select * from materialname where educationalmaterialid = $1;'
          let response = await t.any(query, [q.id])
          q.name = response
          query = 'select * from materialdescription where educationalmaterialid = $1;'
          response = await t.any(query, [q.id])
          q.description = response
          query = 'select * from learningresourcetype where educationalmaterialid = $1;'
          response = await t.any(query, [q.id])
          q.learningResourceTypes = response
          query = 'select * from keyword where educationalmaterialid = $1;'
          response = await t.any(query, [q.id])
          q.keywords = response
          query = 'select * from author where educationalmaterialid = $1;'
          response = await t.any(query, [q.id])
          q.authors = response
          query =
            'Select filekey as thumbnail from thumbnail where educationalmaterialid = $1 and obsoleted = 0;'
          response = await t.oneOrNone(query, [q.id])
          if (response) {
            response.thumbnail = await aoeThumbnailDownloadUrl(response.thumbnail)
          }
          q.thumbnail = response
          query = 'select * from educationallevel where educationalmaterialid = $1;'
          response = await t.any(query, [q.id])
          q.educationalLevels = response
          query =
            'select licensecode as key, license as value from educationalmaterial as m left join licensecode as l on m.licensecode = l.code WHERE m.id = $1;'
          const responseObj = await t.oneOrNone(query, [q.id])
          q.license = responseObj
          return q
        })
        .then(t.batch)
        .catch((error: any) => {
          log.error(error)
          return error
        })
    }).then((data: any) => {
      res.status(200).json(data)
    })
  } catch (err) {
    next(new StatusError(500, 'Issue getting users material', err))
  }
}

export async function getRecentMaterial(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await db.task(async (t: any) => {
      // Fetch the initial list of educational materials
      const materials = await t.any(
        "SELECT id FROM educationalmaterial WHERE obsoleted = '0' AND publishedat IS NOT NULL AND (expires IS NULL OR expires > now()) ORDER BY updatedAt DESC LIMIT 6;"
      )

      // Process each material to fetch additional details
      for (const material of materials) {
        // Fetch material names
        material.name = await t.any(
          'SELECT * FROM materialname WHERE educationalmaterialid = $1;',
          [material.id]
        )

        // Fetch material descriptions
        material.description = await t.any(
          'SELECT * FROM materialdescription WHERE educationalmaterialid = $1;',
          [material.id]
        )

        // Fetch learning resource types
        material.learningResourceTypes = await t.any(
          'SELECT * FROM learningresourcetype WHERE educationalmaterialid = $1;',
          [material.id]
        )

        // Fetch keywords
        material.keywords = await t.any('SELECT * FROM keyword WHERE educationalmaterialid = $1;', [
          material.id
        ])

        // Fetch authors
        material.authors = await t.any('SELECT * FROM author WHERE educationalmaterialid = $1;', [
          material.id
        ])

        // Fetch thumbnail
        const thumbnailResponse = await t.oneOrNone(
          'SELECT filekey AS thumbnail FROM thumbnail WHERE educationalmaterialid = $1 AND obsoleted = 0;',
          [material.id]
        )
        if (thumbnailResponse) {
          thumbnailResponse.thumbnail = await aoeThumbnailDownloadUrl(thumbnailResponse.thumbnail)
        }
        material.thumbnail = thumbnailResponse

        // Fetch educational levels
        material.educationalLevels = await t.any(
          'SELECT * FROM educationallevel WHERE educationalmaterialid = $1;',
          [material.id]
        )

        // Fetch license information
        material.license = await t.oneOrNone(
          'SELECT licensecode AS key, license AS value FROM educationalmaterial AS m LEFT JOIN licensecode AS l ON m.licensecode = l.code WHERE m.id = $1;',
          [material.id]
        )
      }

      return materials
    })

    res.status(200).json(data)
  } catch (err) {
    next(new StatusError(500, 'Issue getting recent materials', err))
  }
}

export async function setEducationalMaterialObsoleted(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const parsedId = idParamSchema.safeParse(req.params.edumaterialid)
  if (!parsedId.success) {
    next(new StatusError(400, 'Invalid edumaterialid req param'))
    return
  }
  const emid = parsedId.data
  try {
    await db.tx(async (t) => {
      await t.none(
        "UPDATE educationalmaterial SET obsoleted = '1', updatedat = NOW() WHERE id = $1",
        [emid]
      )
      await t.none(
        `UPDATE attachment SET obsoleted = '1'
         WHERE materialid IN (SELECT id FROM material WHERE educationalmaterialid = $1)`,
        [emid]
      )
      await t.none("UPDATE material SET obsoleted = '1' WHERE educationalmaterialid = $1", [emid])
    })
    res.status(204).send()
    updateEsDocument().catch((err: Error) => {
      log.error(err)
    })
  } catch (err) {
    next(new StatusError(500, 'Issue deleting material', err))
  }
}

export const setMaterialObsoleted = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const parsedId = idParamSchema.safeParse(req.params.materialid)
  if (!parsedId.success) {
    next(new StatusError(400, 'Invalid materialid req param'))
    return
  }
  const materialid = parsedId.data
  try {
    await db.tx(async (t) => {
      await t.none("UPDATE material SET obsoleted = '1' WHERE id = $1", [materialid])
      await t.none("UPDATE attachment SET obsoleted = '1' WHERE materialid = $1", [materialid])
      await t.none(
        `UPDATE educationalmaterial SET updatedat = NOW()
         WHERE id = (SELECT educationalmaterialid FROM material WHERE id = $1)`,
        [materialid]
      )
    })
    res.status(200).json({ obsoleted: materialid })
    updateEsDocument().catch((err: Error): void => {
      log.error('Search index update failed', err)
    })
  } catch (err) {
    next(new StatusError(500, `Setting the material as obsoleted failed`, err))
  }
}

export const setAttachmentObsoleted = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const parsedId = idParamSchema.safeParse(req.params.attachmentid)
  if (!parsedId.success) {
    next(new StatusError(400, 'Invalid attachmentid req param'))
    return
  }
  const attachmentid = parsedId.data
  try {
    await db.tx(async (t) => {
      await t.none("UPDATE attachment SET obsoleted = '1' WHERE id = $1", [attachmentid])
      await t.none(
        `UPDATE educationalmaterial SET updatedat = NOW()
         WHERE id = (
           SELECT m.educationalmaterialid FROM material m
           JOIN attachment a ON a.materialid = m.id
           WHERE a.id = $1
         )`,
        [attachmentid]
      )
    })
    res.status(200).json({ status: 'deleted' })
    updateEsDocument().catch((err: Error) => {
      log.error('Search index update failed after setting an attachment file obsoleted', err)
    })
  } catch (err) {
    next(new StatusError(500, `Setting an attachment file obsoleted failed`, err))
  }
}

const materialPreviewSchema = z.object({
  preview_prefix: z.string().nullable(),
  preview_entry_path: z.string().nullable(),
  preview_extracted: z.boolean()
})

const versionSchema = z.object({ publishedat: z.string() })

const replaceRows = async (
  t: ITask<pg.IClient> & pg.IClient,
  table: string,
  keyColumn: string,
  valueColumn: string,
  emid: string,
  items: Array<{ key: string; value: string }>
): Promise<void> => {
  await t.none('DELETE FROM $1:name WHERE educationalmaterialid = $2', [table, emid])
  for (const item of items) {
    await t.none(
      'INSERT INTO $1:name ($2:name, $3:name, educationalmaterialid) VALUES ($4, $5, $6) ON CONFLICT DO NOTHING',
      [table, keyColumn, valueColumn, item.key, item.value, emid]
    )
  }
}

export const updateMaterial = async (
  metadata: EducationalMaterialMetadata,
  emid: string
): Promise<{ publishedat: string } | undefined> => {
  return await db.tx(async (t) => {
    if (metadata.name) {
      await insertEducationalMaterialName(t, emid, metadata.name)
    }
    if (metadata.description) {
      await upsertMaterialDescription(t, emid, metadata.description)
    }

    await t.none(
      `
        UPDATE educationalmaterial
        SET (expires, UpdatedAt, timeRequired, agerangeMin, agerangeMax, licensecode, suitsAllEarlyChildhoodSubjects,
          suitsAllPrePrimarySubjects, suitsAllBasicStudySubjects, suitsAllUpperSecondarySubjects,
          suitsAllVocationalDegrees, suitsAllSelfMotivatedSubjects, suitsAllBranches, suitsAllUpperSecondarySubjectsNew) =
          ($1, now(), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        WHERE id = $14
      `,
      [
        metadata.expires,
        metadata.timeRequired || '',
        metadata.typicalAgeRange?.typicalAgeRangeMin,
        metadata.typicalAgeRange?.typicalAgeRangeMax,
        metadata.license,
        metadata.suitsAllEarlyChildhoodSubjects,
        metadata.suitsAllPrePrimarySubjects,
        metadata.suitsAllBasicStudySubjects,
        metadata.suitsAllUpperSecondarySubjects,
        metadata.suitsAllVocationalDegrees,
        metadata.suitsAllSelfMotivatedSubjects,
        metadata.suitsAllBranches,
        metadata.suitsAllUpperSecondarySubjectsNew,
        emid
      ]
    )

    await replaceRows(
      t,
      'educationalaudience',
      'educationalrolekey',
      'educationalrole',
      emid,
      metadata.educationalRoles
    )
    await replaceRows(
      t,
      'educationaluse',
      'educationalusekey',
      'value',
      emid,
      metadata.educationalUses
    )
    await replaceRows(
      t,
      'learningresourcetype',
      'learningresourcetypekey',
      'value',
      emid,
      metadata.learningResourceTypes
    )
    await replaceRows(t, 'keyword', 'keywordkey', 'value', emid, metadata.keywords)
    await replaceRows(t, 'publisher', 'publisherkey', 'name', emid, metadata.publisher)
    await replaceRows(
      t,
      'accessibilityfeature',
      'accessibilityfeaturekey',
      'value',
      emid,
      metadata.accessibilityFeatures
    )
    await replaceRows(
      t,
      'accessibilityhazard',
      'accessibilityhazardkey',
      'value',
      emid,
      metadata.accessibilityHazards
    )
    await replaceRows(
      t,
      'educationallevel',
      'educationallevelkey',
      'value',
      emid,
      metadata.educationalLevels
    )

    await t.none(
      'DELETE FROM isbasedonauthor WHERE isbasedonid IN (SELECT id FROM isbasedon WHERE educationalmaterialid = $1)',
      [emid]
    )
    await t.none('DELETE FROM isbasedon WHERE educationalmaterialid = $1', [emid])
    for (const external of metadata.isBasedOn?.externals ?? []) {
      const inserted = await t.one(
        'INSERT INTO isbasedon (materialname, url, educationalmaterialid) VALUES ($1, $2, $3) ON CONFLICT (materialname, educationalmaterialid) DO UPDATE SET url = $2 RETURNING id',
        [external.name, external.url, emid]
      )
      await t.none(
        'INSERT INTO isbasedonauthor (authorname, isbasedonid) SELECT unnest($1::text[]), $2',
        [external.author, inserted.id]
      )
    }

    await t.none('DELETE FROM alignmentobject WHERE educationalmaterialid = $1', [emid])
    for (const element of metadata.alignmentObjects ?? []) {
      await t.none(
        'INSERT INTO alignmentobject (alignmenttype, targetname, source, educationalmaterialid, objectkey, educationalframework, targeturl) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT ON CONSTRAINT constraint_alignmentobject DO NOTHING',
        [
          element.alignmentType,
          element.targetName,
          element.source,
          emid,
          element.key,
          element.educationalFramework || '',
          element.targetUrl
        ]
      )
    }

    await t.none('DELETE FROM author WHERE educationalmaterialid = $1', [emid])
    for (const element of metadata.authors ?? []) {
      await t.none(
        'INSERT INTO author (authorname, organization, educationalmaterialid, organizationkey) VALUES ($1, $2, $3, $4)',
        [
          element.author || '',
          element.organization?.value ?? '',
          emid,
          element.organization?.key ?? ''
        ]
      )
    }

    for (const element of metadata.fileDetails ?? []) {
      await insertDataToDisplayName(t, emid, element.id, element)
      await t.none(
        'UPDATE material SET materiallanguagekey = $1 WHERE id = $2 AND educationalmaterialid = $3',
        [element.language, element.id, emid]
      )
      if (element.link) {
        await t.none('UPDATE material SET link = $1 WHERE id = $2 AND educationalmaterialid = $3', [
          element.link,
          element.id,
          emid
        ])
      }
    }

    for (const element of metadata.attachmentDetails ?? []) {
      await t.none(
        'UPDATE attachment SET kind = $1, defaultfile = $2, label = $3, srclang = $4 WHERE id = $5 AND materialid IN (SELECT id FROM material WHERE educationalmaterialid = $6)',
        [element.kind, element.default, element.label, element.lang, element.id, emid]
      )
    }

    if (!metadata.materials) {
      return undefined
    }

    if (!metadata.isVersioned) {
      for (const element of metadata.materials) {
        await t.none(
          'UPDATE versioncomposition SET priority = $3 WHERE educationalmaterialid = $1 AND materialid = $2 AND publishedat = (SELECT max(publishedat) FROM versioncomposition WHERE educationalmaterialid = $1)',
          [emid, element.materialId, element.priority]
        )
      }
      return undefined
    }

    await t.none(
      'UPDATE educationalmaterial SET publishedat = now() WHERE id = $1 AND publishedat IS NULL',
      [emid]
    )
    const version = versionSchema.parse(
      await t.one(
        'INSERT INTO educationalmaterialversion (educationalmaterialid, publishedat) VALUES ($1, now()::timestamp(3)) RETURNING publishedat',
        [emid]
      )
    )
    for (const element of metadata.materials) {
      await t.none(
        'INSERT INTO versioncomposition (educationalmaterialid, materialid, publishedat, priority) SELECT $1, $2, now()::timestamp(3), $3 WHERE EXISTS (SELECT 1 FROM material WHERE id = $2 AND educationalmaterialid = $1)',
        [emid, element.materialId, element.priority]
      )
      await t.none(
        'INSERT INTO attachmentversioncomposition (versioneducationalmaterialid, versionmaterialid, versionpublishedat, attachmentid) SELECT $1, $2, now()::timestamp(3), id FROM attachment WHERE materialid = $2 AND id = ANY($3::bigint[])',
        [emid, element.materialId, element.attachments ?? []]
      )
    }
    return version
  })
}

export const updateEduMaterialVersionURN = async (
  id: string,
  publishedat: string,
  urn: string
): Promise<void> => {
  try {
    await db.none(
      `
      UPDATE educationalmaterialversion
      SET urn = $3
      WHERE educationalmaterialid = $1 AND publishedat = $2
    `,
      [id, publishedat, urn]
    )
  } catch (error) {
    log.error(`Failed to update educational material version URN`, error)
    throw error
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const query =
      'UPDATE users SET (firstname, lastname, preferredlanguage, preferredtargetname, ' +
      'preferredalignmenttype) = ($1, $2, $3, $4, $5) ' +
      'WHERE username = $6'
    const data = await db.any(query, [
      req.body.firstname,
      req.body.lastname,
      req.body.preferredlanguage,
      req.body.preferredtargetname,
      req.body.preferredalignmenttype,
      req.session.passport.user.uid
    ])
    res.status(200).json('user updated')
  } catch (err) {
    next(new StatusError(500, 'Issue updating user', err))
  }
}

export async function updateTermsOfUsage(req: Request, res: Response, next: NextFunction) {
  try {
    const query = "UPDATE users SET termsofusage = '1' WHERE username = $1"
    const data = await db.any(query, [req.session.passport.user.uid])
    res.status(200).json('terms of usage updated')
  } catch (err) {
    next(new StatusError(500, 'Update failed', err))
  }
}

export async function getUser(req: Request, res: Response, next: NextFunction) {
  try {
    const query = 'SELECT * FROM users WHERE username = $1'
    const data = await db.any(query, [req.session.passport.user.uid])
    res.status(200).json(data)
  } catch (err) {
    next(new StatusError(500, 'Issue processing get user request', err))
  }
}

async function isOwner(educationalmaterialid: number, uid: string) {
  const result = await db.oneOrNone(
    'SELECT usersusername from educationalmaterial WHERE id = $1',
    educationalmaterialid
  )
  if (!result) {
    return false
  }
  return uid === result.usersusername
}
