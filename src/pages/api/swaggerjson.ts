import type { NextApiRequest, NextApiResponse } from 'next'
import withMiddleware from '../../lib/api/api-middleware-helper'
import { loadApiDocSpec } from '../../lib/apiDocSpec'

// Serves the spec built at build time (see API_DOC_SPEC_FILE) rather than
// building it here: that needs src/pages/api/**, which the runner image does
// not ship, so it returned an empty spec in every deployed environment
// (IGDD-3550). Same responses as before: 200 with the spec, or 400 with the
// error message.
const swaggerHandler = (_req: NextApiRequest, res: NextApiResponse) => {
  try {
    res.status(200).json(loadApiDocSpec())
  } catch (error) {
    res.status(400).json({
      error:
        error instanceof Error ? error.message : 'Failed to load Swagger spec',
    })
  }
}
export default withMiddleware('swaggerjson')(swaggerHandler)
