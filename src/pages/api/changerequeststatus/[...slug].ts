import type { NextApiRequest, NextApiResponse } from 'next'
import _ from 'lodash'
import getChangeRequestStatus from '../../../lib/getChangeRequestStatus'
import withMiddleware, {
  destIdFromSlug,
} from '../../../lib/api/api-middleware-helper'
import DbClientFactory from '../../../lib/db/DbClientFactory'

/**
 * @swagger
 * /api/changerequeststatus/{destTypeId}/{destId}:
 *   get:
 *     summary: Get the Jira status of the destination's submitted change request.
 *     parameters:
 *       - name: destTypeId
 *         in: path
 *         required: true
 *         schema:
 *           type: number
 *         description: The ID of the destination type.
 *       - name: destId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the destination.
 *     responses:
 *       200:
 *         description: The status name of the change request's Jira ticket.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *       403:
 *         description: No access to change requests for this destination.
 *       404:
 *         description: The destination has no submitted change request.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    throw new Error(
      `The HTTP ${req.method} method is not supported at this route.`
    )
  }
  const { slug } = req.query
  const destTypeId = _.toNumber(slug?.[0])
  const destId = slug?.[1]
  // The ticket is the one stored on this destination's change request, never
  // one the caller names: the Jira lookup runs with the console's own Jira
  // credentials, and the gate below has checked the caller for this
  // destination only.
  const dbClient = await DbClientFactory.getDbClient()
  const changeRequest =
    await dbClient.fetchDestinationChangeRequestByDestIdAndDestType(
      destId,
      destTypeId
    )
  if (!changeRequest?.jiraId) {
    return res.status(404).json({ error: 'No submitted change request' })
  }
  const ticket = await getChangeRequestStatus(changeRequest.jiraId)
  // Only the status name: the rest of the Jira response (its key and links)
  // is for roles holding changerequest.canViewJiraTicket.
  res.json({ status: ticket?.fields?.status?.name ?? null })
}

// Anyone who may view the destination's change request may see its status.
// Capability and reach are decided together for the destination in the path.
export default withMiddleware({
  capability: { page: 'changerequest', capability: 'canViewDetails' },
  scope: destIdFromSlug,
})(handler)
