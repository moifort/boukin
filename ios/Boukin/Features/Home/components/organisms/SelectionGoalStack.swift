import SwiftUI

/// How far a shelf just begun is from the month's selection, where the
/// selection's cover will stand: three blank covers, the front one carrying a
/// ring of a stroke per book asked and the count inside it.
///
/// Each time its page is shown the covers fan out, the strokes fill one after
/// the other while the count climbs, and a glint crosses the front cover; then
/// only the next book's stroke breathes. With Reduce Motion it is drawn at
/// once as it ends.
struct SelectionGoalStack: View {
    let held: Int
    let required: Int
    /// Whether the page it stands on is the one shown.
    var isShown = true

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isUnderLaunchCurtain) private var isUnderLaunchCurtain
    @State private var isFanned = false
    /// The strokes filled so far, while they fill.
    @State private var filled = 0
    /// The strokes are filled: a book added from then on fills its own.
    @State private var isSettled = false
    @State private var glintHasPassed = false

    private static let ringSize: CGFloat = 90
    private static let strokeWidth: CGFloat = 7
    /// The part of its share of the ring a stroke covers, its round ends
    /// taking the rest.
    private static let strokeShare = 0.565

    var body: some View {
        ZStack {
            BlankCover()
                .rotationEffect(.degrees(isFanned ? -7 : 0))
                .offset(x: isFanned ? -14 : 0, y: isFanned ? 4 : 0)
            BlankCover()
                .rotationEffect(.degrees(isFanned ? 6 : 0))
                .offset(x: isFanned ? 14 : 0, y: isFanned ? 6 : 0)
            BlankCover()
                // Under what moves, so it is drawn once.
                .shadow(color: .black.opacity(0.45), radius: 18, y: 12)
                .overlay { glint }
                .overlay { ring }
                .overlay { count }
        }
        .frame(width: 150, height: 206)
        .animation(reduceMotion ? nil : .spring(duration: 0.5, bounce: 0.3), value: held)
        .task(id: isSeen) { await play() }
        .onDisappear(perform: rewind)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("\(held) livres sur \(required)"))
    }

    private var isSeen: Bool { isShown && !isUnderLaunchCurtain }

    private var drawn: Int { isSettled ? held : filled }

    private var ring: some View {
        ZStack {
            ForEach(0..<required, id: \.self) { book in
                stroke(book, isFilled: true).opacity(0.22)
                stroke(book, isFilled: book < drawn)
            }
            if isSettled, !reduceMotion, held < required {
                stroke(held, isFilled: true)
                    .phaseAnimator([0, 0.5]) { stroke, opacity in
                        stroke.opacity(opacity)
                    } animation: { _ in .easeInOut(duration: 1.5) }
                    .id(held)
            }
        }
        // The first stroke starts at noon.
        .rotationEffect(.degrees(-90))
        .frame(width: Self.ringSize, height: Self.ringSize)
    }

    private func stroke(_ book: Int, isFilled: Bool) -> some View {
        let share = 1 / Double(max(required, 1))
        let start = (Double(book) + (1 - Self.strokeShare) / 2) * share
        return Circle()
            .trim(from: start, to: isFilled ? start + Self.strokeShare * share : start)
            .stroke(Color.primary, style: StrokeStyle(lineWidth: Self.strokeWidth, lineCap: .round))
    }

    private var count: some View {
        VStack(spacing: 0) {
            Text(drawn, format: .number)
                .font(.system(size: 36, weight: .bold, design: .rounded))
                .monospacedDigit()
                .contentTransition(.numericText(value: Double(drawn)))
            Text("sur \(required)")
                .font(.system(size: 14, weight: .semibold))
                .opacity(0.75)
        }
        .foregroundStyle(Color.primary)
    }

    /// A band of light, crossing the front cover once.
    private var glint: some View {
        LinearGradient(
            colors: [.white.opacity(0), .white.opacity(0.28), .white.opacity(0)],
            startPoint: .leading,
            endPoint: .trailing
        )
        .frame(width: 60, height: BlankCover.size.height * 1.4)
        .rotationEffect(.degrees(15))
        .offset(x: (glintHasPassed ? 1 : -1) * (BlankCover.size.width / 2 + 70))
        .frame(width: BlankCover.size.width, height: BlankCover.size.height)
        .clipShape(BlankCover.shape)
    }

    /// Plays the arrival, or puts the stack back for the next one once the
    /// page has left the screen.
    private func play() async {
        guard !reduceMotion else {
            isFanned = true
            isSettled = true
            return
        }
        do {
            guard isSeen else {
                // Out of sight first: a page half swiped keeps its ring.
                try await Task.sleep(for: .milliseconds(500))
                return rewind()
            }
            guard !isSettled else { return }
            rewind()
            try await Task.sleep(for: .milliseconds(250))
            withAnimation(.spring(duration: 0.6, bounce: 0.35)) { isFanned = true }
            for book in 0..<min(held, required) {
                try await Task.sleep(for: .milliseconds(90))
                withAnimation(.spring(duration: 0.4, bounce: 0.25)) { filled = book + 1 }
            }
            try await Task.sleep(for: .milliseconds(300))
            withAnimation(.spring(duration: 0.4, bounce: 0.25)) { isSettled = true }
            withAnimation(.easeInOut(duration: 0.9)) { glintHasPassed = true }
        } catch {
            // The page left or came back: the next task takes over.
        }
    }

    private func rewind() {
        guard !reduceMotion else { return }
        isFanned = false
        filled = 0
        isSettled = false
        glintHasPassed = false
    }
}

#Preview("Seven of ten") {
    SelectionGoalStack(held: 7, required: 10)
        .padding()
}

#Preview("The first book") {
    SelectionGoalStack(held: 1, required: 10)
        .padding()
}

#Preview("A book added") {
    @Previewable @State var held = 3
    VStack(spacing: 24) {
        SelectionGoalStack(held: held, required: 10)
        Button("Ajouter") { held = held % 9 + 1 }
    }
    .padding()
}
