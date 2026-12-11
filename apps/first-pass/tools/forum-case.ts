// The App Review message of a public forum post (developer.apple.com/forums/thread/671725, read 9 Dec 2026) says the camera
// purpose string "doesn't sufficiently explain the use of the camera". The post does not show the poster's string, so the
// two texts below are stand-ins: the template text Xcode and many guides give, and a text with a purpose. The real A5 rule
// runs on each. Usage: npx vite-node apps/first-pass/tools/forum-case.ts
import { readIpa, runPacks } from '../../../packages/engines/first-pass/src';
import { ipaClean } from '../../../packages/engines/first-pass/src/fixtures';

const base = await readIpa(ipaClean());
const cases: [string, string][] = [
  ['stand-in 1: the template', 'Allow $(PRODUCT_NAME) to access your camera'],
  ['stand-in 2: the permission restated', 'The app needs access to your camera.'],
  ['stand-in 3: with a purpose', 'The app uses the camera so you can scan the barcode on a package, for example a plant label.'],
];
console.log('Rejection text on the forum: "...requests the user\'s consent to access the camera, but doesn\'t sufficiently explain the use of the camera in the purpose string."');
for (const [name, text] of cases) {
  const ios = { ...base, usageStrings: { NSCameraUsageDescription: text }, signals: { ...base.signals, permissionApis: [] } };
  const a5 = runPacks({ ios, answers: {}, links: {}, now: new Date('2026-12-09T00:00:00Z') } as any, ['apple']).find((r: any) => r.ruleId === 'A5' && !r.secondary)!;
  console.log(`${name}: "${text}" -> A5 ${a5.status === 'pass' ? 'passes' : `${a5.level}: ${a5.message}`}`);
}
