import type { NextApiRequest, NextApiResponse } from 'next'
import { authOptions } from '../../auth/[...nextauth]'
import { getServerSession } from 'next-auth'
import withMiddleware from '../../../../lib/api/api-middleware-helper'
import _ from 'lodash'
import { Destination } from '../../../../lib/type/Destination'
import { DestinationChangeRequest } from '../../../../lib/type/DestinationChangeRequest'
import logger from '../../../../../logger'
import DbClientFactory from '../../../../lib/db/DbClientFactory'
import { refreshHubForEnvironment } from '../../../../lib/utils/izghubdbrefresh'
import { readChangeRequestStatus } from '../../../../lib/getChangeRequestStatus'
import { approvedStatusName } from '../../../../lib/changeRequestApproval'
import {
  deployRequestFacts,
  logDeployRefused,
  logDeployUnconfirmed,
} from '../../../../lib/security/deployRefusalAudit'
import { assertSafeDestinationUri } from '../../../../lib/security/assertSafeDestinationUri'
import { UnsafeDestinationUriError } from '../../../../lib/security/destinationUriGuard'
/**
 * @swagger
 * /api/changerequest/deploy/{id}:
 *   post:
 *     summary: Deploy an approved change request.
 *     description: >-
 *       Deploys the change request only if it has a Jira ticket that Jira
 *       reports in the approved status. The status is read from Jira on every
 *       call. Any other method is answered 405.
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the change request to deploy.
 *     responses:
 *       200:
 *         description: Destination successfully updated.
 *         content:
 *           application/json:
 *       403:
 *         description: Refused. The change request has no Jira ticket, or the ticket is not approved, or Jira has no such ticket.
 *       400:
 *         description: Refused. The destination URL is not permitted; nothing was changed.
 *       404:
 *         description: No change request has this ID.
 *       405:
 *         description: Method not allowed. Deploy is POST only.
 *       503:
 *         description: Approval could not be confirmed because Jira could not be read. Nothing was changed.
 */
const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const { slug } = req.query
  const changeRequestId = _.toNumber(slug[0])
  const errorMessages = []
  const dbClient = await DbClientFactory.getDbClient()

  const session = await getServerSession(req, res, authOptions)
  // Authorization is declared at the wrapper below (changerequest.canDeployChange),
  // not decided here. It used to be an inline check with no else, so a
  // caller who failed it got no response at all and the request stalled. A
  // declaration cannot have that shape: the wrapper answers 403 before the
  // handler runs.
  let changeRequestPassword = null
  let currentPassword = null
  const changeRequest: DestinationChangeRequest =
    await dbClient.fetchDestinationChangeRequestById(changeRequestId)

  // Deploy only a change request whose Jira ticket Jira says is approved
  // (IGDD-4081). Every refusal returns before anything below runs, so a refused
  // deploy changes nothing: no destination update, audit record, change request
  // deletion, or hub refresh.
  const requestFacts = deployRequestFacts(req, session?.user?.name)
  const eventFacts = (jiraStatus: string | null) => ({
    changeRequestId: Number.isFinite(changeRequestId) ? changeRequestId : null,
    jiraId: changeRequest?.jiraId || null,
    jiraStatus,
    destId: changeRequest?.destId ?? null,
    destinationType: changeRequest?.destType?.type ?? null,
    ...requestFacts,
  })
  if (!changeRequest) {
    logDeployRefused('change_request_not_found', eventFacts(null))
    return res.status(404).json({
      error: 'change_request_not_found',
      message: `Change request ${changeRequestId} was not found`,
    })
  }
  if (!changeRequest.jiraId) {
    logDeployRefused('no_ticket', eventFacts(null))
    return res.status(403).json({
      error: 'no_ticket',
      message:
        'This change request has no Jira ticket, so it cannot be deployed.',
    })
  }
  const approval = await readChangeRequestStatus(changeRequest.jiraId)
  if (approval.kind === 'not_found') {
    logDeployRefused('ticket_not_found', eventFacts(null))
    return res.status(403).json({
      error: 'ticket_not_found',
      message: 'The Jira ticket for this change request was not found.',
    })
  }
  if (approval.kind === 'unconfirmable') {
    logDeployUnconfirmed(approval.reason, eventFacts(null))
    return res.status(503).json({
      error: 'approval_unconfirmable',
      message:
        'Approval could not be confirmed because Jira could not be read. Nothing was changed.',
    })
  }
  const jiraStatus = approval.statusName
  if (jiraStatus !== approvedStatusName()) {
    logDeployRefused('not_approved', eventFacts(jiraStatus))
    return res.status(403).json({
      error: 'not_approved',
      message: 'The Jira ticket for this change request is not approved.',
    })
  }

  // Fetch current destination from database to get complete record
  const currentDestination: Destination | null =
    await dbClient.fetchDestination(
      changeRequest.destId,
      changeRequest.destType.typeId
    )

  // Re-check the URL that is about to go live (IGDD-4087). A change request
  // stored before the allowlist existed, or a draft saved with a refused URL,
  // can carry a host the rules do not permit. An unchanged URL is not
  // re-checked, as at submission, so an edit to a destination whose URL
  // predates the rules is not blocked.
  const requestedDestUri = changeRequest.requested?.destUri
  if (requestedDestUri && requestedDestUri !== currentDestination?.destUri) {
    try {
      await assertSafeDestinationUri(
        requestedDestUri,
        changeRequest.destType.typeId,
        {
          destId: changeRequest.destId,
          userId: session?.user?.email,
          operation: 'deploy',
        }
      )
    } catch (error) {
      if (!(error instanceof UnsafeDestinationUriError)) {
        throw error
      }
      logDeployRefused('destination_not_permitted', eventFacts(jiraStatus))
      return res.status(400).json({
        error: 'destination_not_permitted',
        message: error.message,
      })
    }
  }

  if (changeRequest.isPasswordDifferent) {
    changeRequestPassword = await dbClient.fetchChangeRequestPassword(
      changeRequestId
    )
    currentPassword = await dbClient.fetchDestinationPassword(
      changeRequest.destId,
      changeRequest.destType.typeId
    )
    // Only the new password is required. The current one is kept for the
    // deployment audit, and a destination that has no password yet is a
    // valid target for its first one; requiring it blocked that deploy.
    if (currentPassword) {
      changeRequest.current.password = currentPassword
    }
    if (changeRequestPassword) {
      changeRequest.requested.password = changeRequestPassword
    } else {
      // Logged because this used to fail silently, leaving nothing in the
      // console log to diagnose from (IGDD-3742).
      logger.error(
        'Change request is a password change but has no stored password',
        {
          changeRequestId,
          jiraId: changeRequest.jiraId,
          destId: changeRequest.destId,
          destinationType: changeRequest.destType.type,
          operation: 'deploy_change_request',
        }
      )
      // `return`, not just a 500. Without it execution fell through and
      // deployed anyway: `updatedDestination.password` took the null
      // `changeRequestPassword`, `updateDestination` wiped the stored
      // credential, `deleteDestinationChangeRequest` removed the source row,
      // and the success reply then threw ERR_HTTP_HEADERS_SENT on an
      // already-answered request. Pre-existing — byte-identical on develop —
      // but this handler is rewritten here precisely because it used to
      // resolve without responding, and leaving a second fall-through one
      // line below that note is not defensible. Raised by review on PR #700.
      return res
        .status(500)
        .json(`Change request id ${changeRequestId} password not found`)
    }
  }

  const updatedDestination: Destination = {
    destId: changeRequest.destId,
    destUri: changeRequest.requested.destUri,
    destVersion: currentDestination?.destVersion ?? undefined,
    username: changeRequest.requested.username,
    MSH6: changeRequest.requested.MSH6 ?? undefined,
    MSH11: changeRequest.requested.MSH11 ?? undefined,
    MSH22: changeRequest.requested.MSH22 ?? undefined,
    MSH3: changeRequest.requested.MSH3 ?? undefined,
    MSH4: changeRequest.requested.MSH4 ?? undefined,
    MSH5: changeRequest.requested.MSH5 ?? undefined,
    RXA11: changeRequest.requested.RXA11 ?? undefined,
    facilityId: changeRequest.requested.facilityId ?? undefined,
    passExpiry: currentDestination?.passExpiry ?? undefined,
    maintReason: currentDestination?.maintReason ?? undefined,
    maintStart: currentDestination?.maintStart ?? undefined,
    maintEnd: currentDestination?.maintEnd ?? undefined,
    createdBy: currentDestination?.createdBy ?? undefined,
    createdOn: currentDestination?.createdOn ?? undefined,
    updatedBy: currentDestination?.updatedBy ?? undefined,
    updatedOn: currentDestination?.updatedOn ?? undefined,
    jurisdiction: {
      jurisdictionId: changeRequest.jurisdiction.jurisdictionId,
      name: currentDestination?.jurisdiction?.name ?? undefined,
      description: currentDestination?.jurisdiction?.description ?? undefined,
      createdBy: currentDestination?.jurisdiction?.createdBy ?? undefined,
      createdOn: currentDestination?.jurisdiction?.createdOn ?? undefined,
      updatedBy: currentDestination?.jurisdiction?.updatedBy ?? undefined,
      updatedOn: currentDestination?.jurisdiction?.updatedOn ?? undefined,
    },
    destinationType: {
      type: changeRequest.destType.type,
      typeId: changeRequest.destType.typeId,
    },
    password: changeRequest.isPasswordDifferent
      ? changeRequestPassword
      : undefined,
  }

  Promise.allSettled([
    dbClient.updateDestination(updatedDestination), // Log updator info
    dbClient.createDestinationChangeRequestDeploymentAudit(
      changeRequest,
      session.user.name
    ), // log creator info
    dbClient.deleteDestinationChangeRequest(changeRequestId), // log deleter info
  ]).then(async (results) => {
    enum calls {
      updateDestination = 0,
      createDestinationChangeRequestDeploymentAudit = 1,
      deleteDestinationChangeRequest = 2,
    }
    if (results.every((result) => result.status === 'fulfilled')) {
      logger.info(
        `Jira change request ${changeRequest.jiraId} deployed successfully`,
        { jiraId: changeRequest.jiraId, jiraStatus }
      )
      try {
        const hubRefreshResult = await refreshHubForEnvironment(
          changeRequest.destType.typeId
        )
        logger.info('Signaled hub to refresh after change request deploy', {
          jiraId: changeRequest.jiraId,
          destId: changeRequest.destId,
          destinationType: changeRequest.destType.type,
          ...hubRefreshResult,
        })
      } catch (err) {
        logger.error(
          'Failed to signal hub to refresh after change request deploy',
          {
            jiraId: changeRequest.jiraId,
            destId: changeRequest.destId,
            destinationType: changeRequest.destType.type,
            error: err.message,
          }
        )
      }
      res.status(200).json('update successful')
      logger.info(
        'Changes for ' +
          changeRequest.destId +
          ' endpoint ' +
          changeRequest.destType.type +
          ' deployed by ' +
          session.user.name,
        {
          userName: session.user.name,
          destId: changeRequest.destId,
          destinationType: changeRequest.destType.type,
          oldValues: {
            destId: changeRequest.destId,
            destUri: currentDestination?.destUri,
            username: currentDestination?.username,
            MSH3: currentDestination?.MSH3,
            MSH4: currentDestination?.MSH4,
            MSH5: currentDestination?.MSH5,
            MSH6: currentDestination?.MSH6,
            MSH11: currentDestination?.MSH11,
            MSH22: currentDestination?.MSH22,
            RXA11: currentDestination?.RXA11,
            jurisdictionDescription:
              currentDestination?.jurisdiction?.description,
            destType: changeRequest?.destType?.type,
            typeId: changeRequest?.destType?.typeId,
            password: currentDestination?.password ? '********' : undefined,
          },
          newValues: {
            destId: changeRequest.destId,
            destUri: changeRequest.requested.destUri,
            username: changeRequest.requested.username,
            facilityId: changeRequest.requested.facilityId,
            MSH3: changeRequest.requested.MSH3,
            MSH4: changeRequest.requested.MSH4,
            MSH5: changeRequest.requested.MSH5,
            MSH6: changeRequest.requested.MSH6,
            MSH11: changeRequest.requested.MSH11,
            MSH22: changeRequest.requested.MSH22,
            RXA11: changeRequest.requested.RXA11,
            jurisdictionDescription:
              currentDestination?.jurisdiction?.description,
            destType: changeRequest.destType.type,
            typeId: changeRequest.destType.typeId,
            requestedBy: changeRequest.requestedBy,
            scheduledAt: changeRequest.scheduledAt,
            password: updatedDestination.password ? '********' : undefined,
          },
          passwordChanged: changeRequest.isPasswordDifferent,
          createdAt: new Date(),
        }
      )
    } else {
      results.map((result, index) => {
        let errorMessage = ''
        if (result.status === 'rejected') {
          errorMessage = `Error deploying Jira change request ${changeRequest.jiraId} on ${calls[index]}:  ${result.reason}`
          logger.info(errorMessage)
          errorMessages.push(errorMessage)
        } else {
          errorMessages.push(`${calls[index]} was successful`)
        }
      })
      res.status(500).json({
        message: `All or some of the change request deploymen failed for ${changeRequest.jiraId}. Inspect the error messages for more details.`,
        errorMessages,
      })
    }
  })
}

export default withMiddleware('changerequest/deploy/[...slug]')(handler)
