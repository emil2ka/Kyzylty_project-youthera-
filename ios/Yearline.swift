import UIKit
import WebKit
import Speech
import AVFoundation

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
        (window?.rootViewController as? YearlineViewController)?.cancelSpeech()
    }
}

final class YearlineViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let site = URL(string: "https://yearline-youthera.vercel.app/")!
    private let fallback = Bundle.main.url(forResource: "Yearline", withExtension: "html")!
    private var web: WKWebView!
    private var task: SFSpeechRecognitionTask?
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var sessionID: Int = 0
    private var transcript = ""
    private var showingFallback = false
    private let allowedHosts = ["www.enbek.kz", "shokan.edu.kz", "kokshetau.hh.kz"]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "yearlineShare")
        config.userContentController.add(self, name: "yearlineSpeech")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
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
        if message.name == "yearlineSpeech" {
            switch data["action"] {
            case "start": dictate(data["lang"] == "kk-KZ" ? "kk-KZ" : "ru-RU")
            case "stop": finishSpeech(sessionID)
            default: cancelSpeech()
            }
        } else if let name = data["name"], let value = data["data"],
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

    private func dictate(_ language: String) {
        cancelSpeech()
        let id = sessionID
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self, self.sessionID == id else { return }
                guard status == .authorized else { self.finishSpeech(id); return }
                AVAudioSession.sharedInstance().requestRecordPermission { [weak self] granted in
                    DispatchQueue.main.async {
                        guard let self, self.sessionID == id else { return }
                        if granted { self.startRecording(language, id: id) }
                        else { self.finishSpeech(id) }
                    }
                }
            }
        }
    }
    private func startRecording(_ language: String, id: Int) {
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language)),
              recognizer.isAvailable, UIApplication.shared.applicationState == .active else { finishSpeech(id); return }
        do {
            let sound = AVAudioSession.sharedInstance()
            try sound.setCategory(.record, mode: .measurement)
            try sound.setActive(true)
            let engine = AVAudioEngine()
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { finishSpeech(id); return }
            let buffer = SFSpeechAudioBufferRecognitionRequest()
            buffer.shouldReportPartialResults = true
            buffer.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { audio, _ in buffer.append(audio) }
            self.engine = engine
            request = buffer
            task = recognizer.recognitionTask(with: buffer) { [weak self] result, error in
                DispatchQueue.main.async {
                    guard let self, self.sessionID == id else { return }
                    if let result { self.transcript = result.bestTranscription.formattedString }
                    if result?.isFinal == true || error != nil { self.finishSpeech(id) }
                }
            }
            engine.prepare()
            try engine.start()
            DispatchQueue.main.asyncAfter(deadline: .now() + 18) { [weak self] in self?.finishSpeech(id) }
        } catch { finishSpeech(id) }
    }
    private func finishSpeech(_ id: Int) {
        guard sessionID == id else { return }
        let text = transcript
        cancelSpeech()
        web.callAsyncJavaScript("window.yearlineDictated?.(text)", arguments: ["text": text], in: nil, in: .page) { _ in }
    }
    func cancelSpeech() {
        sessionID += 1
        transcript = ""
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        request?.endAudio()
        task?.cancel()
        task = nil
        request = nil
        let sound = AVAudioSession.sharedInstance()
        if sound.category == .record {
            try? sound.setActive(false, options: .notifyOthersOnDeactivation)
            try? sound.setCategory(.playback)
        }
    }
}
