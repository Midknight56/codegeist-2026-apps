import { describe, expect, it } from 'vitest';
import { projectPageUrl } from '../static/desk/src/open';

const ID = 'ari:cloud:ecosystem::extension/a9e2dd8b-05b7-47e1-a3cd-0fc3425ce74a/b2553f9a-fda0-4a95-b65a-e4cb40099864/static/start';

describe('the address of the app inside the new project', () => {
  it('is built from the ids the app runs under', () => {
    expect(projectPageUrl(ID, 'FPDEMO')).toBe('/jira/software/projects/FPDEMO/apps/a9e2dd8b-05b7-47e1-a3cd-0fc3425ce74a/b2553f9a-fda0-4a95-b65a-e4cb40099864');
    expect(projectPageUrl(ID, 'FPDEMO')).not.toContain('/c/'); // that address says "The view does not exist in this board"
  });
  it('gives nothing for a context it cannot read or a key that is not a key', () => {
    expect(projectPageUrl(undefined, 'FPDEMO')).toBeNull();
    expect(projectPageUrl('something else', 'FPDEMO')).toBeNull();
    expect(projectPageUrl(ID, '../x')).toBeNull();
  });
});
