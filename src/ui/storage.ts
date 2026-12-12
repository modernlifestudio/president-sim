import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StorageAdapter } from '../engine/save';
export const asyncStorageAdapter: StorageAdapter = { getItem: (k) => AsyncStorage.getItem(k), setItem: (k, v) => AsyncStorage.setItem(k, v), removeItem: (k) => AsyncStorage.removeItem(k) };
