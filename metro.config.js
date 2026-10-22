const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Disable strict package exports to fix moti resolving directory indexes
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
