import ExpoModulesCore
import UIKit

// iPadOS 26 window controls overlap the plain safe area; fold the corner-adapted inset into the root so all headers clear them.
public class OrcaWindowControlsInsetSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if let window = application.delegate?.window ?? nil {
      WindowControlsInsetProbe.install(in: window)
    }
    // Under the UIScene lifecycle the scene delegate creates the window after launch.
    NotificationCenter.default.addObserver(
      forName: UIWindow.didBecomeKeyNotification, object: nil, queue: .main
    ) { notification in
      if let window = notification.object as? UIWindow,
        window === UIApplication.shared.delegate?.window ?? nil
      {
        WindowControlsInsetProbe.install(in: window)
      }
    }
    return true
  }
}

/// Measure window resize/safe-area changes outside the root’s extra inset to avoid feedback.
private final class WindowControlsInsetProbe: UIView {
  private var rootObservation: NSKeyValueObservation?

  static func install(in window: UIWindow) {
    guard !window.subviews.contains(where: { $0 is WindowControlsInsetProbe }) else { return }
    let probe = WindowControlsInsetProbe(frame: window.bounds)
    probe.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    probe.isUserInteractionEnabled = false
    probe.isAccessibilityElement = false
    window.insertSubview(probe, at: 0)
    // The dev launcher and reloads swap the root controller; the new one needs the inset too.
    probe.rootObservation = window.observe(\.rootViewController, options: [.new]) { [weak probe] _, _ in
      probe?.setNeedsLayout()
    }
  }

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard let window, let root = window.rootViewController else { return }
    let extraTop = Self.windowControlsTopInset(of: window)
    if root.additionalSafeAreaInsets.top != extraTop {
      root.additionalSafeAreaInsets.top = extraTop
    }
  }

  private static func windowControlsTopInset(of window: UIWindow) -> CGFloat {
    var top = window.safeAreaInsets.top
    #if compiler(>=6.2)
      if #available(iOS 26.0, *) {
        top = max(top, window.edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top)
      }
    #endif
    if isOpenPortraitDuo(window) {
      top = max(top, duoPortraitTopInset)
    }
    return max(0, top - window.safeAreaInsets.top)
  }

  /// An open portrait iPhone Duo shows its status bar in a side column and reports no top inset,
  /// so headers would sit against the rounded top edge. Keep in sync with OrcaReservedRegions.
  static let duoPortraitTopInset: CGFloat = 20

  /// Only the iPhone Duo (it has a fold), open in portrait (its status column down a side edge).
  private static func isOpenPortraitDuo(_ window: UIWindow) -> Bool {
    #if canImport(UIKit, _version: 9127.0.85)
      // 9127.0.85 is UIKit in the iOS 27.1 SDK, the first with reserved regions.
      if #available(iOS 27.1, *) {
        let bounds = window.bounds
        guard bounds.height > bounds.width,
          !window.reservedRegions(kind: .division, options: .includeInactive).isEmpty
        else { return false }
        let occlusions = window.reservedRegions(kind: .occlusion).map(\.frame)
        let insets = window.safeAreaInsets
        // A status column fills a side inset's width from the top or bottom screen edge.
        for (start, end) in [
          (bounds.maxX - insets.right, bounds.maxX), (bounds.minX, bounds.minX + insets.left),
        ] where end - start >= 60 {
          if occlusions.contains(where: {
            $0.minX <= start + 1 && $0.maxX >= end - 1
              && ($0.minY <= bounds.minY + 1 || $0.maxY >= bounds.maxY - 1)
          }) {
            return true
          }
        }
      }
    #endif
    return false
  }
}
