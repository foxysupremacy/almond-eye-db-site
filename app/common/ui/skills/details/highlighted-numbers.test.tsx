import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { FormattedEffectBadges, HighlightText } from './highlighted-numbers';

test('resolved special magnitude renders with an ASSUMED label when run data is missing', () => {
  const html = renderToStaticMarkup(<FormattedEffectBadges
    effects={[{ type: 22, value: 4500 }]}
    effectScalings={[{ effectIndex: 0, code: 30, baseValue: 1500, value: 4500, status: 'assumed', reason: 'Fan Love is unavailable; documented maximum 3x used' }]}
    baseTime={30000}
    courseLength={2000}
  />);
  expect(html).toContain('+0.45 m/s');
  expect(html).toContain('ASSUMED');
});

test('special scaling values retain the precision shown in the source table', () => {
  const html = renderToStaticMarkup(<FormattedEffectBadges
    effects={[{ type: 22, value: 4375 }]}
    effectScalings={[{ effectIndex: 0, code: 11, baseValue: 3500, value: 4375, status: 'assumed', reason: 'Maximum overtake tier used' }]}
    baseTime={30000}
    courseLength={2000}
  />);
  expect(html).toContain('+0.438 m/s');
});


test('scaled decimal half-steps round consistently after engine floating-point operations', () => {
  const value = 1500 * 1.13 * 3;
  const html = renderToStaticMarkup(<FormattedEffectBadges
    effects={[{ type: 27, value }]}
    effectScalings={[{ effectIndex: 0, code: 30, baseValue: 1500, value, status: 'assumed' }]}
    baseTime={30000} courseLength={2200}
  />);
  expect(html).toContain('+0.509 m/s');
});

test('a number is only joined to a real unit, not to the first letter of the next word', () => {
  const badges = (text: string) => [...renderToStaticMarkup(<HighlightText text={text} />).matchAll(/<span class="inline-block[^>]*>([^<]*)</g)].map((m) => m[1]);
  expect(badges('contest position before the 2/3 spurt point')).toEqual([]);
  expect(badges('Combined chain verdict includes 3 active triggers, 2 more')).toEqual([]);
  expect(badges('Activates at 1,467m (+0m from spurt), 7.2 s at +0.25 m/s, 5.5% HP, 0.4 m/s²')).toEqual(['1,467m', '+0m', '7.2 s', '+0.25 m/s', '5.5%', '0.4 m/s²']);
});

test('the simulated boost replaces the flat 20 m/s distance estimate', () => {
  const props = { effects: [{ type: 27, value: 2500 }], baseTime: 30000, courseLength: 2400 };
  const boost = { triggerIndex: 2, startMeter: 2000, endMeter: 2181.4, durationSeconds: 7.2 };
  expect(renderToStaticMarkup(<FormattedEffectBadges {...props} boost={boost} />)).toContain('~181m');
  expect(renderToStaticMarkup(<FormattedEffectBadges {...props} />)).toContain('~144m');
});
