/**
 * Guards the API key specs' skip. When this run sets
 * FEATURE_API_KEY_MANAGEMENT_ENABLED to anything but 'true' (unset included),
 * every API key spec skips without signing in (requireApiKeyAdmin), and a skip
 * reports green. If the console under test actually has the feature on, that
 * is a silent coverage gap: this spec signs in and fails on it instead.
 *
 * The other direction (the run says 'true', the console has it off) needs no
 * spec of its own: the API key specs fail at sign-in (expectApiKeyManagementOn).
 *
 * It signs in with OKTA_USERNAME, the suite's general account, not an API key
 * account: a run with the feature off needs none of those. The flag the
 * session reports is the console's own, whatever the account's roles.
 *
 * Chrome only: the flag doesn't depend on the browser, so one sign-in per run
 * is enough. Chrome and Edge both report `chromium` as the browser name, so
 * the project name is what tells them apart.
 */
import { expect, test } from '@playwright/test'
import { loginToOkta } from '../helpers/oktaLogin'
import { apiKeyManagementEnabled } from '../helpers/apiKeyHelpers'
import { sessionOf } from '../rbac/probes'

const REQUIRED_ENV = ['OKTA_USERNAME', 'OKTA_PASSWORD']
const missingEnv = REQUIRED_ENV.filter((name) => !process.env[name])

// loginToOkta alone budgets a 60s navigation retry plus 45s/30s/60s internal
// waits, so the config's 60s default is not enough.
test.describe.configure({ timeout: 120000 })

// At the top level, so a run that has the API key specs on opens no browser
// for this one.
test.skip(
  apiKeyManagementEnabled(),
  'FEATURE_API_KEY_MANAGEMENT_ENABLED=true: the API key specs run, and their sign-in checks the console'
)

test('API key specs skip only when the console really has the feature off', async ({
  page,
}) => {
  test.skip(
    test.info().project.name !== 'Chrome',
    'The flag does not depend on the browser: checked on Chrome only'
  )
  // Locally a missing account skips. In CI it fails: a skipped guard reports
  // green every night without ever checking.
  if (process.env.CI && missingEnv.length > 0) {
    throw new Error(
      `API key flag guard cannot run in CI: set ${missingEnv.join(
        ', '
      )} in the workflow env`
    )
  }
  test.skip(
    missingEnv.length > 0,
    `Set ${missingEnv.join(', ')} in .env.test to run the API key flag guard`
  )

  await loginToOkta(page, process.env.OKTA_USERNAME, process.env.OKTA_PASSWORD)
  const session = await sessionOf(page)

  // A signed-out session has no flag at all, which would read as "off" and
  // pass without checking anything.
  expect(session.signedIn, 'The guard must check a signed-in session').toBe(
    true
  )
  expect(
    session.apiKeyManagementEnabled,
    'The console under test has API key management switched on, but this run ' +
      'skips every API key spec (FEATURE_API_KEY_MANAGEMENT_ENABLED is not ' +
      "'true'). Set it to true: in the nightly workflow it is the " +
      'FEATURE_API_KEY_MANAGEMENT_ENABLED repository variable, locally .env.test.'
  ).toBe(false)
})
