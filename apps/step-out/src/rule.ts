/** The workflow rule's expression, as the manifest holds it (a test keeps the two equal). */
export const RULE_EXPRESSION = "issue.properties['stepout.excluded'] == null || !issue.properties['stepout.excluded'].includes(user.accountId)";

/** The same expression asked about one named person, for Jira's expression check where no person is making the change. */
export function ruleAs(accountId: string): string {
  if (!/^[A-Za-z0-9:-]{1,128}$/.test(accountId)) throw new Error('Not an account id');
  return RULE_EXPRESSION.replace('user.accountId', `'${accountId}'`);
}
