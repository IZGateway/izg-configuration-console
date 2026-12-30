import fs from 'fs'
import path from 'path'
import { ConnectionTestRequest } from './types/ConnectionTestRequest'

/**
 * The console's client certificate, for the steps that open an HTTPS
 * connection (TLS, WSDL, CONNECTIVITY, QBP).
 *
 * It is given only to a target that the destination URL guard and the
 * destination allowlist have approved (IGDD-4087): `connectionTest()` sets
 * `clientCertificateApproved` after the guard passes, and never for a pinned
 * loopback or documentation-address fixture. Any other request gets no
 * certificate, so a step reached by another path cannot present the console's
 * identity to a host nobody approved.
 */
export const clientCertificateOptions = (
  request: ConnectionTestRequest
): { cert?: string; key?: string; passphrase?: string } => {
  if (
    request.clientCertificateApproved !== true ||
    !request.certPath ||
    !request.keyPath
  ) {
    return {}
  }
  return {
    cert: fs.readFileSync(path.resolve(request.certPath), 'utf-8'),
    key: fs.readFileSync(path.resolve(request.keyPath), 'utf-8'),
    passphrase: request.passphrase,
  }
}
