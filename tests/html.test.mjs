import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escapeHtml, finiteNumber, formatNumber } from '../src/html.js';

test('escapeHtml neutralizes markup and preserves ordinary text', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(escapeHtml("A&B <b> 'test'"), 'A&amp;B &lt;b&gt; &#39;test&#39;');
  assert.equal(escapeHtml('Joueur été'), 'Joueur été');
});

test('numeric formatting rejects non-finite and non-numeric values', () => {
  assert.equal(finiteNumber('<img src=x>'), 0);
  assert.equal(finiteNumber(Infinity), 0);
  assert.equal(finiteNumber('42'), 42);
  assert.equal(finiteNumber(undefined, 100), 100);
  assert.equal(formatNumber('<img src=x>'), '0');
});

test('scoreboard escapes player-controlled values and formats stats safely', () => {
  const source = readFileSync(new URL('../src/scoreboard.js', import.meta.url), 'utf8');
  assert.match(source, /escapeHtml\(myName\)/);
  assert.match(source, /escapeHtml\(r\.name \|\| 'Joueur'\)/);
  assert.match(source, /escapeHtml\(myWepName\)/);
  assert.match(source, /escapeHtml\(rWepName\)/);
  assert.match(source, /formatNumber\(r\.points\)/);
  assert.doesNotMatch(source, /\$\{myName\}/);
  assert.doesNotMatch(source, /\$\{r\.name/);
  assert.doesNotMatch(source, /\$\{rWepName\}/);
});
