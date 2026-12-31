import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CU_THEMES, CU_LOCATION_COLORS, SPACE_ICONS, DEFAULT_THEME,
  themeById, themeName, themeVars, mix, luminance, contrast, onAccent, resolveAppearance,
} from '../src/space/themes.js';

test('ClickUp ships exactly ten workspace theme colours, Black first', () => {
  assert.equal(CU_THEMES.length, 10);
  assert.equal(CU_THEMES[0].id, 'black');
  const ids = CU_THEMES.map(t => t.id);
  assert.deepEqual(ids, ['black', 'purple', 'blue', 'pink', 'violet', 'indigo', 'orange', 'teal', 'bronze', 'mint']);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of CU_THEMES) {
    assert.ok(t.name.ar && t.name.en, t.id + ' needs both names');
    assert.match(t.accent, /^#[0-9A-F]{6}$/i);
  }
});

test('themeById falls back to Purple and names are bilingual', () => {
  assert.equal(themeById('nope').id, DEFAULT_THEME);
  assert.equal(themeName('teal', 'ar'), 'تركواز');
  assert.equal(themeName('teal', 'en'), 'Teal');
});

test('every theme produces the full variable set in both modes', () => {
  const keys = ['--accent', '--accent-hover', '--accent-soft', '--accent-text', '--on-accent', '--ring', '--rail-active'];
  for (const t of CU_THEMES) {
    for (const mode of ['light', 'dark']) {
      const vars = themeVars(t.id, mode);
      for (const k of keys) assert.ok(vars[k], `${t.id}/${mode} missing ${k}`);
      assert.equal(vars['--accent'], t.accent);
      assert.match(vars['--accent-soft'], /^#[0-9A-F]{6}$/i);
    }
  }
});

test('light and dark produce different soft/text tones for the same theme', () => {
  const light = themeVars('purple', 'light');
  const dark = themeVars('purple', 'dark');
  assert.notEqual(light['--accent-soft'], dark['--accent-soft']);
  assert.notEqual(light['--accent-text'], dark['--accent-text']);
  // soft must sit closer to the page background than the accent does
  assert.ok(luminance(light['--accent-soft']) > luminance('purple' && '#7B68EE'));
  assert.ok(luminance(dark['--accent-soft']) < luminance('#7B68EE'));
});

test('on-accent text is whichever of white/dark reads better', () => {
  for (const t of CU_THEMES) {
    const chosen = themeVars(t.id, 'light')['--on-accent'];
    const other = chosen === '#FFFFFF' ? '#1F2329' : '#FFFFFF';
    assert.ok(contrast(t.accent, chosen) >= contrast(t.accent, other), t.id + ' picked the weaker text colour');
  }
  assert.equal(onAccent('#F59E0B'), '#1F2329');
  assert.equal(onAccent('#4F46E5'), '#FFFFFF');
  assert.equal(onAccent('#2B2F36'), '#FFFFFF');
});

test('mix and luminance behave', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(mix('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.ok(luminance('#FFFFFF') > luminance('#000000'));
  assert.ok(Math.abs(luminance('#FFFFFF') - 1) < 1e-9);
});

test('appearance resolves Light / Dark / Auto like ClickUp', () => {
  assert.equal(resolveAppearance('light', true), 'light');
  assert.equal(resolveAppearance('dark', false), 'dark');
  assert.equal(resolveAppearance('auto', true), 'dark');
  assert.equal(resolveAppearance('auto', false), 'light');
  assert.equal(resolveAppearance(undefined, false), 'light');
});

test('space colours and icons are ready-made sets', () => {
  assert.ok(CU_LOCATION_COLORS.length >= 10);
  assert.equal(new Set(CU_LOCATION_COLORS).size, CU_LOCATION_COLORS.length);
  for (const c of CU_LOCATION_COLORS) assert.match(c, /^#[0-9A-F]{6}$/i);
  assert.ok(SPACE_ICONS.length >= 10);
});
