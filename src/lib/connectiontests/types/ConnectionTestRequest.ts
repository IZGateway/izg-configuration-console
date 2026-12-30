import { Destination } from '../../type/Destination'

export type ConnectionTestRequest = {
  url: URL
  path: string
  ip: string
  port: number
  order: number
  keyPath?: string
  certPath?: string
  passphrase?: string
  /**
   * Set by connectionTest() only after the destination URL guard and the
   * allowlist approved the target (IGDD-4087). Without it no step presents
   * the console's client certificate.
   */
  clientCertificateApproved?: boolean
  destinationData: Destination
}
