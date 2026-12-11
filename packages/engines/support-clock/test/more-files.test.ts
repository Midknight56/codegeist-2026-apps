// More project files, and an SPDX component list.
import { describe, expect, it } from 'vitest';
import { readFile } from '../src';

const read = (file: string, text: string) => readFile(file, text).map((p) => `${p.product} ${p.version}`);

describe('more project files', () => {
  it('reads the python a project asks for', () => {
    expect(read('pyproject.toml', '[project]\nname = "x"\nrequires-python = ">=3.9"\n')).toEqual(['python 3.9']);
  });
  it('reads the java a Maven project builds for', () => {
    expect(read('pom.xml', '<project><properties><java.version>11</java.version></properties></project>')).toEqual(['eclipse-temurin 11']);
  });
  it('reads the .NET a project targets', () => {
    expect(read('Api.csproj', '<Project><PropertyGroup><TargetFramework>net6.0</TargetFramework></PropertyGroup></Project>')).toEqual(['dotnet 6']);
  });
  it('reads the ruby and rails of a Gemfile', () => {
    expect(read('Gemfile', "ruby '3.1.4'\ngem 'rails', '~> 7.0'\n")).toEqual(['ruby 3.1.4', 'rails 7.0']);
  });
  it('reads an SPDX component list', () => {
    const bom = JSON.stringify({ spdxVersion: 'SPDX-2.3', packages: [{ name: 'node', versionInfo: '18.19.0' }, { name: 'left-pad', versionInfo: '1.3.0' }] });
    expect(read('sbom.spdx.json', bom)).toEqual(['nodejs 18.19.0']);
  });
});
