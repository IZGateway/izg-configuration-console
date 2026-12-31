import type { NextApiRequest, NextApiResponse } from 'next'
import withMiddleware from '../../../../lib/api/api-middleware-helper'
import DbClientFactory from '../../../../lib/db/DbClientFactory'
import { resolveDestinationFromPath } from '../../../../lib/api/destinationPathParams'

/**
 * @swagger
 * /api/maintenance/update/{destTypeId}/{destId}:
 *   post:
 *     summary: Update maintenance start date, end date, reason for connection maintenance
 *     parameters:
 *       - name: destTypeId
 *         in: path
 *         required: true
 *         schema:
 *           type: number
 *         description: The ID of destination type
 *       - name: destId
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
  if (req.method !== 'POST') {
    throw new Error(
      `The HTTP ${req.method} method is not supported at this route.`
    )
  }
  // IGDD-4120: the path parameters form the DynamoDB key. They are validated
  // (400), and the destination must exist (404), because an UpdateCommand on
  // an absent key would create a new Destination item.
  const resolved = await resolveDestinationFromPath(
    req,
    res,
    'maintenance/update/[...slug]'
  )
  if (!resolved) return
  const { destId, destTypeId } = resolved
  const maintData = req.body
  const dbClient = await DbClientFactory.getDbClient()
  let result: boolean
  try {
    result = await dbClient.updateDestination(
      {
        destId: destId,
        destinationType: {
          typeId: destTypeId,
        },
        destUri: undefined,
        username: undefined,
        MSH3: undefined,
        MSH4: undefined,
        MSH5: undefined,
        RXA11: undefined,
        facilityId: undefined,
        MSH6: undefined,
        MSH11: undefined,
        MSH22: undefined,
        maintReason: maintData.message,
        maintEnd: maintData.reinstatementDateTime
          ? maintData.reinstatementDateTime
          : null,
        maintStart: maintData.startDateTime ? maintData.startDateTime : null,
        createdBy: undefined,
        createdOn: undefined,
        updatedBy: undefined,
        updatedOn: undefined,
      },
      // Second layer: the destination could be deleted between the check
      // above and this write.
      { mustExist: true }
    )
  } catch (error) {
    if (error?.name === 'ConditionalCheckFailedException') {
      return res.status(404).json({ error: 'Destination not found.' })
    }
    throw error
  }
  res.json(result)
}
export default withMiddleware('maintenance/update/[...slug]')(handler)
