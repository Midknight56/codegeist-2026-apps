// Behaviour held here: more file kinds.
import { describe, expect, it } from 'vitest';
import { readFile } from '../src';

const read = (file: string, text: string) => readFile(file, text).map((p) => `${p.product ?? p.productText} ${p.version}`);

describe('more files a team already has', () => {
  it('reads version files', () => {
    expect(read('.python-version', '3.9.2\n')).toEqual(['python 3.9.2']);
    expect(read('.ruby-version', 'ruby-3.1\n')).toEqual(['ruby 3.1']);
  });
  it('reads the go directive of a module file', () => {
    expect(read('go.mod', 'module x\n\ngo 1.21\n')).toEqual(['go 1.21']);
  });
  it('reads the images of a compose file', () => {
    expect(read('docker-compose.yml', 'services:\n  db:\n    image: postgres:13\n  cache:\n    image: redis:6.2-alpine\n  own:\n    build: .\n')).toEqual(['postgresql 13', 'redis 6.2']);
  });
  it('reads a component list in the CycloneDX form', () => {
    const bom = JSON.stringify({ bomFormat: 'CycloneDX', components: [{ type: 'platform', name: 'node', version: '18.19.0' }, { type: 'library', name: 'lodash', version: '4.17.21' }, { type: 'library', name: 'express', version: '4.18.2' }] });
    expect(read('bom.json', bom)).toEqual(['nodejs 18.19.0', 'express 4.18.2']);
  });
  it('still refuses what it cannot read, naming what it can', () => {
    expect(() => readFile('Cargo.toml', 'x')).toThrow(/go\.mod/);
  });
});
