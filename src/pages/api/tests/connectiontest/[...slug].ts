 
import type { NextApiRequest, NextApiResponse } from 'next'
import { constants } from 'http2'
import { APIResponse } from '../../../../lib/connectiontests/types/APIResponse'
import _ from 'lodash'
import withMiddleware from '../../../../lib/api/api-middleware-helper'
import connectionTest from '../../../../lib/connectiontests'
import { getServerSession } from 'next-auth'
import { authOptions } from '../../auth/[...nextauth]'
import DbClientFactory from '../../../../lib/db/DbClientFactory'
import { Destination } from '../../../../lib/type/Destination'
import { can } from '../../../../lib/security/policy'
import { subjectOf } from '../../../../lib/security/authzsubject'
import { logAccessDenied } from '../../../../lib/security/accessDeniedAudit'
import { logConnectionTestRun } from '../../../../lib/security/ccUsageAudit'
/**
 * @swagger
 * /api/tests/connectiontest/{destTypeId}/{destId}:
 *   post:
 *     summary: Get connection test results by the destination values posted in request body
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the destination.
 *       - name: destTypeId
 *         in: path
 *         required: true
 *         schema:
 *           type: number
 *         description: The ID of destination type
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           example:
 *             values: object
 *             configuration: string
 *     responses:
 *       200:
 *         description: successfully received test results for the destination values posted in body.
 *         content:
 *           application/json:
 *       400:
 *         description: Bad request.
 */

const getFetchedDestination = async (
  destId: string,
  destTypeId: number,
  configuration?: string,
  values?: any
): Promise<{
  fetchedDestination: Destination
  destTypeValue: string
  jurisdictionDescriptionValue: string
}> => {
  let fetchedDestination: Destination
  let destTypeValue
  let jurisdictionDescriptionValue
  let data
  if (values) {
    values.password = await getPasswordForTesting(values, destId, destTypeId)
    fetchedDestination = { ...values, configuration: 'edit' }
    destTypeValue = values.destinationType.type
    jurisdictionDescriptionValue = values.jurisdiction.description
  } else if (configuration === 'deploy') {
    const dbClient = await DbClientFactory.getDbClient()
    data = await dbClient.fetchDestinationChangeRequestByDestIdAndDestType(
      destId,
      destTypeId
    )

    let passwordForDeploymentTest: string
    if (data?.isPasswordDifferent) {
      passwordForDeploymentTest = await dbClient.fetchChangeRequestPassword(
        data.id
      )
    } else {
      passwordForDeploymentTest = await dbClient.fetchDestinationPassword(
        destId,
        destTypeId
      )
    }

    fetchedDestination = {
      destId: data.destId,
      destinationType: data.destType,
      jurisdiction: data.jurisdiction,
      destUri: data.requested.destUri,
      destVersion: data.requested.destVersion,
      ...data.requested,
      password: passwordForDeploymentTest,
      configuration: 'deploy',
    }
    destTypeValue = data.destType.type
    jurisdictionDescriptionValue = data.jurisdiction.description
  }
  return {
    fetchedDestination,
    destTypeValue,
    jurisdictionDescriptionValue,
  }
}

const getPasswordForTesting = async (
  values: any,
  destId: string,
  destTypeId: number
): Promise<string> => {
  let data = null
  let passwordForTesting = null
  const dbClient = await DbClientFactory.getDbClient()

  if (_.isEmpty(values?.newPassword) && _.isEmpty(values?.confirmPassword)) {
    data = await dbClient.fetchDestinationChangeRequestByDestIdAndDestType(
      destId,
      destTypeId
    )
    if (data?.isPasswordDifferent) {
      passwordForTesting = await dbClient.fetchChangeRequestPassword(data.id)
    } else {
      passwordForTesting = await dbClient.fetchDestinationPassword(
        destId,
        destTypeId
      )
    }
    return passwordForTesting
  } else {
    return values.newPassword
  }
}

/**
 * Logs the ConnectionTestRun event for the usage alert (IGDD-4086). Reads the
 * stored URL only when the tested one could differ from it. Never throws: a
 * failed read is logged as <unknown> and the test result is returned as usual.
 */
const auditTestRun = async (input: {
  destId?: string
  destTypeId: number
  destinationType?: string
  userId?: string | null
  testedUrl?: string
  compareWithStored: boolean
  testsRun?: number
}) => {
  try {
    let urlChanged: boolean | undefined = false
    if (input.compareWithStored) {
      const dbClient = await DbClientFactory.getDbClient()
      const stored = await dbClient
        .getRepository()
        .fetchDestination(input.destId, input.destTypeId)
      urlChanged =
        stored?.destUri && input.testedUrl
          ? stored.destUri !== input.testedUrl
          : undefined
    }
    logConnectionTestRun({
      destId: input.destId,
      destinationType: input.destinationType,
      userId: input.userId,
      testedUrl: input.testedUrl,
      urlChanged,
      testsRun: input.testsRun,
    })
  } catch {
    logConnectionTestRun({
      destId: input.destId,
      destinationType: input.destinationType,
      userId: input.userId,
      testedUrl: input.testedUrl,
      testsRun: input.testsRun,
    })
  }
}

const handler = async (
  req: NextApiRequest,
  res: NextApiResponse<APIResponse>
) => {
  const { slug } = req.query
  const destId = slug[1]
  const destTypeId = _.toNumber(slug[0])
  const { configuration, values } = req.body
  if (req.method === 'POST') {
    let fetchedDestination
    let destTypeValue
    let jurisdictionDescriptionValue
    const session = await getServerSession(req, res, authOptions)
    const subject = subjectOf(session)
    // Two different tests for two different audiences, not one test with an
    // extra condition stacked on: testing the destination's configured/live
    // settings (no `values` in the body — health-check from DeployConnection,
    // or the standalone Test page) stays open to the broader view-or-edit
    // audience already checked by `test.canRunConnectionTest`. Testing
    // UNSAVED DRAFT content (`values` present — the "Run Draft Connection
    // Test" FAB on Edit Connection) runs a live test against caller-supplied
    // data and is edit-only: gated on `edit.canRunDraftConnectionTest`
    // instead, not in addition. Which capability applies depends on the
    // request body, which the declarative `capability`/`scope` vocabulary
    // cannot express — same shape of gap `changerequest/[...slug].ts`'s
    // DELETE already has for a fetched record's `isDraft`, so this route
    // moves to `inHandler` too (see `authzDebt.ts`). Anusha, PR #771 — the
    // `test.canRunConnectionTest`-only declaration let IZG Support and
    // Jurisdiction Support, who hold no `edit.*` capability at all, run a
    // live connection test with arbitrary caller-supplied `values` for any
    // destination they reach.
    //
    // Testing a pending change request's settings (`configuration: 'deploy'`,
    // the Run button on the Change Request page) is a third test, of the
    // proposed URL and password, not the live ones: gated on
    // `changerequest.canRunHealthCheck` instead. IZG Program may test a
    // connection but not a change request (IGDD-3853).
    const isDeployTest = !values && configuration === 'deploy'
    const page = values ? 'edit' : isDeployTest ? 'changerequest' : 'test'
    const capability = values
      ? 'canRunDraftConnectionTest'
      : isDeployTest
        ? 'canRunHealthCheck'
        : 'canRunConnectionTest'
    const decision = values
      ? can(subject, 'edit', 'canRunDraftConnectionTest', destId?.toString())
      : isDeployTest
        ? can(subject, 'changerequest', 'canRunHealthCheck', destId?.toString())
        : can(subject, 'test', 'canRunConnectionTest', destId?.toString())
    if (!decision.allowed) {
      logAccessDenied({
        reason: 'insufficient role for route access',
        deniedAt: 'api',
        page,
        permission: `${page}.${capability}`,
        url: req.url,
        method: req.method,
        user: session?.user?.email,
        roles: subject.roles,
        destId,
      })
      res.status(403).json({
        destId: destId || 'unknown',
        destUrl: 'unknown',
        destType: '',
        jurisdictionDescription: '',
        testResults: [],
      })
      return
    }
    try {
      const result = await getFetchedDestination(
        destId?.toString(),
        destTypeId,
        configuration as string,
        values
      )
      fetchedDestination = result.fetchedDestination
      destTypeValue = result.destTypeValue
      jurisdictionDescriptionValue = result.jurisdictionDescriptionValue
    } catch (error) {
      res.status(constants.HTTP_STATUS_NOT_FOUND).json({
        destId: destId,
        destUrl: 'unknown',
        destType: '',
        jurisdictionDescription: '',
        testResults: [
          {
            name: '',
            detail: 'configuration passed was incorrect.',
            status: null,
            order: -1,
            message: error,
            type: '',
          },
        ],
      })
      // Nothing to test: without this the handler went on to test an
      // undefined destination after answering.
      return
    }

    const { connectionTestResult, numberOfTests } = await connectionTest(
      fetchedDestination,
      {
        name: session.user.name,
        email: session.user.email,
        id: session.user.id,
      }
    )
    await auditTestRun({
      destId: destId?.toString(),
      destTypeId,
      destinationType: destTypeValue,
      userId: session?.user?.email,
      testedUrl: fetchedDestination?.destUri,
      // A draft test or a pending change request can carry a URL other than the
      // stored one; a test of the stored configuration cannot.
      compareWithStored: Boolean(values) || isDeployTest,
      testsRun: numberOfTests,
    })
    res.status(200).json({
      destId: destId || 'unknown',
      destUrl: fetchedDestination.dest_uri || 'unknown',
      destType: destTypeValue || 'unknown',
      jurisdictionDescription: jurisdictionDescriptionValue || 'unknown',
      testResults: connectionTestResult.testResults,
    })
  } else {
    throw new Error(
      `The HTTP ${req.method} method is not supported at this route.`
    )
  }
}

export default withMiddleware('tests/connectiontest/[...slug]')(handler)
