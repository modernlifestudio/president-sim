import ActivityKit
import Foundation

/// Shared by the app (native module) and the Live Activity widget extension.
/// Both targets compile their own copy of this file; the copies must stay identical.
@available(iOS 16.1, *)
struct ElectionNightAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var title: String
    var leftLabel: String
    var leftValue: Int
    var rightLabel: String
    var rightValue: Int
    /// 0...1 share of the bar for the left side.
    var leftShare: Double
    /// 0...1 share of the bar for the right side.
    var rightShare: Double
    var status: String
    var finished: Bool
    var won: Bool
  }

  /// "president" or "midterm".
  var kind: String
}
