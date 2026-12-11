function indexOfAscii(haystack, needle, fromIndex = 0) {
    const nLen = needle.length;
    if (nLen === 0 || haystack.byteLength < nLen)
        return -1;
    const first = needle.charCodeAt(0);
    const limit = haystack.byteLength - nLen;
    for (let i = fromIndex; i <= limit; i++) {
        if (haystack[i] !== first)
            continue;
        let matched = true;
        for (let j = 1; j < nLen; j++) {
            if (haystack[i + j] !== needle.charCodeAt(j)) {
                matched = false;
                break;
            }
        }
        if (matched)
            return i;
    }
    return -1;
}
function extractPacketText(bytes) {
    const decoder = new TextDecoder('utf-8');
    const pairs = [
        ['<x:xmpmeta', '</x:xmpmeta>'],
        ['<?xpacket', '<?xpacket end'],
        ['<rdf:RDF', '</rdf:RDF>'],
    ];
    for (const [startMarker, endMarker] of pairs) {
        const start = indexOfAscii(bytes, startMarker);
        if (start !== -1) {
            const end = indexOfAscii(bytes, endMarker, start);
            const sliceEnd = end !== -1 ? end + endMarker.length : bytes.byteLength;
            return decoder.decode(bytes.subarray(start, sliceEnd));
        }
    }
    return decoder.decode(bytes);
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function decodeXmlEntities(text) {
    return text
        .replaceAll('&quot;', '"')
        .replaceAll('&apos;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&');
}
export function findXmpValue(bytes, tag) {
    if (!tag)
        return null;
    const xml = extractPacketText(bytes);
    const escapedTag = escapeRegExp(tag);
    // 1. Element form: <tag ...>...</tag>
    const elementRegex = new RegExp(`<${escapedTag}(?:\\s+([^>]*?))?>([\\s\\S]*?)</${escapedTag}>`);
    const elementMatch = elementRegex.exec(xml);
    if (elementMatch) {
        const attrs = elementMatch[1] ?? '';
        const inner = elementMatch[2] ?? '';
        const resourceMatch = /\brdf:resource\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
        if (resourceMatch) {
            return decodeXmlEntities(resourceMatch[1] ?? resourceMatch[2] ?? '');
        }
        const liMatch = /<rdf:li(?:\s+[^>]*)?>([\s\S]*?)<\/rdf:li>/.exec(inner);
        if (liMatch) {
            return decodeXmlEntities(liMatch[1].trim());
        }
        const trimmed = inner.trim();
        if (trimmed.length > 0) {
            return decodeXmlEntities(trimmed);
        }
    }
    // 2. Self-closing element with rdf:resource: <tag rdf:resource="..."/>
    const selfClosingRegex = new RegExp(`<${escapedTag}\\s+([^>]*?)/>`);
    const selfClosingMatch = selfClosingRegex.exec(xml);
    if (selfClosingMatch) {
        const resourceMatch = /\brdf:resource\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(selfClosingMatch[1]);
        if (resourceMatch) {
            return decodeXmlEntities(resourceMatch[1] ?? resourceMatch[2] ?? '');
        }
    }
    // 3. Attribute form: tag="..." or tag='...'
    const attrRegex = new RegExp(`(?:^|[\\s<])${escapedTag}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
    const attrMatch = attrRegex.exec(xml);
    if (attrMatch) {
        return decodeXmlEntities(attrMatch[1] ?? attrMatch[2] ?? '');
    }
    return null;
}
