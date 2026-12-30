import { rm } from 'fs-remove-compat';
import fs from 'graceful-fs';
import mkdirp from 'mkdirp-classic';
import path from 'path';
import Queue from 'queue-cb';
import chmod from './fs/chmod.ts';
import chown from './fs/chown.ts';
import utimes from './fs/utimes.ts';
import assertNoSymlinkInPath from './shared/assert-no-symlink-in-path.ts';
import { assertNoParentPart } from './shared/assert-safe-entry-path.ts';
import { objectAssign } from './shared/index.ts';
import safeJoinPath from './shared/safe-join-path.ts';
import stripPath from './shared/strip-path.ts';
import validateAttributes from './validate-attributes.ts';
import waitForAccess from './wait-for-access.ts';

const MANDATORY_ATTRIBUTES = ['mode', 'mtime', 'path'];

import type { Mode } from 'fs';
import type { ExtractOptions, FileAttributes, NoParamCallback, WriteFileFn } from './types.ts';

interface AbstractFileEntry {
  _writeFile: WriteFileFn;
}

export default class FileEntry {
  mode!: Mode;
  mtime!: number;
  path!: string;
  basename!: string;
  type!: string;

  constructor(attributes: FileAttributes) {
    validateAttributes(attributes, MANDATORY_ATTRIBUTES);
    objectAssign(this, attributes);
    if (this.basename === undefined) this.basename = path.basename(this.path);
    if (this.type === undefined) this.type = 'file';
    if ((this as unknown as AbstractFileEntry)._writeFile === undefined) throw new Error('File this missing _writeFile. Please implement this method in your subclass');
  }

  /**
   * Creates the entry below `dest`. Entries must be created one at a time: wait for the callback before creating the next.
   */
  create(dest: string, callback: NoParamCallback): void;
  create(dest: string, options: ExtractOptions, callback: NoParamCallback): void;
  create(dest: string, options?: ExtractOptions): Promise<boolean>;
  create(dest: string, options?: ExtractOptions | NoParamCallback, callback?: NoParamCallback): void | Promise<boolean> {
    callback = typeof options === 'function' ? options : callback;
    options = typeof options === 'function' ? {} : ((options || {}) as ExtractOptions);

    if (typeof callback === 'function') {
      try {
        assertNoParentPart('path', this.path);
        const normalizedPath = path.normalize(this.path);
        const fullPath = safeJoinPath(dest, stripPath(normalizedPath, options));

        const queue = new Queue(1);
        queue.defer((cb) => assertNoSymlinkInPath(dest, fullPath, true, cb));
        if (options.force) {
          queue.defer((callback) => {
            rm(fullPath, (err) => {
              err && err.code !== 'ENOENT' ? callback(err) : callback();
            });
          });
        } else {
          // Check if file exists - throw EEXIST if it does
          queue.defer((callback) => {
            fs.stat(fullPath, (err) => {
              if (!err) {
                const existsErr = new Error(`EEXIST: file already exists, open '${fullPath}'`) as NodeJS.ErrnoException;
                existsErr.code = 'EEXIST';
                existsErr.path = fullPath;
                return callback(existsErr);
              }
              // ENOENT means file doesn't exist - that's what we want
              if (err.code === 'ENOENT') return callback();
              // Other errors should be reported
              callback(err);
            });
          });
        }
        queue.defer((cb) => mkdirp(path.dirname(fullPath), (err) => cb(err)));
        queue.defer((this as unknown as AbstractFileEntry)._writeFile.bind(this, fullPath, options));
        queue.defer((cb) => waitForAccess(fullPath, cb));
        queue.defer((cb) => chmod(fullPath, this, options as ExtractOptions, (err) => cb(err)));
        queue.defer((cb) => chown(fullPath, this, options as ExtractOptions, (err) => cb(err)));
        queue.defer((cb) => utimes(fullPath, this, options as ExtractOptions, (err) => cb(err)));
        queue.await(callback);
      } catch (err) {
        callback(err as Error);
      }
      return;
    }

    return new Promise((resolve, reject) => this.create(dest, options as ExtractOptions, (err?: Error | null) => (err ? reject(err) : resolve(true))));
  }

  destroy() {}
}
