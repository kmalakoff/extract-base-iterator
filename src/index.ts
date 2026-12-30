import StackBaseIterator from 'stack-base-iterator';

import type { Entry } from './types.ts';

export default class ExtractBaseIterator<T = Entry> extends StackBaseIterator<T> {}

export { default as DirectoryEntry } from './directory-entry.ts';
export { default as FileEntry } from './file-entry.ts';
export { default as LinkEntry } from './link-entry.ts';
// Shared utilities for iterator libraries
export * from './shared/index.ts';
export { default as SymbolicLinkEntry } from './symbolic-link-entry.ts';
export * from './types.ts';
export { default as waitForAccess } from './wait-for-access.ts';
