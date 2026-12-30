/**
 * Shared utilities for iterator libraries
 *
 * These utilities are designed to be used by:
 * - zip-iterator
 * - 7z-iterator
 * - tar-iterator
 * - Any other archive iterator library
 *
 * All utilities support Node.js 0.8+
 */

import BufferList from './buffer-list.ts';

export { BufferList };

/**
 * Type alias for Buffer or BufferList - both can be read byte-by-byte.
 * Use this when an API should accept either contiguous data (Buffer)
 * or chunked streaming data (BufferList).
 */
export type BufferLike = Buffer | BufferList;
export {
  allocBuffer,
  allocBufferUnsafe,
  bufferCompare,
  bufferConcat,
  bufferEquals,
  bufferFrom,
  bufferSliceCopy,
  canAllocateBufferSize,
  createInflateRawStream,
  createWriteStreamCloser,
  destroyStream,
  inflateRaw,
  isNaN,
  MAX_SAFE_BUFFER_LENGTH,
  objectAssign,
  PassThrough,
  Readable,
  readUInt64LE,
  Transform,
  tmpdir,
  Writable,
  writeUInt64LE,
} from './compat.ts';
export { crc32, crc32Region, verifyCrc32, verifyCrc32Region } from './crc32.ts';
export { default as EntryStream } from './entry-stream.ts';
export { type CleanupFn, default as Lock } from './lock.ts';
export { default as normalizePath } from './normalize-path.ts';
export { default as safeJoinPath } from './safe-join-path.ts';
export { default as streamToString, type StreamToStringCallback } from './stream-to-string.ts';
export { default as stripPath } from './strip-path.ts';
