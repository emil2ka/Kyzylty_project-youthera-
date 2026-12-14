import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = YearlineViewController()
        window.makeKeyAndVisible()
        self.window = window
    }
    func sceneDidEnterBackground(_ scene: UIScene) {
        (window?.rootViewController as? YearlineViewController)?.stopVoiceCall()
    }
}

final class YearlineViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private let site = URL(string: "https://yearline-youthera.vercel.app/")!
    private let fallback = Bundle.main.url(forResource: "Yearline", withExtension: "html")!
    private var web: WKWebView!
    private var showingFallback = false
    private let allowedHosts = ["www.enbek.kz", "shokan.edu.kz", "kokshetau.hh.kz", "stat.gov.kz"]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "yearlineShare")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        web.isOpaque = false
        view.backgroundColor = .systemBackground
        view.addSubview(web)
        web.load(URLRequest(url: site, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 10))
    }

    private func offline() {
        guard !showingFallback else { return }
        showingFallback = true
        web.loadFileURL(fallback, allowingReadAccessTo: fallback)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { offline() }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { offline() }
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            decisionHandler(.cancel)
            offline()
        } else { decisionHandler(.allow) }
    }
    private func trusted(_ url: URL) -> Bool {
        (url.scheme == "https" && url.host == site.host && (url.port ?? 443) == 443) ||
        (url.isFileURL && url.standardizedFileURL.path == fallback.standardizedFileURL.path)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if trusted(url) { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated && (url.scheme == "tel" || (url.scheme == "https" && allowedHosts.contains(url.host ?? ""))) {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let url = message.frameInfo.request.url, trusted(url),
              let data = message.body as? [String: String] else { return }
        if message.name == "yearlineShare", let name = data["name"], let value = data["data"],
                  name.range(of: #"^Yearline[-a-zA-Z0-9_]*\.(txt|ics)$"#, options: .regularExpression) != nil,
                  value.utf8.count <= 65536 {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
            do {
                try Data(value.utf8).write(to: url, options: [.atomic, .completeFileProtection])
                let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                share.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: url) }
                present(share, animated: true)
            } catch { return }
        }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let permitted = frame.isMainFrame && type == .microphone && origin.protocol == "https" &&
            origin.host == site.host && (origin.port == 0 || origin.port == 443)
        decisionHandler(permitted ? .prompt : .deny)
    }

    func stopVoiceCall() {
        web?.evaluateJavaScript("window.dispatchEvent(new Event('yearline-background'))")
    }
}
