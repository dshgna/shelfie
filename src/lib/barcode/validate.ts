// Barcode numbers (GTIN): EAN-8, UPC-A (12), EAN-13 and GTIN-14, digits only, with the right
// check digit. Checked on the phone before anything is looked up, so a misread or anything that
// isn't a product barcode never leaves the device. The barcode-lookup function checks it again.

export const BARCODE_LENGTHS = [8, 12, 13, 14] as const

export function isValidBarcode(code: string): boolean {
  if (!/^\d+$/.test(code) || !(BARCODE_LENGTHS as readonly number[]).includes(code.length)) {
    return false
  }
  const digits = [...code].map(Number)
  const check = digits.pop() ?? -1
  let sum = 0
  digits.reverse().forEach((digit, index) => {
    sum += digit * (index % 2 === 0 ? 3 : 1)
  })
  return (10 - (sum % 10)) % 10 === check
}

/**
 * UPC-E (8 digits: number system 0 or 1, six digits, check digit) expanded to its UPC-A (12
 * digits), whose check digit it shares. Null if it isn't UPC-E shaped.
 */
export function upcEToUpcA(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null
  const [ns, d1, d2, d3, d4, d5, d6, check] = [...code]
  let middle: string
  if (d6 === '0' || d6 === '1' || d6 === '2') middle = `${d1}${d2}${d6}0000${d3}${d4}${d5}`
  else if (d6 === '3') middle = `${d1}${d2}${d3}00000${d4}${d5}`
  else if (d6 === '4') middle = `${d1}${d2}${d3}${d4}00000${d5}`
  else middle = `${d1}${d2}${d3}${d4}${d5}0000${d6}`
  return `${ns}${middle}${check}`
}

/**
 * The scanner's value as a valid GTIN, or null. A UPC-E barcode is expanded to UPC-A first (its
 * check digit is the UPC-A one); every other format must already be valid as read.
 */
export function normaliseBarcode(raw: string, format?: string): string | null {
  const code = raw.trim()
  if (format === 'UPC_E') {
    const expanded = upcEToUpcA(code)
    return expanded !== null && isValidBarcode(expanded) ? expanded : null
  }
  return isValidBarcode(code) ? code : null
}
