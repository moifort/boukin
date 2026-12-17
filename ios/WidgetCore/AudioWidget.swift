#if WIDGET_EXTENSION || DEBUG
import SwiftUI
import WidgetKit

struct AudioWidget: View {
    let entry: ShelfEntry
    let audio: WidgetAudio

    private var elapsed: Double {
        min(audio.duration, audio.elapsed + (audio.playing ? max(0, entry.date.timeIntervalSince(audio.updated)) : 0))
    }

    private var remaining: Text {
        let minutes = Int(max(0, audio.duration - elapsed) / 60)
        if audio.duration <= 0 { return Text("Livre audio") }
        if minutes < 60 { return Text("\(minutes) min restantes") }
        return Text("\(minutes / 60) h \(minutes % 60) restantes")
    }

    private var fraction: Double { audio.duration > 0 ? elapsed / audio.duration : 0 }

    var body: some View {
        switch entry.variation {
        case .a:
            VStack {
                Spacer()
                HStack(spacing: 4) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(audio.book.title).font(.subheadline.bold()).lineLimit(2)
                        remaining.font(.caption2).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    play
                }
            }
            .foregroundStyle(.white).minimumScaleFactor(0.7).padding(15)
            .background {
                WidgetCover(book: audio.book, radius: 0, blur: entry.frosted)
                LinearGradient(colors: [.clear, .clear, Color.black.opacity(0.82)], startPoint: .top, endPoint: .bottom)
            }
        case .b:
            VStack(alignment: .leading, spacing: 5) {
                Label {
                    if let chapter = audio.chapter { Text("Chapitre \(chapter)") }
                    else { Text("Livre audio") }
                } icon: { Image(systemName: "headphones") }
                .font(.caption.bold()).foregroundStyle(.cyan)
                Text(audio.book.title).font(.headline).lineLimit(2)
                Spacer(minLength: 0)
                wave
                Spacer(minLength: 0)
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        if audio.chapterLength > 0 {
                            let position = audio.chapterElapsed + elapsed - audio.elapsed
                            if audio.playing && position < audio.chapterLength {
                                let start = entry.date.addingTimeInterval(-position)
                                Text(timerInterval: start...start.addingTimeInterval(audio.chapterLength), countsDown: false)
                                    .monospacedDigit().bold()
                            } else { Text(clock(min(position, audio.chapterLength))).bold() }
                            Text("sur \(clock(audio.chapterLength))").font(.caption2).foregroundStyle(.secondary)
                        } else { remaining.font(.caption) }
                    }
                    Spacer(minLength: 0)
                    play
                }
            }
            .minimumScaleFactor(0.7).padding(16)
        case .c:
            HStack(spacing: 14) {
                WidgetCover(book: audio.book, radius: 10).aspectRatio(1, contentMode: .fit)
                VStack(alignment: .leading, spacing: 4) {
                    Text(audio.book.title).font(.title3.bold()).lineLimit(2)
                    Text(audio.book.subtitle).font(.caption).lineLimit(1).foregroundStyle(.secondary)
                    Spacer(minLength: 1)
                    HStack {
                        remaining
                        Spacer(minLength: 2)
                        if audio.duration > 0 { Text("\(Int(fraction * 100)) %") }
                    }
                    .font(.caption.bold()).lineLimit(1)
                    WidgetMeter(fraction: fraction)
                    Spacer(minLength: 1)
                    HStack {
                        skip(-30)
                        Spacer()
                        play
                        Spacer()
                        skip(30)
                    }
                }
            }
            .minimumScaleFactor(0.7).padding(16).foregroundStyle(.white)
            .background { WidgetCover(book: audio.book, radius: 0, backdrop: true) }
        }
    }

    private func clock(_ value: Double) -> String {
        let t = Int(max(value, 0))
        return t < 3600 ? String(format: "%d:%02d", t / 60, t % 60)
            : String(format: "%d:%02d:%02d", t / 3600, t / 60 % 60, t % 60)
    }

    private var play: some View {
        Button(intent: WidgetPlaybackIntent(audio.book.asin ?? "")) {
            Image(systemName: audio.playing ? "pause.fill" : "play.fill")
                .font(.body.bold()).foregroundStyle(.black)
                .frame(width: 38, height: 38).background(.white, in: Circle())
                .overlay(Circle().stroke(.black.opacity(0.12)))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(audio.playing ? Text("Pause") : Text("Lecture"))
    }

    private func skip(_ seconds: Int) -> some View {
        Button(intent: WidgetPlaybackIntent(audio.book.asin ?? "", skip: seconds)) {
            Image(systemName: seconds < 0 ? "gobackward.30" : "goforward.30")
                .font(.title2).frame(width: 36, height: 38)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(seconds < 0 ? Text("Reculer de 30 secondes") : Text("Avancer de 30 secondes"))
    }

    private var wave: some View {
        let value = audio.chapterLength > 0 ? (audio.chapterElapsed + elapsed - audio.elapsed) / audio.chapterLength : fraction
        return HStack(spacing: 2) {
            ForEach(0..<28, id: \.self) { i in
                Capsule().fill(Double(i) / 28 < value ? Color.cyan : .secondary.opacity(0.25))
                    .frame(height: 5 + 23 * abs(sin(Double(i) * 1.9 + 0.3) * cos(Double(i) * 0.32)))
            }
        }
        .accessibilityHidden(true)
    }
}
#endif
