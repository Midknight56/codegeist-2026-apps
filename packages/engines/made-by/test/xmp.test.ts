import { describe, it, expect } from 'vitest';
import { findXmpValue, readOriginMark } from '../src/index';

const enc = (s: string) => new TextEncoder().encode(s);
const packet = (inner: string) =>
  `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${inner}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
const base = 'http://cv.iptc.org/newscodes/digitalsourcetype/';

describe('XMP reader', () => {
  it('reads the attribute form', () => {
    const b = enc('\x89PNG....' + packet(`<rdf:Description Iptc4xmpExt:DigitalSourceType="${base}trainedAlgorithmicMedia"/>`) + '....');
    expect(findXmpValue(b, 'Iptc4xmpExt:DigitalSourceType')).toBe(base + 'trainedAlgorithmicMedia');
  });
  it('reads the resource form', () => {
    const b = enc(packet(`<Iptc4xmpExt:DigitalSourceType rdf:resource="${base}compositeSynthetic"/>`));
    expect(findXmpValue(b, 'Iptc4xmpExt:DigitalSourceType')).toBe(base + 'compositeSynthetic');
  });
  it('reads the element text form', () => {
    const b = enc(packet(`<Iptc4xmpExt:DigitalSourceType>${base}digitalCapture</Iptc4xmpExt:DigitalSourceType>`));
    expect(findXmpValue(b, 'Iptc4xmpExt:DigitalSourceType')).toBe(base + 'digitalCapture');
  });
  it('returns null when there is no packet or no tag', () => {
    expect(findXmpValue(enc('plain bytes'), 'Iptc4xmpExt:DigitalSourceType')).toBeNull();
    expect(findXmpValue(enc(packet('<rdf:Description a="b"/>')), 'Iptc4xmpExt:DigitalSourceType')).toBeNull();
  });
  it('maps a found mark to an origin suggestion', () => {
    const mk = (v: string) => readOriginMark(enc(packet(`<rdf:Description Iptc4xmpExt:DigitalSourceType="${base}${v}"/>`)));
    expect(mk('trainedAlgorithmicMedia')).toMatchObject({ found: true, suggests: 'made-ai' });
    expect(mk('compositeWithTrainedAlgorithmicMedia')).toMatchObject({ found: true, suggests: 'edited-ai' });
    expect(mk('compositeSynthetic')).toMatchObject({ found: true, suggests: 'edited-ai' });
    expect(mk('digitalCreation')).toMatchObject({ found: true, suggests: 'handmade' });
    expect(mk('humanEdits')).toMatchObject({ found: true, suggests: 'handmade' });
    expect(mk('digitalCapture')).toMatchObject({ found: true, suggests: 'handmade' });
    expect(mk('somethingNew')).toMatchObject({ found: true, suggests: null });
  });
  it('never says "not AI"', () => {
    const none = readOriginMark(enc('no mark here'));
    expect(none).toEqual({ found: false, value: null, suggests: null, message: 'No origin mark in this file.' });
    const found = readOriginMark(enc(packet(`<rdf:Description Iptc4xmpExt:DigitalSourceType="${base}digitalCreation"/>`)));
    expect(found.message).toBe('An origin mark was found: made by hand.');
    for (const m of [none.message, found.message]) expect(m.toLowerCase()).not.toContain('not ai');
  });
});
