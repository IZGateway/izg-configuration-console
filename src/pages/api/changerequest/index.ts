import type { NextApiRequest, NextApiResponse } from 'next'
import { authOptions } from '../auth/[...nextauth]'
import { getServerSession } from 'next-auth'
import _ from 'lodash'
import createChangeRequestTicket, {
  ChangeRequestTicketError,
} from '../../../lib/createchangerequestticket'
import withMiddleware from '../../../lib/api/api-middleware-helper'
import logger from '../../../../logger'
import DbClientFactory from '../../../lib/db/DbClientFactory'
import { DestinationChangeRequest } from '../../../lib/type/DestinationChangeRequest'
import changeRequestTicketComment from '../../../lib/changerequestticketcomment'
import { assertSafeDestinationUri } from '../../../lib/security/assertSafeDestinationUri'
import { UnsafeDestinationUriError } from '../../../lib/security/destinationUriGuard'
import { can } from '../../../lib/security/policy'
import { subjectOf } from '../../../lib/security/authzsubject'
/**
 * @swagger
 * /api/changerequest:
 *   post:
 *     summary: Schedule change in destination information by ID.
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the destination.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             username: string
 *             facilityId: string
 *             MSH3: string
 *             MSH4: string
 *             MSH5: string
 *             MSH6: string
 *             MSH22: string
 *             RXA11: string
 *     responses:
 *       200:
 *         description: destination successfully scheduled to change upon approval.
 *         content:
 *           application/json:
 *       400:
 *         description: Bad request.
 */
const JIRA_API_URL = process.env.JIRA_API_URL || undefined
const JIRA_API_ISSUE_TYPE = process.env.JIRA_API_ISSUE_TYPE || undefined
const JIRA_API_PROJECT_ID = process.env.JIRA_API_PROJECT_ID || undefined
const JIRA_API_AUTH_BASE64 = process.env.JIRA_API_AUTH_BASE64 || undefined

const isJiraConfigured = () => {
  if (
    JIRA_API_AUTH_BASE64 &&
    JIRA_API_ISSUE_TYPE &&
    JIRA_API_PROJECT_ID &&
    JIRA_API_URL
  )
    return true
  return false
}

/**
 * Reads what a failed ticket call knows about the ticket. Returns undefined when
 * the failure carries no verdict, which the caller reports as unknown.
 */
const classifyTicketFailure = (error: unknown): boolean | undefined => {
  if (error instanceof ChangeRequestTicketError) {
    return error.ticketMayExist
  }
  const cause = (error as { cause?: unknown })?.cause
  if (cause instanceof ChangeRequestTicketError) {
    return cause.ticketMayExist
  }
  return undefined
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const requestBody = JSON.parse(req.body)
  const session = await getServerSession(req, res, authOptions)
  const dbClient = await DbClientFactory.getDbClient()
  requestBody.requestedBy = session?.user?.email || 'unknown'
  if (!isJiraConfigured) {
    throw new Error(
      'Jira connection is not configured correctly. Ensure the necessary variables have been configured for the environment.'
    )
  }
  // Capability (per method) and reach are now evaluated combined, role-local,
  // by enforceRouteAuthz before this handler runs — see this file's
  // `withMiddleware` declaration (`scope` reads `requestBody.destId`).
  // Previously this was wrapped in a SEPARATE, independent reach check, after
  // a capability check the middleware had already run with ANY_JURISDICTION —
  // the split-decision gap protect-connection-pages-and-endpoints
  // (IGDD-3545/3548) closes.
  const { isDraft } = requestBody

  // A destUri written here becomes the live destination address on deploy, so
  // it must satisfy the destination URL specification before it can enter
  // change control at all. Checked ahead of the method branches so that no
  // Jira ticket is raised and no draft is stored for a URI we would refuse.
  if (req.method === 'POST' || req.method === 'PUT') {
    const requestedDestUri = requestBody?.requested?.destUri
    // The form always sends the full field set, so an unchanged destUri
    // arrives on every edit. A URI already live for this connection is not
    // re-judged: it predates the specification (e.g. a WSDL URL ending in
    // '?'), and rejecting it would block unrelated edits such as a password
    // change. Compared with the stored value, never the client's `current`,
    // which the caller controls. If the read fails, the URI is validated.
    // Read from the base repository: only destUri is needed, so skip the
    // password decrypt, which could otherwise fail and reject the edit.
    const storedDestUri = requestedDestUri
      ? await dbClient
          .getRepository()
          .fetchDestination(requestBody.destId, requestBody?.destType?.typeId)
          .then((destination) => destination?.destUri)
          .catch(() => undefined)
      : undefined
    if (requestedDestUri && requestedDestUri !== storedDestUri) {
      try {
        await assertSafeDestinationUri(
          requestedDestUri,
          requestBody?.destType?.typeId
        )
      } catch (error) {
        if (!(error instanceof UnsafeDestinationUriError)) {
          throw error
        }
        logger.warn('Rejected unsafe destUri on change request', {
          destId: requestBody.destId,
          destType: requestBody?.destType?.type,
          destUri: requestedDestUri,
          isDraft,
          userId: session?.user?.email,
          reason: error.message,
          operation: 'reject_change_request_dest_uri',
        })
        res.status(400).json({ error: error.message })
        return
      }
    }
  }

  if (req.method === 'POST') {
    if (isDraft === true) {
      // The route's declared capability (edit.canCreateChangeRequest) covers
      // both a real submission and a draft save with no distinction. A
      // draft save is a separate action with its own capability — matches
      // the "edit" FAB buttons' canSaveDraft/canResetDraft/
      // canRunDraftConnectionTest, which already gate on it client-side with
      // nothing server-side reading it until now. Anusha, PR #771.
      if (
        !can(subjectOf(session), 'edit', 'canSaveDraft', requestBody.destId)
          .allowed
      ) {
        res.status(403).json({ error: 'forbidden' })
        return
      }
      const draft = await upsertChangeRequest(requestBody)
      if (draft) {
        logger.info('Change request draft saved successfully', {
          destId: requestBody.destId,
          userId: session?.user?.email,
          draftId: draft.id,
          operation: 'save_draft',
        })
        res.status(200)
        res.json(draft)
      } else {
        res.status(500)
        res.json('Error saving draft.')
      }
    } else {
      // The form checks this too (changerequestvalidation.ts), but only the
      // server can stop a request that bypasses it. A blank new password with
      // a non-blank confirmation used to be stored as a password change with
      // an empty password (IGDD-3742). Checked before the Jira ticket exists.
      const { newPassword, confirmPassword } = requestBody.requested ?? {}
      if (
        (!_.isEmpty(newPassword) || !_.isEmpty(confirmPassword)) &&
        newPassword !== confirmPassword
      ) {
        res
          .status(400)
          .json({ error: 'New password and confirm password do not match.' })
        return
      }
      let changeRequestTicketResponse = null
      try {
        changeRequestTicketResponse = await createChangeRequestTicket({
          ...requestBody,
        })
        if (changeRequestTicketResponse) {
          if (
            _.isEmpty(requestBody.requested.newPassword) &&
            _.isEmpty(requestBody.requested.confirmPassword)
          ) {
            requestBody.requested.password =
              await dbClient.fetchDestinationPassword(
                requestBody.destId,
                requestBody.destType.typeId
              )
            requestBody.isPasswordDifferent = false
          } else {
            requestBody.isPasswordDifferent = true
            requestBody.requested.password = requestBody.requested.newPassword
          }
          requestBody.requested = _.omit(requestBody.requested, [
            'newPassword',
            'confirmPassword',
          ])
          await upsertChangeRequest({
            ...requestBody,
            jiraId: changeRequestTicketResponse.key,
            submissionId: submissionIdOf(requestBody),
          })
          logger.info('Change request ticket created successfully', {
            destId: requestBody.destId,
            destType: requestBody.destType.type,
            jiraTicketId: changeRequestTicketResponse?.key,
            userId: session?.user?.email,
            operation: 'create_change_request_ticket',
          })
        }
        res.status(200).json('Change request ticket created successfully.')
      } catch (error) {
        // IGDD-3566: report which failure this is, because the three are very
        // different for the caller. A ticket that provably does not exist lets
        // the console report a clean failure at once. A ticket that does exist
        // must never be reported as "nothing happened". Anything we cannot
        // classify is reported as unknown, so the console confirms rather than
        // inviting a retry that could raise a second ticket.
        const ticketCreated = _.isNull(changeRequestTicketResponse)
          ? classifyTicketFailure(error)
          : true
        logger.error(
          `Error creating change request ticket for destination id ${requestBody.destId} on environment ${requestBody.destType.type} : ${error}`,
          {
            destId: requestBody.destId,
            destType: requestBody.destType?.type,
            jiraTicketId: changeRequestTicketResponse?.key,
            ticketCreated,
            userId: session?.user?.email,
            operation: 'create_change_request_ticket',
          }
        )
        if (_.isUndefined(ticketCreated)) {
          // No usable answer. Say nothing about the ticket so that the console
          // looks up the record instead of guessing.
          res.status(500).json({})
        } else {
          res.status(ticketCreated ? 500 : 502).json({ ticketCreated })
        }
      }
    }
  } else if (req.method === 'PUT') {
    const { scheduleupdate } = req.query
    if (scheduleupdate) {
      try {
        // id and jiraId are read from the stored record, not the body: a
        // client-supplied id is just a deterministic hash of destType+destId
        // with no reach check of its own, so trusting it (or the jiraId that
        // travels with it) let a caller authorized for one destination target
        // another jurisdiction's record and comment on its Jira ticket.
        const id = dbClient.getChangeRequestId(
          requestBody.destId,
          requestBody.destType.typeId
        )
        const changeRequest = await dbClient.fetchDestinationChangeRequestById(
          id
        )
        if (!changeRequest) {
          res.status(404).json({ error: 'Change request not found' })
          return
        }
        await changeRequestTicketComment(
          changeRequest.jiraId,
          requestBody.requestedAt,
          requestBody.scheduledAt,
          requestBody.isAsap
        )

        // Only the schedule is written. This used to rebuild the whole record
        // from the body with a full PutCommand; the body carries no password,
        // so a password change was stored with password '' and
        // isPasswordDifferent still true, and its deploy then failed
        // (IGDD-3742). isAsap was dropped the same way.
        const updated = await dbClient.updateDestinationChangeRequestSchedule(
          id,
          {
            scheduledAt: requestBody.scheduledAt,
            isAsap: requestBody.isAsap === true,
            requestedBy: requestBody.requestedBy,
          }
        )
        if (!updated) {
          res.status(404).json({ error: 'Change request not found' })
          return
        }
        logger.info(
          `Change Request schedule with Jira ticket id ${changeRequest.jiraId} was updated.`
        )
        res.status(200).json('Change Request is updated')
      } catch (error) {
        logger.debug(error)
        res.status(500).json({ error: 'Unable to update Change request' })
      }
    } else {
      try {
        // id is never trusted from the body — see the comment on
        // upsertChangeRequest below; dynamo.ts derives it from destId+destType,
        // which the route's `scope` extractor has already checked reach for.
        // A plain PUT saves a draft, which carries no submission id.
        const { id: _ignoredId, submissionId: _ignoredSubmissionId, ...rest } =
          requestBody
        await dbClient.upsertDestinationChangeRequest(rest)
        logger.info(
          `Change Request with Jira ticket id ${requestBody.jiraId} was updated.`
        )
        res.status(200).json('Change Request is updated')
      } catch (error) {
        logger.debug(error)
        res.status(500).json({ error: 'Unable to update Change request' })
      }
    }
  } else {
    throw new Error(
      `The HTTP ${req.method} method is not supported at this route.`
    )
  }
}

/**
 * The browser's id for this submission, when it is well formed (IGDD-3853).
 * The Edit page generates it with crypto.randomUUID() and waits for it on the
 * record after a slow response. Anything else is dropped, not stored.
 */
const SUBMISSION_ID = /^[A-Za-z0-9-]{16,64}$/
const submissionIdOf = (body: { submissionId?: unknown }) =>
  typeof body?.submissionId === 'string' && SUBMISSION_ID.test(body.submissionId)
    ? body.submissionId
    : undefined

const upsertChangeRequest = async (
  changeRequestDetails: DestinationChangeRequest
) => {
  const dbClient = await DbClientFactory.getDbClient()
  // No `id` passed here, even when the client-side `changeRequestDetails` has
  // one: `upsertDestinationChangeRequest` (dynamo.ts) derives it itself from
  // `destId`+`destType.typeId`, which the route's `scope` extractor has
  // already checked the caller's reach against. Trusting a client-supplied
  // `id` instead let a caller authorized for one destination target another
  // jurisdiction's record, since the id is just a deterministic hash of
  // destType+destId with no reach check of its own — see IGDD-3545/3548
  // review (PR #771, Anusha).
  const response = await dbClient.upsertDestinationChangeRequest({
    isDraft: changeRequestDetails.isDraft,
    jiraId: changeRequestDetails.jiraId,
    destId: changeRequestDetails.destId,
    destType: changeRequestDetails.destType,
    requestedAt: new Date(),
    scheduledAt: changeRequestDetails.scheduledAt,
    requestedBy: changeRequestDetails.requestedBy,
    createdBy: changeRequestDetails.createdBy,
    createdOn: changeRequestDetails.createdOn,
    updatedBy: changeRequestDetails.updatedBy,
    updatedOn: changeRequestDetails.updatedOn,
    isPasswordDifferent: changeRequestDetails.isPasswordDifferent || false,
    // Set by the submit path only; a draft has none.
    submissionId: changeRequestDetails.isDraft
      ? undefined
      : changeRequestDetails.submissionId,
    requested: {
      destUri: changeRequestDetails.requested.destUri,
      password: changeRequestDetails.isDraft
        ? null
        : changeRequestDetails.requested.password,
      facilityId: changeRequestDetails.requested.facilityId,
      MSH3: changeRequestDetails.requested.MSH3,
      MSH4: changeRequestDetails.requested.MSH4,
      MSH5: changeRequestDetails.requested.MSH5,
      MSH6: changeRequestDetails.requested.MSH6,
      MSH11: changeRequestDetails.requested.MSH11,
      MSH22: changeRequestDetails.requested.MSH22,
      RXA11: changeRequestDetails.requested.RXA11,
      username: changeRequestDetails.requested.username,
    },
  })
  return response
}

// A privilege fix, not cleanup. This route was wrapped in withMiddleware()
// with no authorization middleware at all and checked only hasAccessToDestId
// in the handler - reach without capability. IZG Support holds
// globalTenancy: true with canCancelRequest: false, so it could cancel or
// reschedule a change request on ANY destination in the system. The flags
// already said no; nothing read them.
//
// protect-connection-pages-and-endpoints (IGDD-3545/3548): each method's
// `scope` reads `requestBody.destId`, so capability and reach are now
// evaluated combined, role-local, by `decideRouteCapability`
// (REQUIRES_DESTINATION_SCOPE) — closing this route's `split-decision` row.
// `req.body` arrives as a raw string here, not a parsed object: the frontend
// sends no `Content-Type: application/json` header, so Next's default body
// parser leaves it untouched — the handler itself calls `JSON.parse(req.body)`
// for the same reason. A throw (malformed body) is caught by the caller in
// api-middleware-helper, which treats it as naming no destination.
const destIdFromBody = (req: { body?: string }): string | undefined =>
  JSON.parse(req.body || '{}').destId
export default withMiddleware({
  byMethod: {
    POST: {
      page: 'edit',
      capability: 'canCreateChangeRequest',
      scope: destIdFromBody,
    },
    PUT: {
      page: 'changerequest',
      capability: 'canRescheduleRequest',
      scope: destIdFromBody,
    },
    // No DELETE here: no UI caller ever sends DELETE to this bare route (both
    // real delete flows — Reset Draft, Cancel Request — use the path-param
    // route `[...slug].ts`, which fetches the record by id and checks `can()`
    // against its *stored* destId). This route's own DELETE branch used to
    // trust a client-supplied `id` with no check that it belonged to the
    // caller's validated `destId`, which let a caller authorized for one
    // destination delete another jurisdiction's change request — removed
    // rather than fixed, since `[...slug].ts` already does this correctly and
    // nothing needs a second implementation.
  },
})(handler)
