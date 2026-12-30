import assert from 'assert';
import { createWriteStreamCloser } from 'extract-base-iterator';
import fs from 'fs';
import { safeRm } from 'fs-remove-compat';
import mkdirp from 'mkdirp-classic';
import path from 'path';

import { TMP_DIR } from '../../lib/constants.ts';
import waitFor from '../../lib/wait-for.ts';

const DIR = path.join(TMP_DIR, 'write-stream-closer');

function assertClosed(fd: number | null) {
  if (fd !== null) assert.throws(() => fs.fstatSync(fd), /EBADF/);
}

describe('createWriteStreamCloser', () => {
  beforeEach((done) => {
    safeRm(DIR, () => {
      mkdirp.sync(DIR);
      done();
    });
  });
  after((done) => safeRm(DIR, done));

  it('should close a stream whose file is still opening', (done) => {
    const writeStream = fs.createWriteStream(path.join(DIR, 'pending'));
    const close = createWriteStreamCloser(writeStream);
    let fd: number | null = null;
    writeStream.once('open', (opened: number) => {
      fd = opened;
    });

    let closed = false;
    close(() => {
      assertClosed(fd);
      closed = true;
    });
    // Holds the run open: a callback that never arrives would otherwise end it as a pass
    waitFor('the pending stream to close', () => closed || undefined, done);
  });

  it('should close an open stream', (done) => {
    const writeStream = fs.createWriteStream(path.join(DIR, 'open'));
    const close = createWriteStreamCloser(writeStream);

    writeStream.once('open', (fd: number) => {
      close(() => {
        assertClosed(fd);
        done();
      });
    });
  });

  it('should call back at once when the stream has already closed', (done) => {
    const writeStream = fs.createWriteStream(path.join(DIR, 'closed'));
    const close = createWriteStreamCloser(writeStream);

    writeStream.once('close', () => {
      let called = false;
      close(() => {
        called = true;
      });
      assert.ok(called);
      done();
    });
    writeStream.end('data');
  });
});
