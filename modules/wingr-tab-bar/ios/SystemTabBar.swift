import UIKit

struct SystemTab: Equatable {
  let id: String
  let title: String
  // SVG path data on a 24 x 24 canvas, drawn as 1.5 pt strokes.
  let iconPaths: [String]
}

// Apple's own UITabBar without a UITabBarController. On iOS 26+ the system
// draws it as the floating Liquid Glass pill, sized to its tabs, with the glass
// bubble that travels between them (tap or drag).
final class SystemTabBar: UIView, UITabBarDelegate {
  var onSelect: ((String) -> Void)?

  // Set these, then call applyChanges().
  var tabs: [SystemTab] = [] { didSet { needsRebuild = needsRebuild || tabs != oldValue } }
  var activeColor: UIColor = .systemBlue { didSet { needsRebuild = needsRebuild || activeColor != oldValue } }
  var inactiveColor: UIColor = .lightGray { didSet { needsRebuild = needsRebuild || inactiveColor != oldValue } }
  // The active tab's label; the active icon keeps activeColor.
  var activeLabelColor: UIColor? { didSet { needsRebuild = needsRebuild || activeLabelColor != oldValue } }
  var activeLabelFontName: String? { didSet { needsRebuild = needsRebuild || activeLabelFontName != oldValue } }
  var labelFontName: String? { didSet { needsRebuild = needsRebuild || labelFontName != oldValue } }
  var labelFontSize: CGFloat = 12 { didSet { needsRebuild = needsRebuild || labelFontSize != oldValue } }
  var activeId: String?

  private var needsRebuild = true
  // A 62 pt pill in UIKit's standard 83 pt bar.
  private static let roomBelowPill: CGFloat = 21
  private let bar = UITabBar()

  override init(frame: CGRect) {
    super.init(frame: frame)
    bar.delegate = self
    bar.overrideUserInterfaceStyle = .dark
    addSubview(bar)
  }

  required init?(coder: NSCoder) {
    fatalError("init(coder:) is not supported")
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    // The pill is as tall as the bar minus the room UIKit keeps below it, so
    // the bar gets its full height and that room hangs below this view.
    bar.frame = CGRect(
      x: 0, y: 0, width: bounds.width, height: bounds.height + Self.roomBelowPill)
  }

  // Only the pill takes touches: the bar itself spans the whole width, and
  // content on either side of the pill has to stay tappable.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit === self || hit === bar ? nil : hit
  }

  func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
    guard tabs.indices.contains(item.tag) else { return }
    onSelect?(tabs[item.tag].id)
  }

  func applyChanges() {
    if needsRebuild {
      needsRebuild = false
      rebuild()
    }
    // UIKit moves the bubble to the new tab. After a tap it is already there.
    guard let index = tabs.firstIndex(where: { $0.id == activeId }),
      let item = bar.items?[index], bar.selectedItem !== item
    else { return }
    bar.selectedItem = item
  }

  private func rebuild() {
    let font =
      labelFontName.flatMap { UIFont(name: $0, size: labelFontSize) }
      ?? .systemFont(ofSize: labelFontSize)
    let activeFont =
      activeLabelFontName.flatMap { UIFont(name: $0, size: labelFontSize) } ?? font
    let selectedLabelColor = activeLabelColor ?? activeColor
    // The glass bar draws the selected title in its tint colour and takes title
    // fonts from its appearance, not from the items. The icons are drawn in
    // their own colours, so the tint only reaches the labels.
    bar.tintColor = selectedLabelColor
    let appearance = bar.standardAppearance.copy()
    for layout in [
      appearance.stackedLayoutAppearance, appearance.inlineLayoutAppearance,
      appearance.compactInlineLayoutAppearance,
    ] {
      // UIKit leaves 4 pt between icon and title; the design has 6.
      layout.normal.titlePositionAdjustment = UIOffset(horizontal: 0, vertical: 2)
      layout.selected.titlePositionAdjustment = UIOffset(horizontal: 0, vertical: 2)
      layout.normal.titleTextAttributes = [.font: font, .foregroundColor: inactiveColor]
      layout.selected.titleTextAttributes = [
        .font: activeFont, .foregroundColor: selectedLabelColor,
      ]
    }
    bar.standardAppearance = appearance
    bar.scrollEdgeAppearance = appearance
    bar.items = tabs.enumerated().map { index, tab in
      let icon = Self.icon(tab.iconPaths)
      // Original colours: the glass bar ignores its own unselected tint.
      let item = UITabBarItem(
        title: tab.title,
        image: icon.withTintColor(inactiveColor, renderingMode: .alwaysOriginal),
        selectedImage: icon.withTintColor(activeColor, renderingMode: .alwaysOriginal)
      )
      item.tag = index
      item.setTitleTextAttributes(
        [.font: font, .foregroundColor: inactiveColor], for: .normal)
      item.setTitleTextAttributes(
        [.font: activeFont, .foregroundColor: selectedLabelColor],
        for: .selected)
      return item
    }
  }

  private static func icon(_ paths: [String]) -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: 24, height: 24)).image { _ in
      UIColor.black.setStroke()
      for data in paths {
        let path = bezierPath(data)
        path.lineWidth = 1.5
        path.lineCapStyle = .round
        path.stroke()
      }
    }
  }

  // The absolute M, L, H, V, C and Z commands, which is all the icons use.
  private static func bezierPath(_ data: String) -> UIBezierPath {
    let path = UIBezierPath()
    let scanner = Scanner(string: data)
    scanner.charactersToBeSkipped = CharacterSet(charactersIn: " ,\n")
    func number() -> CGFloat { CGFloat(scanner.scanDouble() ?? 0) }
    func point() -> CGPoint {
      let x = number()
      return CGPoint(x: x, y: number())
    }
    while let command = scanner.scanCharacter() {
      switch command {
      case "M": path.move(to: point())
      case "L": path.addLine(to: point())
      case "H": path.addLine(to: CGPoint(x: number(), y: path.currentPoint.y))
      case "V": path.addLine(to: CGPoint(x: path.currentPoint.x, y: number()))
      case "C":
        let first = point()
        let second = point()
        path.addCurve(to: point(), controlPoint1: first, controlPoint2: second)
      case "Z": path.close()
      default: return path
      }
    }
    return path
  }
}
