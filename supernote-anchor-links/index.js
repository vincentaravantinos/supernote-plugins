/**
 * @format
 */

import {AppRegistry, Image} from 'react-native';
import {name as appName} from './app.json';
import App from './App';
import {handleSpikeButton} from './src/spike';
import {cleanupPluginDir} from './src/utils/fileStorage';
import {PluginManager} from 'sn-plugin-lib';
import {
  LOG,
  BUILD_TAG,
} from './src/constants';

AppRegistry.registerComponent(appName, () => App);

PluginManager.init();
console.log(`${LOG} init build=${BUILD_TAG}`);
PluginManager.getPluginDirPath().then(dir => { if (dir) cleanupPluginDir(dir); }).catch(() => {});

const icon = Image.resolveAssetSource(require('./assets/icon.png')).uri;

// SPIKE (PLAN.md step 2): only a diagnostic lasso button in this build.
PluginManager.registerButton(2, ['NOTE'], {
  id: 299, name: 'Spike IDs', icon,
  editDataTypes: [0, 1, 2, 3, 4, 5], showType: 0,
}).then(
  res => console.log(`${LOG} registerButton SPIKE:`, res),
  err => console.log(`${LOG} registerButton SPIKE err:`, err),
);
PluginManager.registerButtonListener({
  onButtonPress: event => { if (event?.id === 299) handleSpikeButton(); },
});
console.log(`${LOG} registerButtonListener done`);


