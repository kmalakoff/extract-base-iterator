import fs from 'fs';
import path from 'path';

type Callback = (err?: Error | null) => void;

/**
 * Rejects with ETRAVERSAL when any existing component of `fullPath` below `dest` is a symbolic link,
 * so no entry is ever created through a link. `dest` and its parents are not checked.
 * With `checkLeaf` false the last component may itself be a link (it is replaced, not followed).
 * Same rule as node-tar 8.2.3 src/mkdir.ts:91-116 and adm-zip 0.7.2 util/utils.js:223-262.
 */
export default function assertNoSymlinkInPath(dest: string, fullPath: string, checkLeaf: boolean, callback: Callback): void {
  const parts = path.relative(path.resolve(dest), fullPath).split(path.sep).filter(Boolean);
  if (!checkLeaf) parts.pop();

  let current = path.resolve(dest);
  let index = 0;
  function next(): void {
    if (index >= parts.length) return callback();
    current = path.join(current, parts[index++]);
    fs.lstat(current, (err, stat) => {
      if (err) {
        const code = (err as NodeJS.ErrnoException).code;
        return code === 'ENOENT' || code === 'ENOTDIR' ? callback() : callback(err);
      }
      if (stat.isSymbolicLink()) {
        const traversal = new Error(`Path traversal detected: '${current}' is a symbolic link`) as NodeJS.ErrnoException;
        traversal.code = 'ETRAVERSAL';
        return callback(traversal);
      }
      next();
    });
  }
  next();
}
