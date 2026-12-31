import type { NextApiRequest, NextApiResponse } from 'next'
import * as fs from 'fs'
import path from 'path'
import https from 'https'
import axios from 'axios'
import logger from '../../../../logger'
import withMiddleware from '../../../lib/api/api-middleware-helper'
import IZGHubStatusHistoryEndpoint from '../../../lib/IZGHubStatusHistoryEndpoint'
import { resolveDestinationFromPath } from '../../../lib/api/destinationPathParams'
/**
 * @swagger
 * /api/statushistory/{id}:
 *   get:
 *     summary: Get status of destination by ID.
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the destination.
 *     responses:
 *       200:
 *         description: OK.
 */
const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    throw new Error(
      `The HTTP ${req.method} method is not supported at this route.`
    )
  }
  // IGDD-4120: the destination ID becomes part of the Hub URL, so it is
  // validated (400) and must name a stored destination (404) before any call.
  const resolved = await resolveDestinationFromPath(
    req,
    res,
    'statushistory/[...slug]'
  )
  if (!resolved) return
  const { destId, destTypeId } = resolved

  const IZG_STATUS_ENDPOINT_URL = process.env.IZG_STATUS_ENDPOINT_URL || ''
  const IZG_ENDPOINT_CRT_PATH = process.env.IZG_ENDPOINT_CRT_PATH || undefined
  const IZG_ENDPOINT_KEY_PATH = process.env.IZG_ENDPOINT_KEY_PATH || undefined
  const IZG_ENDPOINT_PASSCODE = process.env.IZG_ENDPOINT_PASSCODE || undefined
  const httpsAgentOptions = {
    cert: fs.readFileSync(
      path.resolve(/*turbopackIgnore: true*/ IZG_ENDPOINT_CRT_PATH),
      'utf-8'
    ),
    key: fs.readFileSync(
      path.resolve(/*turbopackIgnore: true*/ IZG_ENDPOINT_KEY_PATH),
      'utf-8'
    ),
    passphrase: IZG_ENDPOINT_PASSCODE,
    rejectUnauthorized: false,
    keepAlive: true,
  }
  const historyCount =
    parseInt(process.env.IZG_MAX_STATUS_HISTORY_RETURNED) || 4
  const configuredHubURLs = new IZGHubStatusHistoryEndpoint(
    IZG_STATUS_ENDPOINT_URL
  )

  const fetchEndpointStatus = async (destId, count) => {
    const configuredEndpoint = configuredHubURLs.getIZGHubURL(destTypeId)
    const endpoint = `${configuredEndpoint}/${encodeURIComponent(destId)}`
    const responseData = await axios
      .get(endpoint, {
        httpsAgent: new https.Agent(httpsAgentOptions),
        timeout: 30000,
        params: { count: count },
      })
      .then((response) => {
        return response.data
      })
      .catch((error) => {
        logger.error('Failed to fetch endpoint status', {
          endpoint,
          destinationId: destId,
          destinationType: destTypeId,
          errorMessage: error.message,
          errorType: error.name,
          statusCode: axios.isAxiosError(error)
            ? error.response?.status
            : undefined,
          responseData: axios.isAxiosError(error)
            ? error.response?.data
            : undefined,
          stack: error.stack,
          operation: 'fetchEndpointStatus',
        })
      })
    return responseData
  }

  const result = await fetchEndpointStatus(destId, historyCount)
  res.json(result)
}

export default withMiddleware('statushistory/[...slug]')(handler)
