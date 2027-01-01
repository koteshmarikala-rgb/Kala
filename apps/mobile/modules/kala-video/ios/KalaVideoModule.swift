import AVFoundation
import ExpoModulesCore

public class KalaVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KalaVideo")
    Events("progress")
    // The size of 1280 by 720 is iOS's own choice of preset, so `longest` is only used on Android.
    AsyncFunction("shrink") { (uri: URL, targetBytes: Double, longest: Int, promise: Promise) in
      guard let export = AVAssetExportSession(asset: AVURLAsset(url: uri), presetName: AVAssetExportPreset1280x720) else {
        promise.reject("ERR_SHRINK", "This video can't be converted")
        return
      }
      let out = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
      export.outputURL = out
      export.outputFileType = .mp4
      export.shouldOptimizeForNetworkUse = true
      export.metadataItemFilter = .forSharing()
      export.fileLengthLimit = Int64(targetBytes * 0.9)
      let timer = DispatchSource.makeTimerSource(queue: .main)
      timer.schedule(deadline: .now() + 0.4, repeating: 0.4)
      timer.setEventHandler { [weak self] in self?.sendEvent("progress", ["part": Double(export.progress)]) }
      timer.resume()
      export.exportAsynchronously {
        timer.cancel()
        if export.status == .completed { promise.resolve(out.absoluteString) } else { promise.reject("ERR_SHRINK", export.error?.localizedDescription ?? "This video can't be converted") }
      }
    }
  }
}
