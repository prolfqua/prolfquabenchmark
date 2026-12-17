import { readFile } from 'node:fs/promises'
import { parquetReadObjects } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { plainNumbers } from '../src/data.js'

/** A Parquet file read in Node, one object per row; INT64 columns as numbers. */
export async function readTable<T> (path: string): Promise<T[]> {
  const buffer = await readFile(path)
  const file = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer
  const rows = await parquetReadObjects({ file, compressors })
  return rows.map(row => plainNumbers(row) as T)
}
