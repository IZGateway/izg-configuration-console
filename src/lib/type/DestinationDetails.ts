/**
 * The technical values the Destination Details page shows for one IIS
 * destination (IGDD-4136). Deliberately the five values and nothing else: the
 * page props reach the browser, so credentials, the URI and the other HL7
 * fields must not ride along.
 */
export interface DestinationDetails {
  destId: string
  destTypeId: number
  /** Environment name, e.g. PRODUCTION. Disambiguates a destId that exists in several. */
  destType: string
  facilityId: string
  MSH5: string
  MSH6: string
  MSH11: string
}

export const toDestinationDetails = (d: {
  destId: string
  destinationType?: { typeId: number; type?: string }
  facilityId?: string
  MSH5?: string
  MSH6?: string
  MSH11?: string
}): DestinationDetails => ({
  destId: d.destId,
  destTypeId: d.destinationType?.typeId ?? 0,
  destType: d.destinationType?.type ?? '',
  facilityId: d.facilityId ?? '',
  MSH5: d.MSH5 ?? '',
  MSH6: d.MSH6 ?? '',
  MSH11: d.MSH11 ?? '',
})
