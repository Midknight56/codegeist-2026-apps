// The texts of a source file that a person may read: sentences in quotes and templates, and the words between tags.
// A single quoted token (a tab key, a stored key, a function name) and a class name are not texts.
type Ts = typeof import('typescript');

export interface Shown { text: string; line: number; start: number; end: number }

export function shown(ts: Ts, source: import('typescript').SourceFile): Shown[] {
  const out: Shown[] = [];
  const visit = (n: import('typescript').Node) => {
    if (ts.isJsxAttribute(n) && n.name.getText(source) === 'className') return;
    if (ts.isImportDeclaration(n)) return;
    const quoted = ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
    const part = ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n);
    if (quoted || part || ts.isJsxText(n)) {
      const text = n.getText(source);
      const words = (n as import('typescript').LiteralLikeNode).text;
      const sentence = ts.isJsxText(n) || /\s/.test(words) || /^[A-Z][a-z]+s?$/.test(words);
      if (sentence) out.push({ text, line: source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1, start: n.getStart(source), end: n.getEnd() });
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return out;
}
