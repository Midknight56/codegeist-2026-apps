// Presentation view, applied to what is on screen: every text on the page is rewritten with plain words, server messages and
// data included. Anything inside an element marked data-verbatim (code quoted from a package) is left exactly as it is.
import { useLayoutEffect, type RefObject } from 'react';

const ATTRS = ['placeholder', 'title', 'aria-label'];

export function useScrub(root: RefObject<HTMLElement | null>, on: boolean, plain: (t: string) => string) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!on || !el) return;
    const quoted = (n: Node) => !!(n instanceof Element ? n : n.parentElement)?.closest('[data-verbatim]');
    const text = (n: Node) => {
      const v = n.nodeValue ?? '';
      const next = plain(v);
      if (next !== v && !quoted(n)) n.nodeValue = next;
    };
    const walk = (n: Node) => {
      if (n.nodeType === 3) { text(n); return; }
      if (!(n instanceof Element)) return;
      for (const a of ATTRS) {
        const v = n.getAttribute(a);
        if (v && !quoted(n) && plain(v) !== v) n.setAttribute(a, plain(v));
      }
      n.childNodes.forEach(walk);
    };
    walk(el);
    const watch = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') walk(m.target);
        else m.addedNodes.forEach(walk);
      }
    });
    watch.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return () => watch.disconnect();
  }, [on, plain, root]);
}
