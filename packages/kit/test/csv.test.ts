import { describe, expect, it } from 'vitest';
import { sniffCsv } from '../src/files/csv';

describe('sniffCsv', () => {
  it('detects comma-delimited CSV with quoted fields', () => {
    const csv = [
      'ID,Name,Role',
      '1,"Lovelace, Ada",Engineer',
      '2,"Turing, Alan",Lead',
    ].join('\n');

    expect(sniffCsv(csv)).toEqual({
      delimiter: ',',
      headerRow: 0,
      columns: ['ID', 'Name', 'Role'],
    });
  });

  it('detects semicolon-delimited CSV', () => {
    const csv = [
      'Account;Amount;Currency',
      'Ops;1200,50;EUR',
      'Sales;950,00;EUR',
    ].join('\r\n');

    expect(sniffCsv(csv)).toEqual({
      delimiter: ';',
      headerRow: 0,
      columns: ['Account', 'Amount', 'Currency'],
    });
  });

  it('detects tab-delimited TSV', () => {
    const tsv = [
      'Key\tSummary\tStatus',
      'CG-1\tBuild kit\tDone',
      'CG-2\tAdd tests\tIn Progress',
    ].join('\n');

    expect(sniffCsv(tsv)).toEqual({
      delimiter: '\t',
      headerRow: 0,
      columns: ['Key', 'Summary', 'Status'],
    });
  });

  it('skips a summary block above the header row', () => {
    const csvWithSummary = [
      '\uFEFFExport Report',
      'Generated,2026-12-06',
      'Total rows,2',
      '',
      'Issue Key,Summary,Assignee,Points',
      'CG-10,Check meter,Ada,3',
      'CG-11,Check graph,Bob,5',
    ].join('\n');

    expect(sniffCsv(csvWithSummary)).toEqual({
      delimiter: ',',
      headerRow: 4,
      columns: ['Issue Key', 'Summary', 'Assignee', 'Points'],
    });
  });
});
