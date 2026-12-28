import validationRules from './destinationvaluesvalidationrules'

describe('destUri form rule', () => {
  const accepts = (value: string) => validationRules.destUri.regex.test(value)

  it('accepts absolute http and https URLs', () => {
    expect(accepts('https://dev.example.org/dev/client_Service')).toBe(true)
    expect(accepts('http://dev.example.org/ws')).toBe(true)
  })

  it('accepts local URLs under /rest/ and /dev/', () => {
    expect(accepts('/dev/client_Service')).toBe(true)
    expect(accepts('/rest/IISService')).toBe(true)
  })

  it('rejects other relative paths and malformed values', () => {
    expect(accepts('/other/path')).toBe(false)
    expect(accepts('dev/client_Service')).toBe(false)
    expect(accepts('/dev/has space')).toBe(false)
    expect(accepts('/dev/x?query=1')).toBe(false)
    expect(accepts('ftp://example.org/ws')).toBe(false)
    expect(accepts('')).toBe(false)
  })
})
