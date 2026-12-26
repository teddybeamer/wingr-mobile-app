export default {
  expo: {
    name: 'WiNGR',
    slug: 'wingr-mobile-app',
    version: '1.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'dark',
    ios: {
      icon: './assets/WiNGR.icon',
      supportsTablet: false,
      bundleIdentifier: 'com.perkristian.wingrmobileapp',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        // Smooth edges on rotated views (the tilted welcome cards and pills).
        UIViewEdgeAntialiasing: true,
      },
    },
    android: {
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
      permissions: ['com.android.vending.BILLING'],
    },
    web: {
      bundler: 'metro',
      favicon: './assets/favicon.png',
    },
    plugins: [
      [
        'expo-image-picker',
        {
          photosPermission:
            'WiNGR needs access to your photos so you can upload screenshots and photos.',
          cameraPermission: false,
          microphonePermission: false,
        },
      ],
      'expo-font',
      'expo-secure-store',
      'expo-status-bar',
      // iOS 27 (Xcode 27) requires the UIKit scene lifecycle. SDK 57 opts in
      // here; SDK 58 and newer include it by default, so this can go then.
      ['expo-build-properties', { ios: { enableSceneSupport: true } }],
      './plugins/withWingrSplashBackground',
      './plugins/withWingrDeviceCheck',
      './plugins/withWingrIosDeploymentTarget',
      [
        'expo-splash-screen',
        {
          ios: {
            backgroundColor: '#080808',
          },
        },
      ],
    ],
    extra: {
      eas: {
        projectId: '4b68909e-6a5b-4cea-930d-4dc5574bd118',
      },
      posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
      posthogHost: process.env.POSTHOG_HOST,
    },
  },
}
