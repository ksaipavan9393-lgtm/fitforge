import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import SplashScreen from './src/screens/SplashScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import ResetPasswordScreen from './src/screens/ResetPasswordScreen';
import Step1BodyMetricsScreen from './src/screens/onboarding/Step1BodyMetricsScreen';
import Step2GoalScreen from './src/screens/onboarding/Step2GoalScreen';
import Step3ActivityScreen from './src/screens/onboarding/Step3ActivityScreen';
import Step4PreferencesScreen from './src/screens/onboarding/Step4PreferencesScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import SplitPlannerScreen from './src/screens/SplitPlannerScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import TabNavigator from './src/navigation/TabNavigator';
import NetworkBanner from './src/components/NetworkBanner';
import { useFitForgeStore } from './src/store/onboardingStore';
import { COLORS } from './src/theme/tokens';

const Stack = createNativeStackNavigator();
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30 * 1000,
    },
  },
});

export default function AppRoot() {
  const hydrate = useFitForgeStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <StatusBar style="dark" />
          <NetworkBanner />
          <Stack.Navigator
            initialRouteName="Splash"
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: COLORS.canvas },
            }}
          >
            <Stack.Screen name="Splash" component={SplashScreen} />
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
            <Stack.Screen name="OnboardingStep1" component={Step1BodyMetricsScreen} />
            <Stack.Screen name="OnboardingStep2" component={Step2GoalScreen} />
            <Stack.Screen name="OnboardingStep3" component={Step3ActivityScreen} />
            <Stack.Screen name="OnboardingStep4" component={Step4PreferencesScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Progress" component={ProgressScreen} />
            <Stack.Screen name="SplitPlanner" component={SplitPlannerScreen} />
            <Stack.Screen name="TabNavigator" component={TabNavigator} />
          </Stack.Navigator>
        </NavigationContainer>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
