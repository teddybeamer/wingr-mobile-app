import ExpoModulesCore

struct TabRecord: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var iconPaths: [String] = []
}

public final class WingrTabBarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WingrTabBar")

    View(WingrTabBarView.self) {
      Events("onSelectTab")

      Prop("tabs") { (view: WingrTabBarView, tabs: [TabRecord]) in
        view.bar.tabs = tabs.map {
          SystemTab(id: $0.id, title: $0.title, iconPaths: $0.iconPaths)
        }
      }
      Prop("activeId") { (view: WingrTabBarView, id: String) in
        view.bar.activeId = id
      }
      Prop("activeColor") { (view: WingrTabBarView, color: UIColor) in
        view.bar.activeColor = color
      }
      Prop("inactiveColor") { (view: WingrTabBarView, color: UIColor) in
        view.bar.inactiveColor = color
      }
      Prop("activeLabelColor") { (view: WingrTabBarView, color: UIColor) in
        view.bar.activeLabelColor = color
      }
      Prop("activeLabelFontName") { (view: WingrTabBarView, name: String) in
        view.bar.activeLabelFontName = name
      }
      Prop("labelFontName") { (view: WingrTabBarView, name: String) in
        view.bar.labelFontName = name
      }
      Prop("labelFontSize") { (view: WingrTabBarView, size: Double) in
        view.bar.labelFontSize = size
      }

      OnViewDidUpdateProps { (view: WingrTabBarView) in
        view.bar.applyChanges()
      }
    }
  }
}

final class WingrTabBarView: ExpoView {
  let bar = SystemTabBar()
  let onSelectTab = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = false
    addSubview(bar)
    bar.onSelect = { [weak self] id in
      self?.onSelectTab(["id": id])
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    bar.frame = bounds
  }

  // Touches beside the pill belong to the content behind it.
  override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let hit = super.hitTest(point, with: event)
    return hit === self ? nil : hit
  }
}
