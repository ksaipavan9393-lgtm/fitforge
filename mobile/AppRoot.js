import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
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
import { setUnauthorizedHandler } from './src/config/api';
import { useFitForgeStore } from './src/store/onboardingStore';
import { COLORS, RADII } from './src/theme/tokens';

const navigationRef = createNavigationContainerRef();
const Stack = createNativeStackNavigator();
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => error?.status !== 401 && failureCount < 1,
      staleTime: 30 * 1000,
    },
  },
});

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={errorStyles.container}>
          <View style={errorStyles.card}>
            <Text style={errorStyles.title}>Something hit a snag</Text>
            <Text style={errorStyles.copy}>
              FitForge encountered an unexpected display issue. Your offline workouts and hydration logs remain safely stored.
            </Text>
            <Pressable
              onPress={() => this.setState({ hasError: false })}
              accessibilityRole="button"
              accessibilityLabel="Reload FitForge"
              style={errorStyles.btn}
            >
              <Text style={errorStyles.btnText}>Reload FitForge</Text>
            </Pressable>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function AppRoot() {
  const hydrate = useFitForgeStore((s) => s.hydrate);
  const resetSessionData = useFitForgeStore((s) => s.resetSessionData);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.cancelQueries().catch(() => {});
      queryClient.clear();
      resetSessionData();
      if (navigationRef.isReady()) {
        const currentRoute = navigationRef.getCurrentRoute()?.name;
        if (currentRoute && !['Splash', 'Welcome', 'Login', 'Register', 'ForgotPassword', 'ResetPassword'].includes(currentRoute)) {
          navigationRef.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        }
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [resetSessionData]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary>
          <NavigationContainer ref={navigationRef}>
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
        </AppErrorBoundary>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  copy: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textMuted,
  },
  btn: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.coral,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textOnNavy,
  },
});
