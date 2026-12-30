import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import * as E from '../src/engine';

function presidential(): E.ElectionNight {
  const order = E.CALL_ORDER.filter((c) => E.STATE_BY_CODE[c]);
  const states: Record<string, number> = {};
  order.forEach((c, i) => { states[c] = i % 3 === 0 ? -4 : 6; });
  let evFor = 0;
  for (const c of order) if (states[c] > 0) evFor += E.STATE_BY_CODE[c].ev;
  return {
    kind: 'president', year: 2032, won: evFor >= 270, evFor, evAgainst: 538 - evFor, states, order,
    houseBefore: 218, houseAfter: 230, senateBefore: 50, senateAfter: 53, note: '',
  };
}

describe('Election Night Live Activity data', () => {
  it('starts with no states called', () => {
    const n = presidential();
    const s = E.electionLiveState(n, 0, 'Whitmore');
    expect(s.leftValue).toBe(0);
    expect(s.rightValue).toBe(0);
    expect(s.called).toBe(0);
    expect(s.total).toBe(n.order.length);
    expect(s.finished).toBe(false);
    expect(s.status).toBe('The country is voting');
    expect(s.title).toBe('Election Night 2032');
    expect(s.leftLabel).toBe('President Whitmore');
  });

  it('matches the in-game count as states are called', () => {
    const n = presidential();
    for (let k = 0; k <= n.order.length; k++) {
      const called = n.order.slice(0, k);
      let us = 0, them = 0;
      for (const c of called) {
        if ((n.states?.[c] ?? 0) > 0) us += E.STATE_BY_CODE[c].ev; else them += E.STATE_BY_CODE[c].ev;
      }
      const s = E.electionLiveState(n, k, 'Whitmore');
      if (k < n.order.length) {
        expect(s.leftValue).toBe(us);
        expect(s.rightValue).toBe(them);
        expect(s.leftShare).toBeCloseTo(us / 538, 10);
        expect(s.rightShare).toBeCloseTo(them / 538, 10);
      }
    }
  });

  it('shows the final electoral vote and result when finished', () => {
    const n = presidential();
    const s = E.electionLiveState(n, n.order.length + 5, 'Whitmore');
    expect(s.finished).toBe(true);
    expect(s.leftValue).toBe(n.evFor);
    expect(s.rightValue).toBe(n.evAgainst);
    expect(s.won).toBe(n.won);
    expect(s.status).toBe(n.won ? 'President Whitmore wins re-election' : 'President Whitmore is defeated');
  });

  it('tracks House and Senate seats on midterm night', () => {
    const n: E.ElectionNight = { ...presidential(), kind: 'midterm', year: 2030, houseBefore: 200, houseAfter: 230, senateBefore: 48, senateAfter: 52, won: true };
    const start = E.electionLiveState(n, 0, 'Whitmore');
    expect(start.title).toBe('Midterms 2030');
    expect(start.leftLabel).toBe('House');
    expect(start.rightLabel).toBe('Senate');
    expect(start.leftValue).toBe(200);
    expect(start.rightValue).toBe(48);
    const mid = E.electionLiveState(n, 10, 'Whitmore');
    expect(mid.leftValue).toBe(215);
    expect(mid.rightValue).toBe(50);
    const end = E.electionLiveState(n, 20, 'Whitmore');
    expect(end.finished).toBe(true);
    expect(end.leftValue).toBe(230);
    expect(end.rightValue).toBe(52);
    expect(end.called).toBe(435);
  });

  it('clamps negative steps', () => {
    expect(E.electionLiveState(presidential(), -3, 'Whitmore').called).toBe(0);
  });
});

describe('Election Night Live Activity native setup', () => {
  const read = (f: string) => readFileSync(f, 'utf8');

  it('is enabled in app.json alongside the sticker pack', () => {
    const plugins = JSON.parse(read('app.json')).expo.plugins;
    expect(plugins).toContain('./plugins/withLiveActivity');
    expect(plugins).toContain('./plugins/withStickerPack');
  });

  it('ships the widget extension sources with matching shared attributes', () => {
    for (const f of ['Info.plist', 'PresidentSimLiveActivityBundle.swift', 'ElectionNightLiveActivity.swift', 'ElectionNightAttributes.swift']) {
      expect(existsSync('plugins/live-activity/' + f), f).toBe(true);
    }
    expect(read('plugins/live-activity/ElectionNightAttributes.swift')).toBe(read('modules/election-live-activity/ios/ElectionNightAttributes.swift'));
    const plist = read('plugins/live-activity/Info.plist');
    expect(plist).toContain('com.apple.widgetkit-extension');
    expect(plist).toContain('<key>NSSupportsLiveActivities</key>');
    const widget = read('plugins/live-activity/ElectionNightLiveActivity.swift');
    expect(widget).toContain('ActivityConfiguration(for: ElectionNightAttributes.self)');
    expect(widget).toContain('dynamicIsland');
    expect(read('plugins/live-activity/PresidentSimLiveActivityBundle.swift')).toContain('@main');
  });

  it('adds the extension target, embeds it, and enables Live Activities in the app', () => {
    const script = [
      "const p = require('./plugins/withLiveActivity');",
      "const xcode = require('xcode');",
      "const project = { hash: { project: { rootObject: 'ROOT', objects: {",
      "  PBXProject: { ROOT: { mainGroup: 'MAIN', productRefGroup: 'PRODUCTS', targets: [{ value: 'APP', comment: 'PresidentSim' }] } },",
      "  PBXNativeTarget: { APP: { productType: '\"com.apple.product-type.application\"', buildConfigurationList: 'APPCONF', buildPhases: [], dependencies: [] } },",
      "  XCConfigurationList: { APPCONF: { buildConfigurations: [{ value: 'APPREL', comment: 'Release' }] } },",
      "  XCBuildConfiguration: { APPREL: { name: 'Release', buildSettings: {} } },",
      "  PBXGroup: { MAIN: { children: [] }, PRODUCTS: { children: [] } },",
      "} } } };",
      "const config = { version: '1.7.1', ios: { buildNumber: '23', bundleIdentifier: 'com.modernlifestudio.presidentsim' } };",
      "p.addLiveActivityTarget(project, config);",
      "p.addLiveActivityTarget(project, config);",
      "const o = project.hash.project.objects;",
      "const targets = Object.entries(o.PBXNativeTarget).filter(([k]) => !k.endsWith('_comment'));",
      "const ext = targets.filter(([, t]) => t.name === 'PresidentSimLiveActivity');",
      "if (ext.length !== 1) throw new Error('expected one Live Activity target, got ' + ext.length);",
      "if (o.PBXProject.ROOT.targets.length !== 2) throw new Error('target listed twice');",
      "const main = o.PBXNativeTarget.APP;",
      "if (main.dependencies.length !== 1) throw new Error('dependency added twice');",
      "const embeds = Object.entries(o.PBXCopyFilesBuildPhase).filter(([k, v]) => !k.endsWith('_comment') && String(v.dstSubfolderSpec) === '13');",
      "if (embeds.length !== 1 || embeds[0][1].files.length !== 1) throw new Error('embed phase wrong');",
      "const settings = o.XCBuildConfiguration[o.XCConfigurationList[ext[0][1].buildConfigurationList].buildConfigurations[0].value].buildSettings;",
      "if (settings.PRODUCT_BUNDLE_IDENTIFIER !== '\"com.modernlifestudio.presidentsim.LiveActivity\"') throw new Error('bundle id ' + settings.PRODUCT_BUNDLE_IDENTIFIER);",
      "if (settings.CURRENT_PROJECT_VERSION !== '\"23\"') throw new Error('build number');",
      "console.log('ok');",
    ].join('\n');
    expect(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' }).trim()).toBe('ok');
    expect(read('plugins/withLiveActivity.js')).toContain('NSSupportsLiveActivities = true');
  });

  it('signs the extension with its own App Store profile in Codemagic and GitHub Actions', () => {
    const signing = read('ci/codemagic_signing.py');
    expect(signing).toContain('LIVE_ACTIVITY_BUNDLE = BUNDLE + ".LiveActivity"');
    expect(signing).toContain('LIVE_ACTIVITY_PROFILE_NAME = "GHA President Sim Live Activity AppStore"');
    expect(signing).toContain('LIVE_ACTIVITY_PROFILE_UUID = "54f6efb3-e1bd-4b7d-9c39-073689181044"');
    expect(signing).toContain('PlugIns/PresidentSimLiveActivity.appex');
    expect(read('ci/ExportOptions.plist')).toContain('<key>com.modernlifestudio.presidentsim.LiveActivity</key>');
    expect(read('ci/ExportOptions.plist')).toContain('<string>GHA President Sim Live Activity AppStore</string>');
    expect(read('ci/set_release_signing.rb')).toContain("'PresidentSimLiveActivity' => 'GHA President Sim Live Activity AppStore'");
    expect(read('codemagic.yaml')).toContain('ios/PresidentSimLiveActivity/Info.plist');
    const gh = read('.github/workflows/ios-release.yml');
    expect(gh).toContain("download_profile(stickers='live')");
    expect(gh).toContain('PlugIns/PresidentSimLiveActivity.appex');
  });

  it('is wired into the election night screen and stays a no-op without the native module', () => {
    const app = read('App.tsx');
    expect(app).toContain('LiveActivity.startElectionLiveActivity(n.kind, state)');
    expect(app).toContain('LiveActivity.endElectionLiveActivity(');
    const bridge = read('src/ui/electionLiveActivity.ts');
    expect(bridge).toContain("Platform.OS !== 'ios' || !native");
    expect(read('modules/election-live-activity/expo-module.config.json')).toContain('ElectionLiveActivityModule');
  });

  it('keeps Live Activity text free of other brands', () => {
    const all = ['plugins/live-activity/ElectionNightLiveActivity.swift', 'src/engine/electionLiveActivity.ts', 'src/ui/electionLiveActivity.ts'].map(read).join('\n');
    expect(all).not.toMatch(/Modern Life|Catholic|Prayer|Housekeeping|\bAI\b/i);
  });
});
