// The same page in the engine of Safari, which every Mac has: swift browser/webkit.swift <address>…
// Nothing drives it from outside, so the page checks itself: see `tour` in page.ts.
import AppKit
import WebKit

final class Visit: NSObject, WKNavigationDelegate {
  var addresses = Array(CommandLine.arguments.dropFirst())
  var failed = false
  var view: WKWebView!
  var window: NSWindow!

  func next() {
    guard let address = addresses.first else { exit(failed ? 1 : 0) }
    let phone = address.contains("phone")
    let size = NSRect(x: -20000, y: -20000, width: phone ? 375 : 1100, height: 900)
    let settings = WKWebViewConfiguration()
    settings.websiteDataStore = .nonPersistent()
    view = WKWebView(frame: NSRect(origin: .zero, size: size.size), configuration: settings)
    view.navigationDelegate = self
    window = NSWindow(contentRect: size, styleMask: .borderless, backing: .buffered, defer: false)
    window.contentView = view
    window.orderBack(nil)
    view.load(URLRequest(url: URL(string: address)!))
  }

  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    let address = addresses.removeFirst()
    view.callAsyncJavaScript("while (!window.page) await new Promise((done) => setTimeout(done, 20)); await window.ready; return await window.page.tour()", in: nil, in: .page) { result in
      switch result {
      case .success(let value):
        let wrong = value as? [String] ?? ["it said nothing"]
        self.failed = self.failed || !wrong.isEmpty
        print(wrong.isEmpty ? "✓ \(address)" : "✗ \(address)\n  \(wrong.joined(separator: "\n  "))")
      case .failure(let error):
        self.failed = true
        print("✗ \(address)\n  \((error as NSError).userInfo)")
      }
      self.next()
    }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let visit = Visit()
visit.next()
Timer.scheduledTimer(withTimeInterval: 55, repeats: false) { _ in
  print("✗ it did not end in 55 seconds")
  exit(1)
}
app.run()
