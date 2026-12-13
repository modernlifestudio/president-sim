import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
/** Haptics wrapped so they never throw on web, simulators or in tests; respects the Settings toggle. */
let enabled = true;
export function setEnabled(v: boolean) { enabled = v; }
export function tap() { if (!enabled || Platform.OS === 'web') return; try { Haptics.selectionAsync().catch(() => {}); } catch { /* no haptics available */ } }
export function success() { if (!enabled || Platform.OS === 'web') return; try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } catch { /* ignore */ } }
export function warning() { if (!enabled || Platform.OS === 'web') return; try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); } catch { /* ignore */ } }
