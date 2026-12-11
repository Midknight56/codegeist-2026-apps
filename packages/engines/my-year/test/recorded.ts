// Recorded answers in the shape of Jira and Confluence REST answers. Made up for the tests.
export const ME = 'acc-sam';
export const OTHER = 'acc-lee';

export const searchAnswer = {
  issues: [
    { id: '10001', key: 'PG-1', fields: { summary: 'Rewrite billing export', created: '2026-01-05T09:00:00.000+0000', resolutiondate: '2026-02-10T16:00:00.000+0000', status: { name: 'Done' }, assignee: { accountId: ME }, reporter: { accountId: OTHER }, project: { key: 'PG' }, issuetype: { name: 'Story' } } },
    { id: '10002', key: 'PG-2', fields: { summary: 'Fix login timeout', created: '2026-03-01T09:00:00.000+0000', resolutiondate: '2026-03-04T16:00:00.000+0000', status: { name: 'Done' }, assignee: { accountId: ME }, reporter: { accountId: ME }, project: { key: 'PG' }, issuetype: { name: 'Bug' } } },
    { id: '10003', key: 'PG-3', fields: { summary: 'Help on the data model', created: '2026-04-01T09:00:00.000+0000', resolutiondate: null, status: { name: 'In Progress' }, assignee: { accountId: OTHER }, reporter: { accountId: OTHER }, project: { key: 'PG' }, issuetype: { name: 'Task' } } },
  ],
  nextPageToken: null as string | null,
};

const h = (created: string, author: string, items: { field: string; from?: string | null; to?: string | null; fromString?: string | null; toString?: string | null }[]) => ({ id: created, author: { accountId: author }, created, items });

/** PG-1: To Do, then In Progress (assigned to me) 10 Jan to 20 Jan, assigned to Lee 20 Jan to 25 Jan, back to me and In Progress to Done on 10 Feb. */
export const changelogAnswer = {
  issueChangeLogs: [
    {
      issueId: '10001',
      changeHistories: [
        h('2026-01-10T09:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]),
        h('2026-01-20T09:00:00.000+0000', ME, [{ field: 'assignee', from: ME, to: OTHER }]),
        h('2026-01-25T09:00:00.000+0000', OTHER, [{ field: 'assignee', from: OTHER, to: ME }]),
        h('2026-02-10T16:00:00.000+0000', ME, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }]),
      ],
    },
    {
      issueId: '10002',
      changeHistories: [
        h('2026-03-01T10:00:00.000+0000', ME, [{ field: 'status', fromString: 'To Do', toString: 'Review' }]),
        h('2026-03-04T16:00:00.000+0000', ME, [{ field: 'status', fromString: 'Review', toString: 'Done' }]),
      ],
    },
  ],
  nextPageToken: null as string | null,
};

export const commentsAnswer = (author: string) => ({
  comments: [
    { id: '1', author: { accountId: author }, created: '2026-04-02T10:00:00.000+0000', body: 'x' },
    { id: '2', author: { accountId: OTHER }, created: '2026-04-03T10:00:00.000+0000', body: 'y' },
  ],
});

export const worklogsAnswer = {
  worklogs: [
    { id: '1', author: { accountId: ME }, started: '2026-02-01T09:00:00.000+0000', timeSpentSeconds: 7200 },
    { id: '2', author: { accountId: OTHER }, started: '2026-02-01T09:00:00.000+0000', timeSpentSeconds: 3600 },
    { id: '3', author: { accountId: ME }, started: '2025-12-31T09:00:00.000+0000', timeSpentSeconds: 1800 },
  ],
};

export const cqlAnswer = {
  results: [
    { content: { id: '81', title: 'Billing export design', _links: { webui: '/spaces/PG/pages/81' } }, lastModified: '2026-02-12T10:00:00.000Z', createdDate: '2026-02-01T10:00:00.000Z' },
    { content: { id: '82', title: 'On call notes', _links: { webui: '/spaces/PG/pages/82' } }, lastModified: '2026-07-12T10:00:00.000Z', createdDate: '2026-07-01T10:00:00.000Z' },
  ],
};
