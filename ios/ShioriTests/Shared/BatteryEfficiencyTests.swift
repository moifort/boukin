import Foundation
import Testing
@testable import Shiori

@Suite("Battery efficiency")
struct BatteryEfficiencyTests {
    @Test("player clock observer stops when paused or playing in background")
    @MainActor
    func playerTickInterval() {
        #expect(AudiblePlayer.tickInterval(
            isPlaying: false, hasPlayed: true, isInBackground: false, isFullPlayerVisible: true
        ) == nil)
        #expect(AudiblePlayer.tickInterval(
            isPlaying: true, hasPlayed: false, isInBackground: true, isFullPlayerVisible: false
        ) == 1)
        #expect(AudiblePlayer.tickInterval(
            isPlaying: true, hasPlayed: true, isInBackground: true, isFullPlayerVisible: true
        ) == nil)
        #expect(AudiblePlayer.tickInterval(
            isPlaying: true, hasPlayed: true, isInBackground: false, isFullPlayerVisible: false
        ) == 15)
        #expect(AudiblePlayer.tickInterval(
            isPlaying: true, hasPlayed: true, isInBackground: false, isFullPlayerVisible: true
        ) == 1)
    }

    @Test("periodic saves and foreground reloads are spaced to avoid radio wakeups")
    @MainActor
    func intervals() {
        #expect(AudiblePlayer.saveInterval >= 300)
        #expect(ContentView.absenceRefreshDelay >= 60)
        #expect(AppSupportGate.checkInterval >= 3600)
        #expect(AppSupportGate().shouldCheck())
    }

    @Test("covers decode into bounded pixel buckets matching their drawn size")
    func coverPixelBuckets() {
        #expect(CoverImages.bucketedPixelSize(points: 44, scale: 3) == 180)
        #expect(CoverImages.bucketedPixelSize(points: 84, scale: 3) == 360)
        #expect(CoverImages.bucketedPixelSize(points: 153, scale: 3) == 540)
        #expect(CoverImages.bucketedPixelSize(points: 210, scale: 3) == 720)
        #expect(CoverImages.bucketedPixelSize(points: 300, scale: 3) == 1080)
    }
}
