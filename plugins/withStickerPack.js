// Expo config plugin: add a free iMessage sticker pack to President Sim.
// The extension contains only an Info.plist and the sticker asset catalog.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { withXcodeProject } = require('@expo/config-plugins');

const NAME = 'PresidentSimStickers';
const SOURCE = path.join(__dirname, 'sticker-pack');

function id(key) {
  return crypto.createHash('md5').update('PresidentSimStickers:' + key).digest('hex').slice(0, 24).toUpperCase();
}

function ref(key, comment) {
  return { value: id(key), comment };
}

function unquote(value) {
  return typeof value === 'string' ? value.replace(/^"(.*)"$/, '$1') : value;
}

function addStickerTarget(project, config) {
  const hash = project.hash.project;
  const objects = hash.objects;
  const root = hash.rootObject;
  const rootProject = objects.PBXProject[root];
  const bundle = config.ios && config.ios.bundleIdentifier;
  if (!bundle) throw new Error('Sticker pack requires ios.bundleIdentifier');
  const version = config.version;
  const build = config.ios.buildNumber;
  if (!version || !build) throw new Error('Sticker pack requires an app version and iOS build number');

  const mainEntry = Object.entries(objects.PBXNativeTarget).find(
    ([key, t]) => !key.endsWith('_comment') && unquote(t.productType) === 'com.apple.product-type.application'
  );
  if (!mainEntry) throw new Error('Sticker pack: main application target not found');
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
    // Keep versions in sync when prebuild is run again without --clean.
    for (const c of objects.XCConfigurationList[id('configs')].buildConfigurations) {
      const settings = objects.XCBuildConfiguration[c.value].buildSettings;
      settings.MARKETING_VERSION = JSON.stringify(version);
      settings.CURRENT_PROJECT_VERSION = JSON.stringify(String(build));
      settings.PRODUCT_BUNDLE_IDENTIFIER = JSON.stringify(bundle + '.Stickers');
    }
    return project;
  }

  const deployment = '15.1';
  add('PBXFileReference', 'product', NAME + '.appex', {
    explicitFileType: '"wrapper.app-extension"', includeInIndex: 0,
    path: NAME + '.appex', sourceTree: 'BUILT_PRODUCTS_DIR',
  });
  add('PBXFileReference', 'info', 'Info.plist', {
    lastKnownFileType: 'text.plist.xml', path: 'Info.plist', sourceTree: '"<group>"',
  });
  add('PBXFileReference', 'catalog', 'Stickers.xcstickers', {
    lastKnownFileType: 'folder.stickers', path: 'Stickers.xcstickers', sourceTree: '"<group>"',
  });
  add('PBXGroup', 'group', NAME, {
    children: [ref('info', 'Info.plist'), ref('catalog', 'Stickers.xcstickers')],
    path: NAME, sourceTree: '"<group>"',
  });
  add('PBXBuildFile', 'resourceBuild', 'Stickers.xcstickers in Resources', {
    fileRef: id('catalog'), fileRef_comment: 'Stickers.xcstickers',
  });
  add('PBXResourcesBuildPhase', 'resources', 'Resources', {
    buildActionMask: 2147483647,
    files: [ref('resourceBuild', 'Stickers.xcstickers in Resources')],
    runOnlyForDeploymentPostprocessing: 0,
  });

  const configs = mainConfigs.map((c, index) => {
    const mainConfig = objects.XCBuildConfiguration[c.value];
    const name = unquote(mainConfig.name);
    const settings = {
      ASSETCATALOG_COMPILER_APPICON_NAME: 'iMessage App Icon',
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: String(build),
      DEVELOPMENT_TEAM: 'S9T6GF59C6',
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: NAME + '/Info.plist',
      IPHONEOS_DEPLOYMENT_TARGET: unquote(String(mainConfig.buildSettings.IPHONEOS_DEPLOYMENT_TARGET || deployment)),
      MARKETING_VERSION: version,
      PRODUCT_BUNDLE_IDENTIFIER: bundle + '.Stickers',
      PRODUCT_NAME: '$(TARGET_NAME)',
      SDKROOT: 'iphoneos',
      SKIP_INSTALL: 'YES',
      SUPPORTED_PLATFORMS: 'iphoneos iphonesimulator',
      TARGETED_DEVICE_FAMILY: unquote(String(mainConfig.buildSettings.TARGETED_DEVICE_FAMILY || '1,2')),
    };
    const quoted = {};
    for (const [k, v] of Object.entries(settings)) quoted[k] = JSON.stringify(v);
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
    buildPhases: [ref('resources', 'Resources')],
    buildRules: [],
    dependencies: [],
    name: NAME,
    productName: NAME,
    productReference: id('product'),
    productReference_comment: NAME + '.appex',
    productType: '"com.apple.product-type.app-extension.messages-sticker-pack"',
  });
  add('PBXContainerItemProxy', 'proxy', 'PBXContainerItemProxy', {
    containerPortal: root, containerPortal_comment: 'Project object',
    proxyType: 1, remoteGlobalIDString: id('target'), remoteInfo: NAME,
  });
  add('PBXTargetDependency', 'dependency', 'PBXTargetDependency', {
    target: id('target'), target_comment: NAME,
    targetProxy: id('proxy'), targetProxy_comment: 'PBXContainerItemProxy',
  });
  add('PBXBuildFile', 'embedBuild', NAME + '.appex in Embed App Extensions', {
    fileRef: id('product'), fileRef_comment: NAME + '.appex',
    settings: { ATTRIBUTES: ['RemoveHeadersOnCopy'] },
  });
  add('PBXCopyFilesBuildPhase', 'embed', 'Embed App Extensions', {
    buildActionMask: 2147483647,
    dstPath: '""',
    dstSubfolderSpec: 13,
    files: [ref('embedBuild', NAME + '.appex in Embed App Extensions')],
    name: '"Embed App Extensions"',
    runOnlyForDeploymentPostprocessing: 0,
  });

  objects.PBXGroup[rootProject.mainGroup].children.push(ref('group', NAME));
  objects.PBXGroup[rootProject.productRefGroup].children.push(ref('product', NAME + '.appex'));
  rootProject.targets.push(ref('target', NAME));
  main.dependencies.push(ref('dependency', 'PBXTargetDependency'));
  main.buildPhases.push(ref('embed', 'Embed App Extensions'));
  return project;
}

module.exports = function withStickerPack(config) {
  return withXcodeProject(config, (cfg) => {
    if (!cfg.modRequest.introspect) {
      const dest = path.join(cfg.modRequest.platformProjectRoot, NAME);
      fs.mkdirSync(dest, { recursive: true });
      fs.copyFileSync(path.join(SOURCE, 'Info.plist'), path.join(dest, 'Info.plist'));
      const catalog = path.join(dest, 'Stickers.xcstickers');
      fs.rmSync(catalog, { recursive: true, force: true });
      fs.cpSync(path.join(SOURCE, 'Stickers.xcstickers'), catalog, { recursive: true });
    }
    cfg.modResults = addStickerTarget(cfg.modResults, cfg);
    return cfg;
  });
};

module.exports.addStickerTarget = addStickerTarget;
