import { readApk, readIpa, readForgeManifest, type Context, type Answers } from '../src';
import { apkWithAds, ipaClean, sampleAnswers, fixDataFormAds, PRIVACY_URL, DELETE_URL } from '../src/fixtures';

export const NOW = new Date('2026-12-06T12:00:00Z');
const A = (value: string | number | boolean | string[]) => ({ value, answeredAt: '2026-12-01T10:00:00Z', by: 'test', version: '2.4.0' });

export const FORGE_MANIFEST = `
modules:
  action:
    - key: read-status
      name: Read status
      actionVerb: GET
      function: act
    - key: file-rejection
      name: File rejection
      actionVerb: CREATE
      function: act
  function:
    - key: act
      handler: index.handler
app:
  id: ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000
  runtime:
    name: nodejs24.x
  rovo:
    tag: firstpas
    description: test
permissions:
  scopes:
    - read:jira-work
    - storage:app
`;

export function goodAnswers(): Answers {
  const base = fixDataFormAds(sampleAnswers(), new Date('2026-12-01T10:00:00Z'));
  const more: Record<string, string | number | boolean | string[]> = {
    'apple.userContent': 'none',
    'amazon.lastVersionCode': 230, 'amazon.fireOs': '14',
    'headset.engineVersion': '2026.1', 'headset.supportedEngineVersions': ['2025.3', '2026.1'],
    'headset.permissionsNeeded': ['android.permission.INTERNET'], 'headset.privacyUrl': PRIVACY_URL,
    'headset.trailerSeconds': 90, 'headset.screenshots': 5, 'headset.obbBytes': 0,
    'pc.aiShipped': 'no', 'pc.aiShippedDetail': '', 'pc.liveModel': false, 'pc.guardrailText': '', 'pc.survey1': true, 'pc.survey2': true, 'pc.survey3': true,
    'pc.gameplayShots': 6, 'pc.trailers': 1, 'pc.platforms': ['windows', 'linux'], 'pc.sysReqPlatforms': ['windows', 'linux'], 'pc.buildLive': true,
    'microsoft.title': 'Pocket Garden', 'microsoft.usesData': true, 'microsoft.privacyUrl': PRIVACY_URL,
    'microsoft.languagesDeclared': ['en', 'es'], 'microsoft.languagesWithText': ['en', 'es'], 'microsoft.inputDevicesNamed': true,
    'microsoft.isGame': true, 'microsoft.hasPurchases': true, 'microsoft.usesStorePurchaseApi': true,
    'itch.usesAi': false, 'itch.aiTagOn': false, 'itch.projectType': 'game', 'itch.description': 'A cosy garden game.', 'itch.automatedPages': false,
    'marketplace.name': 'Garden Helper for Jira', 'marketplace.logo': true, 'marketplace.banner': true, 'marketplace.screenshots': 3,
    'marketplace.privacyUrl': PRIVACY_URL, 'marketplace.contactEmail': 'hello@pocketgarden.example.invalid', 'marketplace.docsUrl': DELETE_URL,
    'marketplace.listingText': 'Tracks plants.', 'marketplace.scopesNeeded': ['read:jira-work', 'storage:app'],
  };
  for (const [k, v] of Object.entries(more)) base[k] = A(v);
  return base;
}

export async function goodContext(): Promise<Context> {
  const ios = await readIpa(ipaClean());
  ios.usageStrings.NSMicrophoneUsageDescription = 'Pocket Garden uses the microphone so you can record a voice note, for example a reminder to water the fern.';
  return {
    now: NOW,
    ios,
    android: await readApk(apkWithAds()),
    forge: readForgeManifest(FORGE_MANIFEST),
    answers: goodAnswers(),
    links: { [PRIVACY_URL]: 200, [DELETE_URL]: 200 },
  };
}

export const clone = <T>(x: T): T => structuredClone(x);
export const setAns = (c: Context, id: string, v: string | number | boolean | string[]) => { c.answers[id] = A(v); };
export const delAns = (c: Context, id: string) => { delete c.answers[id]; };
