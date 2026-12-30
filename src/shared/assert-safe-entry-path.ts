import path from 'path';
import { stringStartsWith } from './compat.ts';

function traversal(message: string): Error {
  const err = new Error(message) as NodeJS.ErrnoException;
  err.code = 'ETRAVERSAL';
  return err;
}

function hasParent(parts: string[], from: number): boolean {
  for (let i = from; i < parts.length; i++) if (parts[i] === '..') return true;
  return false;
}

// index of the first part that is a name (not '', '.' or '..'), or -1
function firstName(parts: string[]): number {
  for (let i = 0; i < parts.length; i++) if (parts[i] !== '' && parts[i] !== '.' && parts[i] !== '..') return i;
  return -1;
}

// Rules from node-tar 8.2.3 src/unpack.ts:#stripAbsolutePath (lines 228-282); absolute paths are refused elsewhere.

/** An entry path, or the target of a hard link, cannot contain '..' at all (node-tar unpack.ts:238-246). */
export function assertNoParentPart(field: string, value: string): void {
  if (hasParent(value.replace(/\\/g, '/').split('/'), 0)) throw traversal(`Path traversal detected: ${field} '${value}' contains '..'`);
}

/**
 * A symlink target may have '..' only at its start, and must resolve inside the destination from the link's own folder
 * (node-tar unpack.ts:247-278). `entryPath` is the link's path below the destination.
 */
export function assertSymlinkTargetSafe(linkpath: string, entryPath: string): void {
  const parts = linkpath.replace(/\\/g, '/').split('/');
  if (!hasParent(parts, 0)) return;

  // a '\' is part of a name on POSIX, so check with and without it as a separator (node-tar unpack.ts:253-267)
  const afterName = (p: string[]) => {
    const first = firstName(p);
    return first !== -1 && hasParent(p, first);
  };
  if (afterName(parts) || afterName(linkpath.split('/'))) throw traversal(`Path traversal detected: linkpath '${linkpath}' contains '..' after a path portion`);

  const resolved = path.normalize(path.join(path.dirname(path.normalize(entryPath)), parts.join('/')));
  if (resolved === '..' || stringStartsWith(resolved, `..${path.sep}`)) throw traversal(`Path traversal detected: linkpath '${linkpath}' escapes destination`);
}
