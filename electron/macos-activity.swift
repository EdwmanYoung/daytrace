import AppKit
import ApplicationServices
import CoreAudio
import Foundation

struct ActivitySample: Codable {
    let processId: Int32
    let processName: String
    let appName: String
    let title: String
    let titleAvailable: Bool
    let audioPlaying: Bool
}

func isAudioPlaying() -> Bool {
    var deviceId = AudioDeviceID(0)
    var address = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDefaultOutputDevice,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    var size = UInt32(MemoryLayout<AudioDeviceID>.size)
    guard AudioObjectGetPropertyData(
        AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &deviceId
    ) == noErr else { return false }

    var isRunning: UInt32 = 0
    address.mSelector = kAudioDevicePropertyDeviceIsRunningSomewhere
    size = UInt32(MemoryLayout<UInt32>.size)
    guard AudioObjectGetPropertyData(deviceId, &address, 0, nil, &size, &isRunning) == noErr else { return false }
    return isRunning != 0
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
        titleAvailable: title?.isEmpty == false,
        audioPlaying: isAudioPlaying()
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
