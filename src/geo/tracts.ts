export type Tracts = { lon: Float32Array; lat: Float32Array; pop: Uint32Array }

const MAGIC = 0x54435254 // "TRCT" read as a little-endian uint32
const VERSION = 1
const HEADER_BYTES = 16 // magic, version, row count, reserved: keeps the columns 4-byte aligned
const BYTES_PER_ROW = 12 // lon float32 + lat float32 + pop uint32

/**
 * Columnar layout, little-endian: a 16-byte header, then every longitude,
 * every latitude and every population as contiguous 4-byte columns.
 */
export function encodeTracts({ lon, lat, pop }: Tracts): ArrayBuffer {
  const rows = pop.length
  if (lon.length !== rows || lat.length !== rows) {
    throw new Error(`Tract columns differ in length: lon ${lon.length}, lat ${lat.length}, pop ${rows}`)
  }
  const buffer = new ArrayBuffer(HEADER_BYTES + rows * BYTES_PER_ROW)
  const header = new DataView(buffer)
  header.setUint32(0, MAGIC, true)
  header.setUint32(4, VERSION, true)
  header.setUint32(8, rows, true)
  new Float32Array(buffer, HEADER_BYTES, rows).set(lon)
  new Float32Array(buffer, HEADER_BYTES + rows * 4, rows).set(lat)
  new Uint32Array(buffer, HEADER_BYTES + rows * 8, rows).set(pop)
  return buffer
}

function readRowCount(buffer: ArrayBuffer): number {
  if (buffer.byteLength < HEADER_BYTES) {
    throw new Error(`Tract file truncated: ${buffer.byteLength} bytes is shorter than the ${HEADER_BYTES}-byte header`)
  }
  const header = new DataView(buffer)
  if (header.getUint32(0, true) !== MAGIC) {
    throw new Error('This is not a tract file: the magic number does not match')
  }
  const version = header.getUint32(4, true)
  if (version !== VERSION) {
    throw new Error(`Unsupported tract file version ${version}; expected ${VERSION}`)
  }
  return header.getUint32(8, true)
}

/** Returns views over the buffer, without copying. */
export function decodeTracts(buffer: ArrayBuffer): Tracts {
  const rows = readRowCount(buffer)
  const expectedBytes = HEADER_BYTES + rows * BYTES_PER_ROW
  if (buffer.byteLength !== expectedBytes) {
    throw new Error(`Tract file truncated or padded: ${rows} rows need ${expectedBytes} bytes, got ${buffer.byteLength}`)
  }
  return {
    lon: new Float32Array(buffer, HEADER_BYTES, rows),
    lat: new Float32Array(buffer, HEADER_BYTES + rows * 4, rows),
    pop: new Uint32Array(buffer, HEADER_BYTES + rows * 8, rows),
  }
}
