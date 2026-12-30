import AppKit
import ApplicationServices
import Foundation

struct ActivitySample: Codable {
    let processId: Int32
    let processName: String
    let appName: String
    let title: String
    let titleAvailable: Bool
}

func readWindowTitle(for processId: pid_t) -> String? {
    guard AXIsProcessTrusted() else { return nil }
    let application = AXUIElementCreateApplication(processId)
    var windowValue: CFTypeRef?
    guard AXUIElementCopyAttributeValue(application, "AXFocusedWindow" as CFString, &windowValue) == .success,
          let windowValue else { return nil }
    let window = windowValue as! AXUIElement
    var titleValue: CFTypeRef?
    guard AXUIElementCopyAttributeValue(window, "AXTitle" as CFString, &titleValue) == .success,
          let title = titleValue as? String else { return nil }
    return title.trimmingCharacters(in: .whitespacesAndNewlines)
}

func currentSample() -> ActivitySample? {
    guard let application = NSWorkspace.shared.frontmostApplication else { return nil }
    let appName = application.localizedName ?? "未知应用"
    let processName = application.bundleIdentifier ?? appName
    let title = readWindowTitle(for: application.processIdentifier)
    return ActivitySample(
        processId: application.processIdentifier,
        processName: processName,
        appName: appName,
        title: title?.isEmpty == false ? title! : appName,
        titleAvailable: title?.isEmpty == false
    )
}

let encoder = JSONEncoder()
while let command = readLine(strippingNewline: true) {
    guard command == "sample" else { continue }
    if let sample = currentSample(), let data = try? encoder.encode(sample) {
        FileHandle.standardOutput.write(data)
    } else {
        FileHandle.standardOutput.write(Data("null".utf8))
    }
    FileHandle.standardOutput.write(Data("\n".utf8))
}
