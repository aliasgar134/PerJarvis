import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_FILE_BYTES, normalizeDirection, safeStorageKey, validateFileUpload, validateFileName } from '../lib/files/storage.ts';

test('validateFileName rejects paths, control characters, and bad lengths', () => {
  assert.equal(validateFileName('report.pdf'), 'report.pdf');
  assert.equal(validateFileName('  notes.txt  '), 'notes.txt');
  assert.equal(validateFileName('../escape'), null);
  assert.equal(validateFileName('a/b'), null);
  assert.equal(validateFileName(''), null);
  assert.equal(validateFileName('x'.repeat(256)), null);
  assert.equal(validateFileName(123), null);
});

test('validateFileUpload enforces size and content-type bounds', () => {
  const ok = validateFileUpload({ filename: 'photo.jpg', contentType: 'image/jpeg', sizeBytes: 1024 });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.filename, 'photo.jpg');
    assert.equal(ok.sizeBytes, 1024);
  }
  assert.equal(validateFileUpload({ filename: 'big.bin', contentType: 'application/octet-stream', sizeBytes: MAX_FILE_BYTES + 1 }).ok, false);
  assert.equal(validateFileUpload({ filename: '../x', contentType: 'text/plain', sizeBytes: 10 }).ok, false);
  assert.equal(validateFileUpload({ filename: 'x', contentType: 'a'.repeat(200), sizeBytes: 10 }).ok, false);
  assert.equal(validateFileUpload({ filename: 'x', contentType: 'text/plain', sizeBytes: -5 }).ok, false);
  assert.equal(validateFileUpload({ filename: 'x', contentType: 'text/plain', sizeBytes: 'ten' as unknown as number }).ok, false);
});

test('safeStorageKey keeps each user under their own prefix', () => {
  assert.equal(safeStorageKey('user-1', 'file-9'), 'user-1/file-9');
  // Path/control characters (including dots) collapse to underscores so the key stays flat.
  assert.equal(safeStorageKey('user/../2', 'file@1'), 'user____2/file_1');
});

test('normalizeDirection only allows upload or download', () => {
  assert.equal(normalizeDirection('upload'), 'upload');
  assert.equal(normalizeDirection('download'), 'download');
  assert.equal(normalizeDirection('delete'), null);
  assert.equal(normalizeDirection('UPLOAD'), null);
});
