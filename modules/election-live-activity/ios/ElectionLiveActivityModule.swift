import ActivityKit
import ExpoModulesCore
import Foundation

/// Starts, updates and ends the Election Night Live Activity.
/// Every call resolves false instead of throwing when Live Activities are unavailable
/// (iOS before 16.1, or Live Activities turned off in Settings), so gameplay is never interrupted.
public class ElectionLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ElectionLiveActivity")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 16.1, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    AsyncFunction("start") { (state: [String: Any]) async -> Bool in
      guard #available(iOS 16.1, *), ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
      let content = ElectionLiveActivityModule.contentState(state)
      let attributes = ElectionNightAttributes(kind: (state["kind"] as? String) ?? "president")
      // Only one election night at a time.
      for activity in Activity<ElectionNightAttributes>.activities {
        if #available(iOS 16.2, *) {
          let empty: ActivityContent<ElectionNightAttributes.ContentState>? = nil
          await activity.end(empty, dismissalPolicy: .immediate)
        } else {
          await activity.end(dismissalPolicy: .immediate)
        }
      }
      do {
        if #available(iOS 16.2, *) {
          _ = try Activity.request(attributes: attributes, content: ActivityContent(state: content, staleDate: nil), pushType: nil)
        } else {
          _ = try Activity.request(attributes: attributes, contentState: content, pushType: nil)
        }
        return true
      } catch {
        return false
      }
    }

    AsyncFunction("update") { (state: [String: Any]) async -> Bool in
      guard #available(iOS 16.1, *) else { return false }
      let content = ElectionLiveActivityModule.contentState(state)
      let activities = Activity<ElectionNightAttributes>.activities
      if activities.isEmpty { return false }
      for activity in activities {
        if #available(iOS 16.2, *) {
          await activity.update(ActivityContent(state: content, staleDate: nil))
        } else {
          await activity.update(using: content)
        }
      }
      return true
    }

    /// Ends the activity. When keepResult is true the final result stays on the Lock Screen for a while.
    AsyncFunction("end") { (state: [String: Any]?, keepResult: Bool) async -> Bool in
      guard #available(iOS 16.1, *) else { return false }
      let finalState = state.map { ElectionLiveActivityModule.contentState($0) }
      for activity in Activity<ElectionNightAttributes>.activities {
        if #available(iOS 16.2, *) {
          let content = finalState.map { ActivityContent(state: $0, staleDate: nil) }
          await activity.end(content, dismissalPolicy: keepResult ? .default : .immediate)
        } else if let finalState = finalState {
          await activity.end(using: finalState, dismissalPolicy: keepResult ? .default : .immediate)
        } else {
          await activity.end(dismissalPolicy: keepResult ? .default : .immediate)
        }
      }
      return true
    }
  }

  @available(iOS 16.1, *)
  static func contentState(_ s: [String: Any]) -> ElectionNightAttributes.ContentState {
    func str(_ k: String) -> String { (s[k] as? String) ?? "" }
    func int(_ k: String) -> Int {
      if let n = s[k] as? Int { return n }
      if let n = s[k] as? Double { return Int(n.rounded()) }
      return 0
    }
    func share(_ k: String) -> Double {
      let v = (s[k] as? Double) ?? Double((s[k] as? Int) ?? 0)
      return min(1, max(0, v.isFinite ? v : 0))
    }
    return ElectionNightAttributes.ContentState(
      title: str("title"),
      leftLabel: str("leftLabel"),
      leftValue: int("leftValue"),
      rightLabel: str("rightLabel"),
      rightValue: int("rightValue"),
      leftShare: share("leftShare"),
      rightShare: share("rightShare"),
      status: str("status"),
      finished: (s["finished"] as? Bool) ?? false,
      won: (s["won"] as? Bool) ?? false
    )
  }
}
