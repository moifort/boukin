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
        if entry.kind == .reading && entry.variation == .a {
            VStack {
                Spacer()
                HStack(spacing: 4) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(audio.book.title).font(.subheadline.bold()).lineLimit(2)
                        remaining.font(.caption2).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    if let asin = audio.book.asin { play(asin) }
                    else { Image(systemName: "headphones") }
                }
            }
            .foregroundStyle(.white).minimumScaleFactor(0.7).padding(15)
            .background {
                WidgetCover(book: audio.book, radius: 0, blur: true)
                LinearGradient(colors: [.clear, .clear, Color.black.opacity(0.82)], startPoint: .top, endPoint: .bottom)
            }
        } else {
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
                    if let asin = audio.book.asin {
                        HStack {
                            skip(-30, asin: asin)
                            Spacer()
                            play(asin)
                            Spacer()
                            skip(30, asin: asin)
                        }
                    } else {
                        Label("Livre audio", systemImage: "headphones").font(.caption.bold())
                    }
                }
            }
            .minimumScaleFactor(0.7).padding(16).foregroundStyle(.white)
            .background { WidgetCover(book: audio.book, radius: 0, backdrop: true) }
        }
    }

    private func play(_ asin: String) -> some View {
        Button(intent: WidgetPlaybackIntent(asin)) {
            Image(systemName: audio.playing ? "pause.fill" : "play.fill")
                .font(.body.bold()).foregroundStyle(.black)
                .frame(width: 38, height: 38).background(.white, in: Circle())
                .overlay(Circle().stroke(.black.opacity(0.12)))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(audio.playing ? Text("Pause") : Text("Lecture"))
    }

    private func skip(_ seconds: Int, asin: String) -> some View {
        Button(intent: WidgetPlaybackIntent(asin, skip: seconds)) {
            Image(systemName: seconds < 0 ? "gobackward.30" : "goforward.30")
                .font(.title2).frame(width: 36, height: 38)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(seconds < 0 ? Text("Reculer de 30 secondes") : Text("Avancer de 30 secondes"))
    }
}
#endif
