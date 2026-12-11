import type { Declaration, Person, Rules } from './types';
import { DEFAULT_RULES } from './types';
import type { ApprovalRecord } from './lookback';

export interface SampleRequest {
  key: string;
  summary: string;
  counterparty: string;
  approvers: string[];
  groupMembers: string[];
  needed: number;
}

export interface Cast {
  today: string;
  firm: string;
  rules: Rules;
  people: Person[];
  names: Record<string, string>;
  keepers: string[];
  declarations: Declaration[];
  deputies: Record<string, string[]>;
  requests: SampleRequest[];
  approvals: ApprovalRecord[];
  round: { person: string; at: string; nothingNew: boolean }[];
}

/**
 * Marlow and Finch, a made up firm: 8 people, 6 declarations and 41 approvals this quarter (plan 06 section 13).
 * Priya is the keeper. Three of the 41 approvals were made by a person with a declared interest.
 */
export function sampleCast(): Cast {
  const people: Person[] = [
    { id: 'dana', name: 'Dana' }, { id: 'omar', name: 'Omar' }, { id: 'lena', name: 'Lena' }, { id: 'ines', name: 'Ines' },
    { id: 'priya', name: 'Priya' }, { id: 'tomas', name: 'Tomas' }, { id: 'rosa', name: 'Rosa' }, { id: 'marc', name: 'Marc' },
  ];
  const declarations: Declaration[] = [
    { id: 'dec-1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03' },
    { id: 'dec-2', person: 'omar', counterparty: 'Harbour Catering', otherNames: [], kind: 'relative', since: '2026-02-10', note: 'A sibling works there' },
    { id: 'dec-3', person: 'ines', counterparty: 'Harbour Catering Co', otherNames: ['Harbour Catering Group'], kind: 'outside-business', since: '2026-04-01' },
    { id: 'dec-4', person: 'priya', counterparty: 'Harbour Catering', otherNames: [], kind: 'paid-by', since: '2026-04-20' },
    { id: 'dec-5', person: 'tomas', counterparty: 'Acme', otherNames: [], kind: 'ownership', share: 15, since: '2026-01-20', noted: { reason: 'The shares are held in a blind trust', by: 'priya', at: '2026-01-25' } },
    { id: 'dec-6', person: 'rosa', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 4, since: '2026-05-02' },
  ];
  const requests: SampleRequest[] = [
    { key: 'SO-1', summary: 'New supplier: Northwind', counterparty: 'Northwind Ltd', approvers: ['dana', 'omar'], groupMembers: ['dana', 'omar'], needed: 1 },
    { key: 'SO-2', summary: 'Catering contract', counterparty: 'Harbour Catering', approvers: ['omar', 'ines', 'lena'], groupMembers: ['omar', 'ines', 'lena'], needed: 2 },
    { key: 'SO-3', summary: 'New supplier: Acme', counterparty: 'Acme Ltd', approvers: ['tomas', 'marc'], groupMembers: ['tomas', 'marc'], needed: 1 },
  ];

  // 41 approvals, 1 October to 6 December 2026. Three were made with a declared interest open on that day.
  const vendors = ['Lakeside Print', 'Maple Office Supplies', 'Copper Cloud', 'Tidewater Logistics', 'Granite Legal', 'Cedar Cleaning', 'Willow Travel', 'Ridgeline Security', 'Orchard Insurance', 'Summit Training'];
  const approvers = ['lena', 'marc', 'omar', 'dana', 'ines', 'tomas'];
  const approvals: ApprovalRecord[] = [];
  const add = (counterparty: string, person: string, day: string) =>
    approvals.push({ requestKey: `SO-${100 + approvals.length}`, counterparty, day, decisions: [{ person, decision: 'approved' }] });
  add('Northwind Ltd', 'dana', '2026-10-14'); // declared 12% on 3 Mar: flagged
  add('Harbour Catering', 'omar', '2026-11-02'); // declared a relative on 10 Feb: flagged
  add('Harbour Catering Co.', 'ines', '2026-11-20'); // declared an outside business on 1 Apr: flagged
  add('Northwind', 'rosa', '2026-10-20'); // 4% is under the threshold: not flagged
  add('Acme Ltd', 'tomas', '2026-11-10'); // noted, does not block: not flagged
  for (let i = 0; approvals.length < 41; i++) {
    const day = new Date(Date.UTC(2026, 9, 1 + ((i * 37) % 66))).toISOString().slice(0, 10);
    add(vendors[i % vendors.length], approvers[i % approvers.length], day);
  }
  return {
    today: '2026-12-06',
    firm: 'Marlow and Finch',
    rules: DEFAULT_RULES,
    people,
    names: Object.fromEntries(people.map((p) => [p.id, p.name])),
    keepers: ['priya'],
    declarations,
    deputies: {},
    requests,
    approvals,
    round: [
      { person: 'dana', at: '2026-12-01', nothingNew: false }, { person: 'omar', at: '2026-12-01', nothingNew: false },
      { person: 'lena', at: '2026-12-02', nothingNew: true }, { person: 'ines', at: '2026-12-02', nothingNew: false },
      { person: 'priya', at: '2026-12-03', nothingNew: false }, { person: 'tomas', at: '2026-12-03', nothingNew: false },
    ],
  };
}
