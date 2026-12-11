// Behaviour held here: the first screen shows the point before anything is loaded, and the public trackers can be read in
// the app, from saved counts, with the same rule as everything else.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstExample, PublicExample, publicKinds } from '../static/desk/src/example';

const draw = (C: any, props: any = {}) => renderToStaticMarkup(React.createElement(C, props));

describe('the first screen', () => {
  it('shows the count and the share naming different releases', () => {
    const out = draw(FirstExample);
    expect(out).toContain('By count');
    expect(out).toContain('By share');
    expect(out).toContain('The count blames 5.1');
    expect(out).toContain('4.1×');
  });
});

describe('the public trackers in the app', () => {
  it('offers only components where the count names another release than the share', () => {
    expect(publicKinds('KAFKA')).toHaveLength(5);
    expect(publicKinds('KAFKA')[0]).toBe('connect');
    expect(publicKinds('SPARK')).toHaveLength(15);
    expect(publicKinds('FLINK')).toHaveLength(13);
  });
  it('draws the two bars and says where the numbers come from', () => {
    const out = draw(PublicExample);
    expect(out).toContain('issues.apache.org');
    expect(out).toContain('By share');
    expect(out).toContain('3.4.0');
    expect(out).toContain('not your tickets');
  });
});
