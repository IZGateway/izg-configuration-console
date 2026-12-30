const facilityAndMSHValidationMessage =
  'Value must be between 0-25 characters and must contain only A-Z, a-z, 0-9, _, -, and space characters. It must not contain |^&~"/ characters'
const maxUsernameLength = 50

const validationRules = {
  newPassword: {
    regex:
      /^(?!==)(?=(?:.*\d){2})(?=(?:.*[a-z]){2})(?=(?:.*[A-Z]){2})(?=(?:.*[!@#$%^()&]){2}).{15,}$/,
    message:
      'Passwords must have a length of 15 characters, must not start with ==, and must include at least 2 of each: Numbers (0 through 9), Lowercase letters (a through z), Uppercase letters (A through Z), and Special Characters (!@#$%^()&)',
  },
  confirmPassword: {
    regex:
      /^(?!==)(?=(?:.*\d){2})(?=(?:.*[a-z]){2})(?=(?:.*[A-Z]){2})(?=(?:.*[!@#$%^()&]){2}).{15,}$/,
    message:
      'Passwords must have a length of 15 characters, must not start with ==, and must include at least 2 of each: Numbers (0 through 9), Lowercase letters (a through z), Uppercase letters (A through Z), and Special Characters (!@#$%^()&)',
  },
  facilityId: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH3: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH22: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH4: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH5: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH6: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  MSH11: {
    regex: /^[PT]$/,
    message: 'MSH-11 must be "P" or "T"',
  },
  RXA11: {
    regex: /^[A-Za-z0-9_-]{0,25}$/,
    message: facilityAndMSHValidationMessage,
  },
  username: {
    regex: new RegExp(`^[A-Za-z0-9_\\-.]{0,${maxUsernameLength}}$`),
    message: `Value must be between ${maxUsernameLength} characters and must contain only A-Z, a-z, 0-9, _, -, and space characters. It must not contain |^&~"/ characters`,
  },
  // Deliberately only a shape check. The destination URL specification (https
  // only, approved TLD, no query string, no embedded credentials,
  // publicly routable address) is enforced by lib/security/destinationUriGuard
  // and checked on NEXT via /api/destinationuri/validate, so the rules are not
  // duplicated here: the allowlist must not drift between client and server,
  // and the DNS-dependent rules cannot be evaluated in the browser at all.
  //
  // A local URL, a path starting with /rest/ or /dev/, is legal too: the server
  // resolves it against the Hub host for the destination type and judges the
  // result, so the form must not refuse it.
  destUri: {
    regex: /^(?:(https?):\/\/[^\s$.?#].[^\s]*|\/(?:rest|dev)\/[^\s?#]*)$/i,
    message:
      'Please enter a valid URL (must start with http:// or https://, or be a local path starting with /rest/ or /dev/)',
  },
}
export default validationRules
