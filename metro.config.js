const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.maxWorkers = 1;

// Redirect cheerio to its slim htmlparser2 entry so Metro does not pull in Node's undici/node:stream
const cheerioSlimPath = path.resolve(
  __dirname,
  'node_modules/cheerio/dist/commonjs/slim.js',
);

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'cheerio') {
    return {
      filePath: cheerioSlimPath,
      type: 'sourceFile',
    };
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
