import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
/** Haptics wrapped so they never throw on web, simulators or in tests. */
export function tap() { if (Platform.OS === 'web') return; try { Haptics.selectionAsync().catch(() => {}); } catch { /* no haptics available */ } }
export function success() { if (Platform.OS === 'web') return; try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } catch { /* ignore */ } }
export function warning() { if (Platform.OS === 'web') return; try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); } catch { /* ignore */ } }
