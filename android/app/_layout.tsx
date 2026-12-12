import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/useAuthStore';

import * as SplashScreen from 'expo-splash-screen';

SplashScreen.setOptions({
  duration: 500,
  fade: true,
});


export default function RootLayout() {
  const { isAuthenticated, fetchUser } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    (async () => {
      await fetchUser();
      await SplashScreen.hideAsync();
    })();

  }, [fetchUser]);

  useEffect(() => {
    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, segments, router]);

  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false,  }}>
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(auth)/register" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="contact/[id]" />
      </Stack>
    </SafeAreaProvider>
  );
}
