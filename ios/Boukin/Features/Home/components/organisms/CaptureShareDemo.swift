import SwiftUI

/// A capture of a video shared to the app, played in the room of a cover: the
/// video and the book it shows, the flash, the share sheet, a finger on the
/// app's icon, then the book with the account that recommends it. It rests on
/// the book; a tap plays it again. With Reduce Motion it is one picture, the
/// capture behind the book.
struct CaptureShareDemo: View {
    let playback: CaptureDemoPlayback
    /// Whether the page it stands on is the one shown, and still asked for.
    var isShown = true
    var width: CGFloat = Self.size.width

    /// Drawn at the phone's size, and scaled from there.
    private static let size = CGSize(width: 124, height: 186)

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isUnderLaunchCurtain) private var isUnderLaunchCurtain
    @Environment(\.scenePhase) private var scenePhase

    private var step: CaptureDemoStep { playback.step }

    var body: some View {
        Button(action: playback.replay) {
            ZStack {
                if reduceMotion { still } else { film }
            }
            .frame(width: Self.size.width, height: Self.size.height)
            .scaleEffect(width / Self.size.width)
            .frame(width: width, height: width * Self.size.height / Self.size.width)
            .contentShape(.rect)
        }
        .buttonStyle(CaptureDemoButtonStyle())
        .task(id: Run(isInSight: isInSight, isStill: reduceMotion, replays: playback.replays)) {
            guard !reduceMotion else { return }
            await playback.play(isInSight: isInSight)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Une capture de TikTok partagée à Boukin devient un livre, avec le compte qui le conseille")
        .accessibilityAddTraits(.isImage)
    }

    /// What the film starts over on.
    private struct Run: Equatable {
        let isInSight: Bool
        let isStill: Bool
        let replays: Int
    }

    private var isInSight: Bool { isShown && !isUnderLaunchCurtain && scenePhase == .active }

    private var film: some View {
        ZStack {
            CaptureDemoShareSheet()
                .offset(y: isSheetUp ? 0 : step < .sharing ? 22 : 8)
                .opacity(isSheetUp ? 1 : 0)
                .animation(step == .sharing ? .smooth(duration: 0.45).delay(0.35) : .easeOut(duration: 0.35), value: isSheetUp)
                .frame(maxHeight: .infinity, alignment: .bottom)
                .offset(y: 4)
            // Over the sheet it crosses, under the icon it ends in.
            CaptureDemoVideo(isPlaying: step >= .watching, isFramed: step >= .flash, flash: step == .flash ? 0.95 : 0)
                .animation(step == .flash ? .easeOut(duration: 0.1) : .easeOut(duration: 0.45), value: step == .flash)
                .scaleEffect(videoScale)
                .offset(y: videoOffset)
                .opacity(step >= .watching && step < .landed ? 1 : 0)
                .animation(videoAnimation, value: step)
            appIcon
            finger
            CaptureDemoBook()
                .scaleEffect(bookScale)
                .opacity(isBookShown ? 1 : 0)
                .animation(bookAnimation, value: step)
            CaptureDemoAccount()
                .scaleEffect(isAccountShown ? 1 : 0.7)
                .opacity(isAccountShown ? 1 : 0)
                .offset(y: isAccountShown ? 0 : 12)
                .animation(isAccountShown ? .spring(duration: 0.45, bounce: 0.35) : .easeOut(duration: 0.25), value: isAccountShown)
                .frame(maxHeight: .infinity, alignment: .bottom)
                .offset(y: 10)
        }
    }

    /// The capture's frame tilted behind the book it gives.
    private var still: some View {
        ZStack {
            CaptureDemoVideo(isPlaying: false, isFramed: true, flash: 0, isLabelled: false)
                .scaleEffect(0.86)
                .rotationEffect(.degrees(-7))
                .offset(x: -9, y: -4)
            CaptureDemoBook()
                .scaleEffect(0.84)
                .offset(x: 12, y: 10)
            CaptureDemoAccount()
                .frame(maxHeight: .infinity, alignment: .bottom)
                .offset(y: 10)
        }
    }

    // MARK: - The video and its capture

    private var videoScale: CGFloat {
        switch step {
        case .rest: 0.92
        case .watching, .flash, .captured: 1
        case .sharing, .tapping: 0.62
        case .sending, .landed, .opening, .arriving, .credited: 0.1
        }
    }

    private var videoOffset: CGFloat {
        switch step {
        case .rest, .watching, .flash, .captured: 0
        // Over the share sheet.
        case .sharing, .tapping: -31
        // In the icon.
        case .sending, .landed, .opening, .arriving, .credited: Self.iconOffset
        }
    }

    private var videoAnimation: Animation? {
        switch step {
        case .watching: .easeOut(duration: 0.35)
        case .sharing: .smooth(duration: 0.6)
        case .sending: .easeIn(duration: 0.43)
        case .landed: .easeOut(duration: 0.1)
        default: nil
        }
    }

    // MARK: - The share

    private var isSheetUp: Bool { step >= .sharing && step < .opening }

    /// From the stage's middle down to the icon's place in the sheet.
    private static let iconOffset: CGFloat = 68

    private var appIcon: some View {
        Image("launch-icon")
            .resizable()
            .frame(width: 32, height: 32)
            .clipShape(.rect(cornerRadius: 8, style: .continuous))
            .scaleEffect(iconScale)
            .offset(y: iconRise)
            .opacity(step >= .sharing && step < .arriving ? 1 : 0)
            .animation(iconAnimation, value: step)
    }

    private var iconScale: CGFloat {
        switch step {
        case .tapping: 0.84
        case .landed: 1.22
        case .opening: 1.9
        case .arriving, .credited: 2.4
        default: 1
        }
    }

    private var iconRise: CGFloat {
        switch step {
        case .rest, .watching, .flash, .captured: Self.iconOffset + 22
        case .sharing, .tapping, .sending, .landed: Self.iconOffset
        case .opening, .arriving, .credited: 0
        }
    }

    private var iconAnimation: Animation? {
        switch step {
        case .sharing: .smooth(duration: 0.45).delay(0.35)
        case .tapping: .easeOut(duration: 0.15).delay(0.12)
        case .sending: .spring(duration: 0.3, bounce: 0.3)
        case .landed: .spring(duration: 0.25, bounce: 0.4)
        case .opening: .smooth(duration: 0.4)
        case .arriving: .easeOut(duration: 0.3)
        default: nil
        }
    }

    private var finger: some View {
        Circle()
            .fill(.white.opacity(0.75))
            .frame(width: 26, height: 26)
            .scaleEffect(step < .tapping ? 1.7 : step == .tapping ? 1 : 1.6)
            .opacity(step == .tapping ? 1 : 0)
            .offset(x: 2, y: Self.iconOffset + 3)
            .animation(step == .tapping || step == .sending ? .easeOut(duration: 0.25) : nil, value: step)
    }

    // MARK: - The book

    private var isBookShown: Bool { step == .rest || step >= .arriving }
    private var isAccountShown: Bool { step == .rest || step == .credited }

    private var bookScale: CGFloat {
        switch step {
        case .rest, .arriving, .credited: 1
        case .watching: 0.96
        default: 0.42
        }
    }

    private var bookAnimation: Animation? {
        switch step {
        case .watching: .easeOut(duration: 0.3)
        case .arriving: .spring(duration: 0.55, bounce: 0.3)
        default: nil
        }
    }
}

/// Nothing moves under the finger but the film itself.
private struct CaptureDemoButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { configuration.label }
}

/// The video: who recommends the book, the book, and what the network draws
/// over it.
private struct CaptureDemoVideo: View {
    let isPlaying: Bool
    /// The capture's white frame.
    let isFramed: Bool
    /// How white the screen is.
    let flash: Double
    var isLabelled = true

    private static let shape = RoundedRectangle(cornerRadius: 18, style: .continuous)

    var body: some View {
        ZStack(alignment: .topLeading) {
            Image("demo-influencer-video")
                .resizable()
                .frame(width: 198, height: 198)
                .scaleEffect(isPlaying ? 1.07 : 1)
                .offset(x: isPlaying ? 3 : 0, y: isPlaying ? -2 : 0)
                // The hand-held camera drifts.
                .animation(isPlaying ? .linear(duration: 2) : nil, value: isPlaying)
                .offset(x: -36, y: -6)
            Image("demo-book")
                .resizable()
                .scaledToFill()
                .frame(width: 52, height: 78)
                .clipShape(.rect(cornerRadius: 3))
                .shadow(color: .black.opacity(0.55), radius: 7, y: 6)
                .rotationEffect(.degrees(-7))
                .offset(x: 14, y: 82)
            if isLabelled {
                // To the screen's edges, not the wider picture's.
                labels.frame(width: 124, height: 186)
            }
            Color.white.opacity(flash)
        }
        .frame(width: 124, height: 186, alignment: .topLeading)
        .clipShape(Self.shape)
        .overlay {
            Self.shape.strokeBorder(.white, lineWidth: 4).opacity(isFramed ? 1 : 0)
        }
        // The phone's edge.
        .background {
            Self.shape
                .fill(.black.shadow(.drop(color: .black.opacity(0.45), radius: 13, y: 12)))
                .stroke(Color(white: 0.045), lineWidth: 5)
                .stroke(.white.opacity(0.22), lineWidth: 1)
        }
    }

    private var labels: some View {
        ZStack {
            Image("tiktok-logo")
                .resizable()
                .scaledToFit()
                .frame(width: 15, height: 15)
                .padding(.leading, 9)
                .padding(.top, 10)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            VStack(spacing: 10) {
                Image(systemName: "heart.fill")
                Image(systemName: "ellipsis.message.fill")
                Image(systemName: "arrowshape.turn.up.right.fill")
            }
            .font(.system(size: 14))
            .padding(.trailing, 7)
            .padding(.bottom, 26)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            Text(verbatim: CaptureDemoAccount.handle)
                .font(.system(size: 9.5, weight: .bold))
                .padding(.leading, 9)
                .padding(.bottom, 9)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.5), radius: 2)
    }
}

/// The system's share sheet, cut down to three icons; the app's own stands
/// between the two, drawn over it since it leaves the sheet.
private struct CaptureDemoShareSheet: View {
    var body: some View {
        HStack {
            icon("message.fill", [Color(red: 0.4, green: 0.88, blue: 0.44), Color(red: 0.18, green: 0.75, blue: 0.27)])
            Spacer()
            icon("envelope.fill", [Color(red: 0.36, green: 0.7, blue: 1), Color(red: 0.13, green: 0.45, blue: 0.93)])
        }
        .padding(.horizontal, 10)
        .frame(width: 132, height: 58)
        .background {
            // Flat, not glass: it moves over a scrolled page.
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(Color(red: 0.235, green: 0.235, blue: 0.26).opacity(0.94))
                .strokeBorder(.white.opacity(0.24), lineWidth: 0.5)
        }
    }

    private func icon(_ symbol: String, _ colors: [Color]) -> some View {
        RoundedRectangle(cornerRadius: 8, style: .continuous)
            .fill(LinearGradient(colors: colors, startPoint: .top, endPoint: .bottom))
            .frame(width: 31, height: 31)
            .overlay {
                Image(systemName: symbol)
                    .font(.system(size: 15))
                    .foregroundStyle(.white)
            }
    }
}

private struct CaptureDemoBook: View {
    var body: some View {
        Image("demo-book")
            .resizable()
            .scaledToFill()
            .frame(width: 124, height: 186)
            .clipShape(.rect(cornerRadius: 4))
            .background {
                RoundedRectangle(cornerRadius: 4)
                    .fill(.black.shadow(.drop(color: .black.opacity(0.45), radius: 13, y: 12)))
            }
    }
}

/// The account the book came from, across its foot as on a friend's poster.
private struct CaptureDemoAccount: View {
    static let handle = "@lecturesdelea"

    var body: some View {
        HStack(spacing: 6) {
            Image("demo-influencer")
                .resizable()
                .frame(width: 24, height: 24)
                .clipShape(.circle)
            Text(verbatim: Self.handle)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(.white)
                .fixedSize()
        }
        .padding(.leading, 3)
        .padding(.trailing, 11)
        .frame(height: 30)
        .background {
            Capsule()
                .fill(Color(red: 0.11, green: 0.11, blue: 0.125).opacity(0.88).shadow(.drop(color: .black.opacity(0.35), radius: 6, y: 4)))
                .strokeBorder(.white.opacity(0.3), lineWidth: 0.5)
        }
    }
}

#Preview("Plays three times") {
    @Previewable @State var playback = CaptureDemoPlayback()
    CaptureShareDemo(playback: playback)
        .padding(60)
}

#Preview("iPad") {
    @Previewable @State var playback = CaptureDemoPlayback()
    CaptureShareDemo(playback: playback, width: 200)
        .padding(60)
}
