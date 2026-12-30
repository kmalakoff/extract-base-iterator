import assert from 'assert';
import fs from 'fs';
import { safeRm } from 'fs-remove-compat';
import mkdirp from 'mkdirp-classic';
import path from 'path';
import url from 'url';
import DirectoryEntry from '../../src/directory-entry.ts';
import FileEntry from '../../src/file-entry.ts';
import LinkEntry from '../../src/link-entry.ts';
import SymbolicLinkEntry from '../../src/symbolic-link-entry.ts';

const __dirname = path.dirname(typeof __filename !== 'undefined' ? __filename : url.fileURLToPath(import.meta.url));
const TMP_DIR = path.join(__dirname, '..', '..', '.tmp-symlink-escape-test');
const DEST = path.join(TMP_DIR, 'dest');
const attrs = () => ({ mode: 0o644, mtime: Date.now() });

class TestFileEntry extends FileEntry {
  _writeFile(fullPath: string, _options: object, callback: (err?: Error | null) => void) {
    fs.writeFile(fullPath, 'x', callback);
  }
}

// b/l -> ../.. : a symlink already on disk (an earlier extraction, another tool) that leaves the destination
function plantEscape(done: (err?: Error | null) => void) {
  try {
    fs.mkdirSync(path.join(DEST, 'b'));
    fs.symlinkSync(path.join('..', '..'), path.join(DEST, 'b', 'l'));
    done();
  } catch (err) {
    done(err as Error);
  }
}

describe('symlink escape', () => {
  beforeEach((done) => {
    safeRm(TMP_DIR, () => mkdirp(DEST, done));
  });
  afterEach((done) => {
    safeRm(TMP_DIR, done);
  });

  it('file entry cannot be written through a symlink that leaves the destination', (done) => {
    plantEscape((err) => {
      if (err) return done(err);
      new TestFileEntry({ ...attrs(), path: 'b/l/escaped-file.txt' }).create(DEST, {}, (_err) => {
        assert.ok(!fs.existsSync(path.join(TMP_DIR, 'escaped-file.txt')), 'file escaped dest');
        done();
      });
    });
  });

  it('directory entry cannot be created through a symlink that leaves the destination', (done) => {
    plantEscape((err) => {
      if (err) return done(err);
      new DirectoryEntry({ ...attrs(), mode: 0o755, path: 'b/l/escaped-dir' }).create(DEST, {}, (_err) => {
        assert.ok(!fs.existsSync(path.join(TMP_DIR, 'escaped-dir')), 'directory escaped dest');
        done();
      });
    });
  });

  it('symlink entry cannot be created through a symlink that leaves the destination', (done) => {
    plantEscape((err) => {
      if (err) return done(err);
      new SymbolicLinkEntry({ ...attrs(), path: 'b/l/escaped-link', linkpath: 'x' }).create(DEST, {}, (_err) => {
        let escaped = true;
        try {
          fs.lstatSync(path.join(TMP_DIR, 'escaped-link'));
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
          escaped = false;
        }
        assert.ok(!escaped, 'symlink escaped dest');
        done();
      });
    });
  });

  it('hard link entry cannot link a file outside the destination', (done) => {
    fs.writeFileSync(path.join(TMP_DIR, 'secret.txt'), 'secret');
    plantEscape((err) => {
      if (err) return done(err);
      new LinkEntry({ ...attrs(), path: 'stolen.txt', linkpath: 'b/l/secret.txt' }).create(DEST, {}, (_err) => {
        assert.ok(!fs.existsSync(path.join(DEST, 'stolen.txt')), 'hard link to outside file created');
        done();
      });
    });
  });

  it('hard link entry cannot be created through a symlink that leaves the destination', (done) => {
    fs.writeFileSync(path.join(DEST, 'inside.txt'), 'inside');
    plantEscape((err) => {
      if (err) return done(err);
      new LinkEntry({ ...attrs(), path: 'b/l/escaped-hard', linkpath: 'inside.txt' }).create(DEST, {}, (_err) => {
        assert.ok(!fs.existsSync(path.join(TMP_DIR, 'escaped-hard')), 'hard link escaped dest');
        done();
      });
    });
  });

  it('a chain of symlink entries cannot be built to leave the destination', (done) => {
    // d/a -> .. is the destination, so d/a/b/l -> ../.. looks like it stays inside lexically but is the parent of dest
    new SymbolicLinkEntry({ ...attrs(), path: 'd/a', linkpath: '..' }).create(DEST, {}, (err) => {
      if (err) return done(err);
      fs.mkdirSync(path.join(DEST, 'b'));
      new SymbolicLinkEntry({ ...attrs(), path: 'd/a/b/l', linkpath: '../..' }).create(DEST, {}, (err2) => {
        assert.ok(err2 && (err2 as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');
        done();
      });
    });
  });

  it('file entry cannot be written through a dangling symlink that points outside the destination', (done) => {
    fs.symlinkSync(path.join('..', 'dangling-target.txt'), path.join(DEST, 'dangling'));
    new TestFileEntry({ ...attrs(), path: 'dangling' }).create(DEST, {}, (err) => {
      assert.ok(err, 'expected an error');
      assert.ok(!fs.existsSync(path.join(TMP_DIR, 'dangling-target.txt')), 'file escaped dest');
      done();
    });
  });

  it('hard link entry cannot copy a symlink to a place where it leaves the destination', (done) => {
    // d/a/b/up -> ../.. is the destination; a hard link copy at the top of dest would point above it
    fs.mkdirSync(path.join(DEST, 'a'));
    fs.mkdirSync(path.join(DEST, 'a', 'b'));
    new SymbolicLinkEntry({ ...attrs(), path: 'a/b/up', linkpath: '../..' }).create(DEST, {}, (err) => {
      if (err) return done(err);
      new LinkEntry({ ...attrs(), path: 'top', linkpath: 'a/b/up' }).create(DEST, {}, (err2) => {
        assert.ok(err2 && (err2 as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');
        done();
      });
    });
  });

  describe('force does not delete a file outside the destination', () => {
    const VICTIM = path.join(TMP_DIR, 'victim.txt');
    const refused = (err?: Error | null) => assert.ok(err && (err as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');

    beforeEach(() => {
      fs.writeFileSync(VICTIM, 'keep');
      fs.symlinkSync('..', path.join(DEST, 'esc'));
    });

    it('file entry', (done) => {
      new TestFileEntry({ ...attrs(), path: 'esc/victim.txt' }).create(DEST, { force: true }, (err) => {
        refused(err);
        assert.ok(fs.existsSync(VICTIM), 'outside file deleted');
        done();
      });
    });

    it('symlink entry', (done) => {
      new SymbolicLinkEntry({ ...attrs(), path: 'esc/victim.txt', linkpath: 'x' }).create(DEST, { force: true }, (err) => {
        refused(err);
        assert.ok(fs.existsSync(VICTIM), 'outside file deleted');
        done();
      });
    });

    it('hard link entry', (done) => {
      fs.writeFileSync(path.join(DEST, 'src.txt'), 'x');
      new LinkEntry({ ...attrs(), path: 'esc/victim.txt', linkpath: 'src.txt' }).create(DEST, { force: true }, (err) => {
        refused(err);
        assert.ok(fs.existsSync(VICTIM), 'outside file deleted');
        done();
      });
    });
  });

  it('entries below a symlinked folder inside the destination are refused', (done) => {
    fs.mkdirSync(path.join(DEST, 'real'));
    fs.symlinkSync('real', path.join(DEST, 'via'));
    new TestFileEntry({ ...attrs(), path: 'via/file.txt' }).create(DEST, {}, (err) => {
      assert.ok(err && (err as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');
      assert.ok(!fs.existsSync(path.join(DEST, 'real', 'file.txt')));
      done();
    });
  });

  it('a hard link to a symlink is refused', (done) => {
    fs.writeFileSync(path.join(DEST, 'src.txt'), 'x');
    fs.symlinkSync('src.txt', path.join(DEST, 'sym'));
    new LinkEntry({ ...attrs(), path: 'h', linkpath: 'sym' }).create(DEST, {}, (err) => {
      assert.ok(err && (err as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');
      assert.ok(!fs.existsSync(path.join(DEST, 'h')));
      done();
    });
  });

  it('a symlink and a hard link inside the destination still work', (done) => {
    fs.mkdirSync(path.join(DEST, 'sub'));
    fs.writeFileSync(path.join(DEST, 'sub', 'src.txt'), 'x');
    new SymbolicLinkEntry({ ...attrs(), path: 'sub/s', linkpath: 'src.txt' }).create(DEST, {}, (err) => {
      if (err) return done(err);
      new LinkEntry({ ...attrs(), path: 'sub/h', linkpath: 'sub/src.txt' }).create(DEST, {}, (err2) => {
        if (err2) return done(err2);
        assert.ok(fs.lstatSync(path.join(DEST, 'sub', 's')).isSymbolicLink());
        assert.equal(fs.readFileSync(path.join(DEST, 'sub', 'h'), 'utf8'), 'x');
        done();
      });
    });
  });

  it('a symlink to a directory inside the destination can be created but not written through', (done) => {
    fs.mkdirSync(path.join(DEST, 'sub'));
    new SymbolicLinkEntry({ ...attrs(), path: 'ok', linkpath: 'sub' }).create(DEST, {}, (err) => {
      if (err) return done(err);
      new TestFileEntry({ ...attrs(), path: 'ok/file.txt' }).create(DEST, {}, (err2) => {
        assert.ok(err2 && (err2 as NodeJS.ErrnoException).code === 'ETRAVERSAL', 'expected ETRAVERSAL');
        assert.ok(!fs.existsSync(path.join(DEST, 'sub', 'file.txt')));
        done();
      });
    });
  });

  describe('entry validation', () => {
    const code = (err?: Error | null) => err && (err as NodeJS.ErrnoException).code;

    it('d/up -> .. is allowed, then x -> d/up/.. is refused', (done) => {
      new SymbolicLinkEntry({ ...attrs(), path: 'd/up', linkpath: '..' }).create(DEST, {}, (err) => {
        if (err) return done(err);
        new SymbolicLinkEntry({ ...attrs(), path: 'x', linkpath: 'd/up/..' }).create(DEST, {}, (err2) => {
          assert.equal(code(err2), 'ETRAVERSAL');
          assert.ok(!fs.existsSync(path.join(DEST, 'x')));
          done();
        });
      });
    });

    it("an entry path containing '..' is refused", (done) => {
      new TestFileEntry({ ...attrs(), path: 'a/../x' }).create(DEST, {}, (err) => {
        assert.equal(code(err), 'ETRAVERSAL');
        assert.ok(!fs.existsSync(path.join(DEST, 'x')));
        done();
      });
    });

    it("a hard link target containing '..' is refused", (done) => {
      fs.mkdirSync(path.join(DEST, 'a'));
      fs.writeFileSync(path.join(DEST, 'x'), 'x');
      new LinkEntry({ ...attrs(), path: 'h', linkpath: 'a/../x' }).create(DEST, {}, (err) => {
        assert.equal(code(err), 'ETRAVERSAL');
        assert.ok(!fs.existsSync(path.join(DEST, 'h')));
        done();
      });
    });

    it("a symlink target starting with '..' that stays inside the destination is allowed", (done) => {
      fs.mkdirSync(path.join(DEST, 'a'));
      fs.mkdirSync(path.join(DEST, 'sibling'));
      new SymbolicLinkEntry({ ...attrs(), path: 'a/l', linkpath: '../sibling' }).create(DEST, {}, (err) => {
        if (err) return done(err);
        assert.equal(fs.readlinkSync(path.join(DEST, 'a', 'l')), path.join('..', 'sibling'));
        done();
      });
    });

    it("a symlink target starting with '..' that leaves the destination is refused", (done) => {
      new SymbolicLinkEntry({ ...attrs(), path: 'l', linkpath: '../sibling' }).create(DEST, {}, (err) => {
        assert.equal(code(err), 'ETRAVERSAL');
        done();
      });
    });

    it("a backslash cannot hide '..' after a named part", (done) => {
      new SymbolicLinkEntry({ ...attrs(), path: 'l', linkpath: 'a\\..\\..' }).create(DEST, {}, (err) => {
        assert.equal(code(err), 'ETRAVERSAL');
        new SymbolicLinkEntry({ ...attrs(), path: 'm', linkpath: '.\\../..' }).create(DEST, {}, (err2) => {
          assert.equal(code(err2), 'ETRAVERSAL');
          new TestFileEntry({ ...attrs(), path: 'a\\..\\x' }).create(DEST, {}, (err3) => {
            assert.equal(code(err3), 'ETRAVERSAL');
            done();
          });
        });
      });
    });
  });
});
