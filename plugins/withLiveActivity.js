// Expo config plugin: add the Election Night Live Activity widget extension to President Sim.
// The extension renders the Lock Screen and Dynamic Island views with ActivityKit (iOS 16.1+).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { withXcodeProject, withInfoPlist } = require('@expo/config-plugins');

const NAME = 'PresidentSimLiveActivity';
const SUFFIX = '.LiveActivity';
const SOURCE = path.join(__dirname, 'live-activity');
const SOURCES = ['PresidentSimLiveActivityBundle.swift', 'ElectionNightLiveActivity.swift', 'ElectionNightAttributes.swift'];
const FILES = ['Info.plist', ...SOURCES];

function id(key) {
  return crypto.createHash('md5').update(NAME + ':' + key).digest('hex').slice(0, 24).toUpperCase();
}

function ref(key, comment) {
  return { value: id(key), comment };
}

function unquote(value) {
  return typeof value === 'string' ? value.replace(/^"(.*)"$/, '$1') : value;
}

function addLiveActivityTarget(project, config) {
  const hash = project.hash.project;
  const objects = hash.objects;
  const root = hash.rootObject;
  const rootProject = objects.PBXProject[root];
  const bundle = config.ios && config.ios.bundleIdentifier;
  if (!bundle) throw new Error('Live Activity requires ios.bundleIdentifier');
  const version = config.version;
  const build = config.ios.buildNumber;
  if (!version || !build) throw new Error('Live Activity requires an app version and iOS build number');

  const mainEntry = Object.entries(objects.PBXNativeTarget).find(
    ([key, t]) => !key.endsWith('_comment') && unquote(t.productType) === 'com.apple.product-type.application'
  );
  if (!mainEntry) throw new Error('Live Activity: main application target not found');
  const main = mainEntry[1];
  const mainConfigs = objects.XCConfigurationList[main.buildConfigurationList].buildConfigurations;

  function add(isa, key, comment, fields) {
    const section = objects[isa] || (objects[isa] = {});
    const uuid = id(key);
    section[uuid] = Object.assign({ isa }, fields);
    section[uuid + '_comment'] = comment;
    return uuid;
  }

  if (objects.PBXNativeTarget[id('target')]) {
    for (const c of objects.XCConfigurationList[id('configs')].buildConfigurations) {
      const settings = objects.XCBuildConfiguration[c.value].buildSettings;
      settings.MARKETING_VERSION = JSON.stringify(version);
      settings.CURRENT_PROJECT_VERSION = JSON.stringify(String(build));
      settings.PRODUCT_BUNDLE_IDENTIFIER = JSON.stringify(bundle + SUFFIX);
    }
    return project;
  }

  add('PBXFileReference', 'product', NAME + '.appex', {
    explicitFileType: '"wrapper.app-extension"', includeInIndex: 0,
    path: NAME + '.appex', sourceTree: 'BUILT_PRODUCTS_DIR',
  });
  add('PBXFileReference', 'info', 'Info.plist', {
    lastKnownFileType: 'text.plist.xml', path: 'Info.plist', sourceTree: '"<group>"',
  });
  for (const f of SOURCES) {
    add('PBXFileReference', 'src-' + f, f, {
      lastKnownFileType: 'sourcecode.swift', path: f, sourceTree: '"<group>"',
    });
    add('PBXBuildFile', 'build-' + f, f + ' in Sources', {
      fileRef: id('src-' + f), fileRef_comment: f,
    });
  }
  add('PBXGroup', 'group', NAME, {
    children: [ref('info', 'Info.plist'), ...SOURCES.map((f) => ref('src-' + f, f))],
    path: NAME, sourceTree: '"<group>"',
  });
  add('PBXSourcesBuildPhase', 'sources', 'Sources', {
    buildActionMask: 2147483647,
    files: SOURCES.map((f) => ref('build-' + f, f + ' in Sources')),
    runOnlyForDeploymentPostprocessing: 0,
  });

  const configs = mainConfigs.map((c) => {
    const mainConfig = objects.XCBuildConfiguration[c.value];
    const name = unquote(mainConfig.name);
    const settings = {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CLANG_ENABLE_MODULES: 'YES',
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: String(build),
      DEVELOPMENT_TEAM: 'S9T6GF59C6',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: NAME + '/Info.plist',
      // Live Activities need iOS 16.1; the app itself still runs on iOS 15.1.
      IPHONEOS_DEPLOYMENT_TARGET: '16.1',
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      MARKETING_VERSION: version,
      PRODUCT_BUNDLE_IDENTIFIER: bundle + SUFFIX,
      PRODUCT_NAME: '$(TARGET_NAME)',
      SDKROOT: 'iphoneos',
      SKIP_INSTALL: 'YES',
      SUPPORTED_PLATFORMS: 'iphoneos iphonesimulator',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: unquote(String(mainConfig.buildSettings.TARGETED_DEVICE_FAMILY || '1,2')),
    };
    const quoted = {};
    for (const [k, v] of Object.entries(settings)) quoted[k] = v.startsWith('"') ? v : JSON.stringify(v);
    const uuid = add('XCBuildConfiguration', 'config-' + name, name, {
      buildSettings: quoted, name: JSON.stringify(name),
    });
    return { value: uuid, comment: name };
  });
  add('XCConfigurationList', 'configs', 'Build configuration list for PBXNativeTarget "' + NAME + '"', {
    buildConfigurations: configs,
    defaultConfigurationIsVisible: 0,
    defaultConfigurationName: 'Release',
  });
  add('PBXNativeTarget', 'target', NAME, {
    buildConfigurationList: id('configs'),
    buildConfigurationList_comment: 'Build configuration list for PBXNativeTarget "' + NAME + '"',
    buildPhases: [ref('sources', 'Sources')],
    buildRules: [],
    dependencies: [],
    name: NAME,
    productName: NAME,
    productReference: id('product'),
    productReference_comment: NAME + '.appex',
    productType: '"com.apple.product-type.app-extension"',
  });
  add('PBXContainerItemProxy', 'proxy', 'PBXContainerItemProxy', {
    containerPortal: root, containerPortal_comment: 'Project object',
    proxyType: 1, remoteGlobalIDString: id('target'), remoteInfo: NAME,
  });
  add('PBXTargetDependency', 'dependency', 'PBXTargetDependency', {
    target: id('target'), target_comment: NAME,
    targetProxy: id('proxy'), targetProxy_comment: 'PBXContainerItemProxy',
  });
  add('PBXBuildFile', 'embedBuild', NAME + '.appex in Embed Foundation Extensions', {
    fileRef: id('product'), fileRef_comment: NAME + '.appex',
    settings: { ATTRIBUTES: ['RemoveHeadersOnCopy'] },
  });

  // Reuse the app's existing "Embed App Extensions"/"Embed Foundation Extensions" copy phase if present.
  const copyPhases = objects.PBXCopyFilesBuildPhase || {};
  let embed = null;
  for (const phase of main.buildPhases) {
    const p = copyPhases[phase.value];
    if (p && String(p.dstSubfolderSpec) === '13') { embed = p; break; }
  }
  if (embed) {
    embed.files.push(ref('embedBuild', NAME + '.appex in Embed Foundation Extensions'));
  } else {
    add('PBXCopyFilesBuildPhase', 'embed', 'Embed Foundation Extensions', {
      buildActionMask: 2147483647,
      dstPath: '""',
      dstSubfolderSpec: 13,
      files: [ref('embedBuild', NAME + '.appex in Embed Foundation Extensions')],
      name: '"Embed Foundation Extensions"',
      runOnlyForDeploymentPostprocessing: 0,
    });
    main.buildPhases.push(ref('embed', 'Embed Foundation Extensions'));
  }

  objects.PBXGroup[rootProject.mainGroup].children.push(ref('group', NAME));
  objects.PBXGroup[rootProject.productRefGroup].children.push(ref('product', NAME + '.appex'));
  rootProject.targets.push(ref('target', NAME));
  main.dependencies.push(ref('dependency', 'PBXTargetDependency'));
  return project;
}

function withLiveActivity(config) {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSSupportsLiveActivities = true;
    return cfg;
  });
  return withXcodeProject(config, (cfg) => {
    if (!cfg.modRequest.introspect) {
      const dest = path.join(cfg.modRequest.platformProjectRoot, NAME);
      fs.mkdirSync(dest, { recursive: true });
      for (const f of FILES) fs.copyFileSync(path.join(SOURCE, f), path.join(dest, f));
    }
    cfg.modResults = addLiveActivityTarget(cfg.modResults, cfg);
    return cfg;
  });
}

module.exports = withLiveActivity;
module.exports.addLiveActivityTarget = addLiveActivityTarget;
