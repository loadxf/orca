import ExpoModulesCore
import UIKit

// Why: iPhone Duo reserves part of the window for its fold (when partially folded) and its
// camera, and neither shows up in the safe area. React Native has no view of either, so the
// window's active regions are reported here in window points, the root view's coordinates.
public class OrcaReservedRegionsModule: Module {
  private var probe: UIView?
  private var keyWindowObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("OrcaReservedRegions")

    Events("onChange")

    OnStartObserving {
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.installProbe()
        // A reconnected scene brings a new window; the probe follows it.
        self.keyWindowObserver = NotificationCenter.default.addObserver(
          forName: UIWindow.didBecomeKeyNotification, object: nil, queue: .main
        ) { [weak self] _ in
          self?.installProbe()
        }
      }
    }

    OnStopObserving {
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        if let keyWindowObserver = self.keyWindowObserver {
          NotificationCenter.default.removeObserver(keyWindowObserver)
        }
        self.keyWindowObserver = nil
        self.probe?.removeFromSuperview()
        self.probe = nil
      }
    }
  }

  private func installProbe() {
    guard let window = UIApplication.shared.delegate?.window ?? nil, probe?.window !== window else {
      return
    }
    probe?.removeFromSuperview()
    probe = nil
    #if canImport(UIKit, _version: 9127.0.85)
      // 9127.0.85 is UIKit in the iOS 27.1 SDK, the first with reserved regions; older Xcodes skip this.
      if #available(iOS 27.1, *) {
        let probe = ReservedRegionsProbe(frame: window.bounds)
        probe.onChange = { [weak self] payload in
          self?.sendEvent("onChange", payload)
        }
        window.insertSubview(probe, at: 0)
        self.probe = probe
      }
    #endif
  }
}

#if canImport(UIKit, _version: 9127.0.85)
  /// Invisible full-window view: it is laid out on every window resize, safe-area change and keyboard
  /// move, and UIKit lays it out again when the reserved regions it read change (a fold that keeps the size).
  @available(iOS 27.1, *)
  private final class ReservedRegionsProbe: UIView {
    var onChange: (([String: Any]) -> Void)?
    private var reported: ReservedRegionsSnapshot?
    /// The keyboard's latest end frame in screen coordinates; nil until the keyboard first moves.
    private var keyboardFrame: CGRect?

    override init(frame: CGRect) {
      super.init(frame: frame)
      autoresizingMask = [.flexibleWidth, .flexibleHeight]
      isUserInteractionEnabled = false
      isAccessibilityElement = false
      // Not keyboardLayoutGuide: constraints on it crash UIKit's split keyboard on an unfolded Duo.
      NotificationCenter.default.addObserver(
        self, selector: #selector(keyboardWillChangeFrame(_:)),
        name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
    }

    required init?(coder: NSCoder) {
      fatalError("init(coder:) is not supported")
    }

    @objc private func keyboardWillChangeFrame(_ notification: Notification) {
      keyboardFrame = notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
      setNeedsLayout()
    }

    override func safeAreaInsetsDidChange() {
      super.safeAreaInsetsDidChange()
      setNeedsLayout()
    }

    override func layoutSubviews() {
      super.layoutSubviews()
      guard let window else { return }
      var keyboardInset: CGFloat = 0
      if let keyboardFrame {
        let overlap = window.convert(keyboardFrame, from: window.screen.coordinateSpace)
          .intersection(window.bounds)
        keyboardInset = overlap.isNull ? 0 : overlap.height
      }
      let hasFoldDivision = !window.reservedRegions(kind: .division, options: .includeInactive)
        .isEmpty
      let occlusions = window.reservedRegions(kind: .occlusion).map(\.frame)
      // Same top as the root's (OrcaWindowControlsInset), so pages clear iPad window controls and
      // the open portrait Duo's top edge too.
      var safeAreaInsets = window.safeAreaInsets
      safeAreaInsets.top = max(
        safeAreaInsets.top, window.edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top)
      if hasFoldDivision,
        Self.hasPortraitStatusColumn(
          bounds: window.bounds, insets: window.safeAreaInsets, occlusions: occlusions)
      {
        safeAreaInsets.top = max(safeAreaInsets.top, Self.duoPortraitTopInset)
      }
      let snapshot = ReservedRegionsSnapshot(
        divisions: window.reservedRegions(kind: .division).map(\.frame),
        hasFoldDivision: hasFoldDivision,
        occlusions: occlusions,
        windowBounds: window.bounds,
        windowSafeAreaInsets: safeAreaInsets,
        keyboardInset: keyboardInset
      )
      // The first layout always reports, so a listener starts from the real state.
      guard snapshot != reported else { return }
      reported = snapshot
      onChange?(snapshot.payload)
    }

    /// Same as OrcaWindowControlsInset's open portrait iPhone Duo top, which the root adds.
    private static let duoPortraitTopInset: CGFloat = 20

    /// A portrait window whose status bar is a column filling a side inset from a screen edge.
    private static func hasPortraitStatusColumn(
      bounds: CGRect, insets: UIEdgeInsets, occlusions: [CGRect]
    ) -> Bool {
      guard bounds.height > bounds.width else { return false }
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
      return false
    }
  }

  private struct ReservedRegionsSnapshot: Equatable {
    let divisions: [CGRect]
    let hasFoldDivision: Bool
    let occlusions: [CGRect]
    let windowBounds: CGRect
    let windowSafeAreaInsets: UIEdgeInsets
    let keyboardInset: CGFloat

    var payload: [String: Any] {
      [
        "divisions": divisions.map(Self.rectPayload),
        "hasFoldDivision": hasFoldDivision,
        "occlusions": occlusions.map(Self.rectPayload),
        "windowSafeArea": [
          "bounds": Self.rectPayload(windowBounds),
          "insets": [
            "top": Double(windowSafeAreaInsets.top),
            "right": Double(windowSafeAreaInsets.right),
            "bottom": Double(windowSafeAreaInsets.bottom),
            "left": Double(windowSafeAreaInsets.left),
          ],
        ],
        "keyboardInset": Double(keyboardInset),
      ]
    }

    private static func rectPayload(_ rect: CGRect) -> [String: Double] {
      [
        "x": Double(rect.minX), "y": Double(rect.minY), "width": Double(rect.width),
        "height": Double(rect.height),
      ]
    }
  }
#endif
