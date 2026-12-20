import ExpoModulesCore
import GameKit
import UIKit

private final class GameCenterDelegate: NSObject, GKGameCenterControllerDelegate {
  func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
    DispatchQueue.main.async {
      gameCenterViewController.dismiss(animated: true, completion: nil)
    }
  }
}

/// Thin bridge over Apple GameKit. Every call degrades cleanly to a no-op if the player
/// is not signed in to Game Center, so gameplay is never interrupted.
public class GameCenterModule: Module {
  private let gcDelegate = GameCenterDelegate()

  private func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let keyWindow = scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow })
      ?? scenes.flatMap { $0.windows }.first
    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }

  public func definition() -> ModuleDefinition {
    Name("GameCenter")

    AsyncFunction("authenticate") { (promise: Promise) in
      DispatchQueue.main.async {
        let localPlayer = GKLocalPlayer.local
        if localPlayer.isAuthenticated {
          GKAccessPoint.shared.location = .topLeading
          GKAccessPoint.shared.showHighlights = false
          promise.resolve(true)
          return
        }
        var settled = false
        localPlayer.authenticateHandler = { [weak self] viewController, _ in
          if let vc = viewController {
            DispatchQueue.main.async {
              self?.topViewController()?.present(vc, animated: true, completion: nil)
            }
            return
          }
          let authed = localPlayer.isAuthenticated
          if authed {
            GKAccessPoint.shared.location = .topLeading
            GKAccessPoint.shared.showHighlights = false
          }
          if !settled {
            settled = true
            promise.resolve(authed)
          }
        }
      }
    }

    Function("isAuthenticated") { () -> Bool in
      return GKLocalPlayer.local.isAuthenticated
    }

    Function("setAccessPointVisible") { (visible: Bool) in
      DispatchQueue.main.async {
        GKAccessPoint.shared.location = .topLeading
        GKAccessPoint.shared.showHighlights = false
        GKAccessPoint.shared.isActive = visible && GKLocalPlayer.local.isAuthenticated
      }
    }

    AsyncFunction("reportAchievement") { (identifier: String, percentComplete: Double, promise: Promise) in
      guard GKLocalPlayer.local.isAuthenticated else {
        promise.resolve(false)
        return
      }
      let achievement = GKAchievement(identifier: identifier)
      achievement.percentComplete = min(100.0, max(0.0, percentComplete))
      achievement.showsCompletionBanner = true
      GKAchievement.report([achievement]) { error in
        promise.resolve(error == nil)
      }
    }

    AsyncFunction("submitScore") { (leaderboardId: String, score: Int, promise: Promise) in
      guard GKLocalPlayer.local.isAuthenticated else {
        promise.resolve(false)
        return
      }
      GKLeaderboard.submitScore(
        score,
        context: 0,
        player: GKLocalPlayer.local,
        leaderboardIDs: [leaderboardId]
      ) { error in
        promise.resolve(error == nil)
      }
    }

    AsyncFunction("showDashboard") { (state: String, promise: Promise) in
      DispatchQueue.main.async {
        guard GKLocalPlayer.local.isAuthenticated, let presenter = self.topViewController() else {
          promise.resolve(false)
          return
        }
        let gcState: GKGameCenterViewControllerState
        switch state {
        case "leaderboards":
          gcState = .leaderboards
        case "achievements":
          gcState = .achievements
        default:
          gcState = .default
        }
        let vc = GKGameCenterViewController(state: gcState)
        vc.gameCenterDelegate = self.gcDelegate
        presenter.present(vc, animated: true) {
          promise.resolve(true)
        }
      }
    }
  }
}
