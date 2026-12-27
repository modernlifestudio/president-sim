import ExpoModulesCore
import Foundation
import StoreKit
import UIKit
import UserNotifications

/// Local-only notifications (no push entitlement needed) and the system rating prompt.
public class BriefNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BriefNative")

    AsyncFunction("requestReview") { () -> Bool in
      DispatchQueue.main.async {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first {
          SKStoreReviewController.requestReview(in: scene)
        }
      }
      return true
    }

    /// Current permission without asking. Never shows the iOS dialog.
    AsyncFunction("notificationPermission") { (promise: Promise) in
      UNUserNotificationCenter.current().getNotificationSettings { settings in
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: promise.resolve("granted")
        case .denied: promise.resolve("denied")
        default: promise.resolve("undetermined")
        }
      }
    }

    AsyncFunction("openSystemSettings") { () -> Bool in
      DispatchQueue.main.async {
        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url, options: [:], completionHandler: nil) }
      }
      return true
    }

    AsyncFunction("requestNotificationPermission") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
        promise.resolve(granted)
      }
    }

    AsyncFunction("scheduleDaily") { (hour: Int, minute: Int, title: String, body: String) -> Bool in
      let center = UNUserNotificationCenter.current()
      center.removePendingNotificationRequests(withIdentifiers: ["daily-briefing"])
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = UNNotificationSound.default
      var parts = DateComponents()
      parts.hour = hour
      parts.minute = minute
      let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: true)
      let request = UNNotificationRequest(identifier: "daily-briefing", content: content, trigger: trigger)
      center.add(request, withCompletionHandler: nil)
      return true
    }

    Function("cancelReminders") { () -> Bool in
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["daily-briefing"])
      return true
    }
  }
}
