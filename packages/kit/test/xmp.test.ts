import { describe, expect, it } from 'vitest';
import { findXmpValue } from '../src/files/xmp';

function wrapBinary(xmp: string): Uint8Array {
  const prefix = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x00, 0x00]);
  const body = new TextEncoder().encode(xmp);
  const suffix = new Uint8Array([0x00, 0xff, 0xd9]);
  const combined = new Uint8Array(prefix.length + body.length + suffix.length);
  combined.set(prefix, 0);
  combined.set(body, prefix.length);
  combined.set(suffix, prefix.length + body.length);
  return combined;
}

describe('findXmpValue', () => {
  it('reads values in element form from an XMP packet inside binary bytes', () => {
    const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType>
      <dc:creator>
        <rdf:Seq>
          <rdf:li>Ada &amp; Co</rdf:li>
        </rdf:Seq>
      </dc:creator>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

    const bytes = wrapBinary(xmp);
    expect(findXmpValue(bytes, 'Iptc4xmpExt:DigitalSourceType')).toBe(
      'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
    );
    expect(findXmpValue(bytes, 'dc:creator')).toBe('Ada & Co');
  });

  it('reads values in attribute form and rdf:resource form', () => {
    const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description
      xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture"
      xmp:CreatorTool='Studio Camera &quot;Pro&quot;'>
      <Iptc4xmpExt:AltSource rdf:resource="http://example.org/source"/>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>`;

    const bytes = wrapBinary(xmp);
    expect(findXmpValue(bytes, 'Iptc4xmpExt:DigitalSourceType')).toBe(
      'http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture',
    );
    expect(findXmpValue(bytes, 'xmp:CreatorTool')).toBe('Studio Camera "Pro"');
    expect(findXmpValue(bytes, 'Iptc4xmpExt:AltSource')).toBe('http://example.org/source');
  });

  it('returns null when tag or XMP packet is absent', () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(findXmpValue(bytes, 'Iptc4xmpExt:DigitalSourceType')).toBeNull();
  });
});
