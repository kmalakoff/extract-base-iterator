# Changelog

All notable changes to extract-base-iterator are documented here.

## [3.5.4] - 2026-12-29

### Added

- Export `createWriteStreamCloser(writeStream)`: returns a function that destroys an `fs.WriteStream` and calls back once it has closed, including on Node 0.10-0.12 when the file is still opening.

## [3.5.3] - 2026-12-29

### Fixed

- Importing the ES module build from node -e, node -p or a script piped to Node no longer resolves files and dependencies from the current directory (or crashes); it now behaves as it does from a script file.

## [3.5.2] - 2026-12-28

### Fixed

- Entries are rejected with `ETRAVERSAL` when any existing folder in their path below the destination is a symlink, and hard links to symlinks are rejected. Entry paths and hard link targets containing `..` are rejected, and symlink targets may only have `..` at their start and must resolve inside the destination. An archive that puts entries below a symlinked folder of its own (for example `lib -> lib64`, then `lib/x`) is now refused, as node-tar refuses it. Entries must be created one at a time.
- Reported by F1Security Team HLML (@HLMLSAMDO).

## [3.5.0] - 2026-11-23

### Added

- Export `destroyStream(stream, err?)` and `tmpdir()` (with `os-shim` fallback on Node 0.8) from the package root.

### Fixed

- `allocBuffer(0)`, `allocBufferUnsafe(0)`, and `bufferConcat([])` no longer emit Node's `DEP0005` deprecation warning on Node 10 and later.
- `getMaxBufferLength()` now reads the runtime's actual buffer limit from `buffer.constants.MAX_LENGTH` / `buffer.kMaxLength`.
- `chown` now uses the same Windows/MSYS/Cygwin detection as `SymbolicLinkEntry`.
