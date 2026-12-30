import { Platform } from 'react-native';
import { ElectionLiveActivityNativeModule as native } from '../../modules/election-live-activity';
import type { ElectionLiveState } from '../engine/electionLiveActivity';

/**
 * 1.7.1: Election Night Live Activity bridge.
 * Shows election-night progress on the Lock Screen and Dynamic Island. Every call is a safe no-op
 * when the native module is missing or Live Activities are unavailable.
 */

export type ElectionLiveKind = 'president' | 'midterm';
type Payload = Record<string, string | number | boolean>;

export function liveActivityPayload(kind: ElectionLiveKind, s: ElectionLiveState): Payload {
  return {
    kind,
    title: s.title, leftLabel: s.leftLabel, leftValue: s.leftValue,
    rightLabel: s.rightLabel, rightValue: s.rightValue,
    leftShare: s.leftShare, rightShare: s.rightShare,
    status: s.status, finished: s.finished, won: s.won,
  };
}

let active = false;

export async function startElectionLiveActivity(kind: ElectionLiveKind, s: ElectionLiveState): Promise<boolean> {
  if (Platform.OS !== 'ios' || !native) return false;
  try {
    active = await native.start(liveActivityPayload(kind, s));
    return active;
  } catch { active = false; return false; }
}

export async function updateElectionLiveActivity(kind: ElectionLiveKind, s: ElectionLiveState): Promise<boolean> {
  if (Platform.OS !== 'ios' || !native || !active) return false;
  try { return await native.update(liveActivityPayload(kind, s)); } catch { return false; }
}

/** Ends the activity. keepResult leaves the final result on the Lock Screen for a while. */
export async function endElectionLiveActivity(kind: ElectionLiveKind, s: ElectionLiveState | null, keepResult: boolean): Promise<boolean> {
  if (Platform.OS !== 'ios' || !native) return false;
  active = false;
  try { return await native.end(s ? liveActivityPayload(kind, s) : null, keepResult); } catch { return false; }
}
