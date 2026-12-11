import type { Question } from './types';

const b = (id: string, text: string): Question => ({ id, store: id.split('.')[0] as Question['store'], text, kind: 'bool' });
const t = (id: string, text: string): Question => ({ id, store: id.split('.')[0] as Question['store'], text, kind: 'text' });
const n = (id: string, text: string): Question => ({ id, store: id.split('.')[0] as Question['store'], text, kind: 'number' });
const l = (id: string, text: string): Question => ({ id, store: id.split('.')[0] as Question['store'], text, kind: 'list' });
const c = (id: string, text: string, choices: string[]): Question => ({ id, store: id.split('.')[0] as Question['store'], text, kind: 'choice', choices });

export const QUESTIONS: Question[] = [
  b('apple.hasLogin', 'Does the app have a login?'),
  b('apple.demoLogin', 'Is a demo login filled in under App Review Information?'),
  l('apple.bgModesJustified', 'Background modes you can justify (one per line)'),
  l('apple.bundleIds', 'Every bundle id this app has on the store (one per line)'),
  b('apple.thirdPartyLogin', 'Does the app offer a third party login?'),
  b('apple.appleLogin', "Does it also offer the store's own login?"),
  b('apple.accountCreation', 'Can a user create an account in the app?'),
  b('apple.accountDeletion', 'Can a user delete the account inside the app?'),
  n('apple.screenshots', 'How many screenshots are attached?'),
  b('apple.ageAnswered', 'Are the age rating questions answered?'),
  c('apple.userContent', 'Can something a user types or picks end up in front of a different user?', ['none', 'private', 'public']),
  b('apple.reportControl', 'Is there a report control on screen?'),
  b('apple.blockControl', 'Is there a block control on screen?'),
  b('apple.contactLink', 'Is contact information published for users?'),
  b('apple.hasSubscriptions', 'Does the app sell subscriptions?'),
  b('apple.paywallLinks', 'Do terms and privacy links show on the paywall?'),

  c('google.formFactor', 'What does the app run on?', ['phone', 'wear', 'auto']),
  b('google.dataFormAnswered', 'Is the data safety form answered?'),
  b('google.dataFormAds', 'Does the data form declare ad data?'),
  b('google.dataFormAnalytics', 'Does the data form declare analytics data?'),
  t('google.privacyUrl', 'Privacy policy link'),
  b('google.accountCreation', 'Can a user create an account in the app?'),
  b('google.deletionInApp', 'Can a user start account deletion in the app?'),
  t('google.deletionUrl', 'Web link to ask for account deletion'),
  n('google.lastVersionCode', 'Version code of the last release you sent'),

  n('amazon.lastVersionCode', 'Version code of the last release you sent'),
  c('amazon.fireOs', 'Oldest device system version you target', ['6', '7', '8', '14', '16']),

  t('headset.engineVersion', 'Engine version of this build'),
  l('headset.supportedEngineVersions', 'Engine versions the store supports now (one per line)'),
  t('headset.sdkVersion', 'Kit version of this build'),
  l('headset.supportedSdkVersions', 'Kit versions the store supports now (one per line)'),
  l('headset.permissionsNeeded', 'Permissions the app really needs (one per line)'),
  t('headset.privacyUrl', 'Privacy policy link'),
  n('headset.trailerSeconds', 'Trailer length in seconds'),
  n('headset.screenshots', 'How many screenshots are attached?'),
  n('headset.obbBytes', 'Size of the expansion file in bytes (0 if none)'),

  c('pc.aiShipped', 'Does shipped content come from AI tools?', ['yes', 'no']),
  t('pc.aiShippedDetail', 'Describe the AI content that ships'),
  b('pc.liveModel', 'Does the game call a live model while it runs?'),
  t('pc.guardrailText', 'What guardrails sit on the live model?'),
  b('pc.survey1', 'Content survey part 1 answered'),
  b('pc.survey2', 'Content survey part 2 answered'),
  b('pc.survey3', 'Content survey part 3 answered'),
  n('pc.gameplayShots', 'Screenshots tagged as gameplay'),
  n('pc.trailers', 'Trailers uploaded'),
  l('pc.platforms', 'Platforms the game supports (one per line)'),
  l('pc.sysReqPlatforms', 'Platforms with system requirements filled in (one per line)'),
  b('pc.buildLive', 'Is a build live on the default branch?'),

  t('microsoft.title', 'Product title'),
  b('microsoft.usesData', 'Does the product access or send personal information?'),
  t('microsoft.privacyUrl', 'Privacy policy link'),
  l('microsoft.languagesDeclared', 'Languages declared (one per line)'),
  l('microsoft.languagesWithText', 'Languages with a description (one per line)'),
  b('microsoft.inputDevicesNamed', 'Does the description name the input devices?'),
  b('microsoft.isGame', 'Is the product a game?'),
  b('microsoft.hasPurchases', 'Does it sell digital goods?'),
  b('microsoft.usesStorePurchaseApi', 'Do all purchases use the store purchase kit?'),

  b('itch.usesAi', 'Does the project hold material made with generative AI?'),
  b('itch.aiTagOn', 'Is the AI disclosure tag on?'),
  c('itch.projectType', 'Project type', ['game', 'asset', 'soundtrack', 'physical', 'comic', 'book', 'other']),
  t('itch.description', 'Project description'),
  b('itch.automatedPages', 'Were pages made by an automated system?'),

  t('marketplace.name', 'App name'),
  b('marketplace.logo', 'Is a logo attached?'),
  b('marketplace.banner', 'Is a banner attached?'),
  n('marketplace.screenshots', 'How many screenshots are attached?'),
  t('marketplace.privacyUrl', 'Privacy policy link'),
  t('marketplace.contactEmail', 'Contact email'),
  t('marketplace.docsUrl', 'Documentation link'),
  t('marketplace.listingText', 'Listing text'),
  l('marketplace.scopesNeeded', 'Scopes the app really needs (one per line)'),
];

export const QUESTION_BY_ID: Record<string, Question> = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
