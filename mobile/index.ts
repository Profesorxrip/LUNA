import { registerRootComponent } from 'expo';

// Ekran olcegi (bkz. src/utils/screenScale.ts) - stiller olusmadan ONCE.
import './src/utils/screenScale';

// Yazi buyuklugu / hareketi azalt (bkz. src/utils/appearance.ts) - ilk
// ekran cizilmeden ONCE kurulmali, o yuzden App'ten once.
import { installAppearance } from './src/utils/appearance';
installAppearance();

// eslint-disable-next-line import/first
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
