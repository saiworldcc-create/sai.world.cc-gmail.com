/** True inside the installed Android app, false in any web browser. */
export const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());
