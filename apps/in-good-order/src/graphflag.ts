/**
 * The Teamwork Graph read is built and tested against stand-ins, but Atlassian's gateway refused every query on the live sites
 * ("DataFetchingException: Permission checks are temporarily unavailable"). So it is OFF in the shipped app: no query is sent, and no
 * screen or answer mentions the Graph. The app asks for no Graph permission in its manifest. To try it, add the read:graph scopes back to the
 * manifest and set the environment variable CG_GRAPH to 1.
 */
export const graphOn = (): boolean => process.env.CG_GRAPH === '1';
