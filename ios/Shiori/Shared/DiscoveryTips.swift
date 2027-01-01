import SwiftUI
import UserNotifications

/// What a first-time bubble shows the reader, on the button it points at:
/// never to one who already uses it, and spread over the days
/// (`DiscoveryTips`), so that each is read.
enum DiscoveryTip: String, CaseIterable, Sendable {
    /// The heart of an author's page.
    case author
    /// The heart of a narrator's page.
    case narrator
    /// The bell of a saga followed.
    case series
    /// "Écouter", on a title from Audible.
    case listen
    /// The menu under a cover of "Livres".
    case longPress
    /// The line of figures at the head of the home screen.
    case statistics
    /// The recording not out yet of a book the reader does not hold: "+ Ajouter".
    case awaitAudioToAdd
    /// The recording not out yet of a book they hold: the page's menu.
    case awaitAudio
    /// The edition in the app's language not out yet of a book they hold.
    case awaitTranslation
    /// "+ Ajouter" of a scanned book: its menu keeps it from friends.
    case hideScanned
    /// The lock of a book about to be imported.
    case hideImported
    /// The menu of a book's page, whoever holds it: « Signaler une erreur ».
    case reportError
    /// « Voir sur Audible », on a book the reader liked, who listens to some.
    case likedBookInAudio
    /// « Voir sur Amazon », on a recording they liked, who reads some.
    case likedAudioInPrint

    /// What "Compris" is remembered under: the two audio bubbles say one
    /// thing from two buttons, and one "Compris" settles both.
    var memory: String {
        switch self {
        case .awaitAudioToAdd: DiscoveryTip.awaitAudio.rawValue
        default: rawValue
        }
    }

    var symbol: String {
        switch self {
        case .author, .narrator: "heart"
        case .series: "bell"
        case .listen: "headphones"
        case .longPress: "hand.tap"
        case .statistics: "chart.bar"
        case .awaitAudioToAdd, .awaitAudio, .awaitTranslation: "binoculars"
        case .hideScanned, .hideImported: "lock"
        case .reportError: "exclamationmark.bubble"
        case .likedBookInAudio: "headphones"
        case .likedAudioInPrint: "book"
        }
    }

    var title: LocalizedStringResource {
        switch self {
        case .author: "Suivre cet auteur"
        case .narrator: "Suivre cette voix"
        case .series: "Série suivie"
        case .listen: "À écouter ici"
        case .longPress: "Un appui long"
        case .statistics: "Toutes les statistiques"
        case .awaitAudioToAdd, .awaitAudio: "Pas encore en audio ?"
        // The app's own language: the English catalogue says English.
        case .awaitTranslation: "Pas encore en français ?"
        case .hideScanned, .hideImported: "Ne pas partager"
        case .reportError: "Une erreur sur la fiche ?"
        case .likedBookInAudio: "Vous avez aimé le livre"
        case .likedAudioInPrint: "Vous avez aimé le livre audio"
        }
    }

    var message: LocalizedStringResource {
        switch self {
        case .author: "Un cœur, et ses prochains livres apparaissent dans Découvrir."
        case .narrator: "Un cœur, et ses prochains enregistrements apparaissent dans Découvrir."
        case .series: "Une alerte annonce la sortie du prochain tome. La cloche l'arrête."
        case .listen: "Ce livre s'écoute directement dans Boukin, et reprend là où il s'était arrêté sur Audible."
        case .longPress: "Sur une couverture, il permet de noter, d'aimer ou d'ouvrir la série."
        case .statistics: "Toucher ces chiffres ouvre les années de lecture et les genres."
        case .awaitAudioToAdd: "Ajouté aux envies en livre audio, il prévient le jour de sa sortie."
        case .awaitAudio: "Le menu guette l'édition audio et prévient le jour de sa sortie."
        case .awaitTranslation: "Le menu guette la traduction et prévient le jour de sa sortie."
        case .hideScanned: "Coché en tête du menu, il cache aux amis le livre ajouté."
        case .hideImported: "Un cadenas fermé cache le livre aux amis. Le menu les ferme tous."
        case .reportError: "Couverture, résumé, série… Signalée depuis le menu, elle sera résolue dans les 24 heures."
        case .likedBookInAudio: "Vous allez sûrement aimer le livre audio !"
        case .likedAudioInPrint: "Vous allez sûrement aimer le livre !"
        }
    }

    /// Whether what it shows ends in a notification: "Activer les alertes"
    /// then stands beside "Compris", while iOS was never asked.
    var endsInAnAlert: Bool {
        switch self {
        case .series, .awaitAudioToAdd, .awaitAudio, .awaitTranslation: true
        case .author, .narrator, .listen, .longPress, .statistics, .hideScanned, .hideImported, .reportError,
             .likedBookInAudio, .likedAudioInPrint: false
        }
    }

    /// Whether it waits for its day. An import is the only moment the lock of
    /// its books is of any use: that bubble alone comes at once.
    var waitsItsTurn: Bool { self != .hideImported }

    /// Whether its button sits in the navigation bar, which nothing scrolls.
    var isInBar: Bool {
        switch self {
        case .author, .narrator, .awaitAudio, .awaitTranslation, .reportError: true
        case .series, .listen, .longPress, .statistics, .awaitAudioToAdd, .hideScanned, .hideImported,
             .likedBookInAudio, .likedAudioInPrint: false
        }
    }
}

/// Which bubbles the reader understood, on this device, and the one bubble on
/// screen: a page beside another never shows a second.
///
/// Too many at once are all skipped, so they are spaced out: none on the first
/// day, then one a day in the whole app. One left without its "Compris" lets
/// the others pass and comes back a week later, three times in all.
@MainActor
@Observable
final class DiscoveryTips {
    static let shared = DiscoveryTips(
        defaults: .standard,
        isOn: isOfferedInThisLaunch,
        isPaced: true,
        mayAskForAlerts: { await PushRegistrar.shared.authorizationStatus() == .notDetermined },
        askForAlerts: { await PushRegistrar.shared.requestPermission() }
    )

    private static let key = "discovery-tips-understood"
    private static let sinceKey = "discovery-tips-since"
    private static let shownKey = "discovery-tips-shown"
    /// How many times one comes without its "Compris", and the days between two.
    private static let showings = 3, daysApart = 7

    private var understood: Set<String>
    /// The days each came, under what its "Compris" is remembered by.
    private var shown: [String: [Date]]
    /// The first day on this device.
    private let since: Date
    /// The page whose bubble is on screen.
    private(set) var holder: UUID?
    private let defaults: UserDefaults?
    private let isOn: Bool
    private let isPaced: Bool
    private let now: () -> Date
    /// A pause before a bubble comes: the page is read first.
    let delay: Duration
    let mayAskForAlerts: () async -> Bool
    let askForAlerts: () async -> Bool

    /// - Parameters:
    ///   - defaults: where "Compris" is kept; nil keeps it in memory.
    ///   - isPaced: spaced out over the days, and never for what the reader
    ///     uses. Off, for the captures and the previews: at each opening.
    init(
        defaults: UserDefaults?,
        isOn: Bool = true,
        isPaced: Bool = false,
        now: @escaping () -> Date = { .now },
        delay: Duration = .milliseconds(600),
        mayAskForAlerts: @escaping () async -> Bool = { false },
        askForAlerts: @escaping () async -> Bool = { true }
    ) {
        self.defaults = defaults
        self.isOn = isOn
        self.isPaced = isPaced
        self.now = now
        self.delay = delay
        self.mayAskForAlerts = mayAskForAlerts
        self.askForAlerts = askForAlerts
        understood = Set(defaults?.stringArray(forKey: Self.key) ?? [])
        shown = defaults?.dictionary(forKey: Self.shownKey) as? [String: [Date]] ?? [:]
        if let since = defaults?.object(forKey: Self.sinceKey) as? Date {
            self.since = since
        } else {
            since = now()
            if isOn, isPaced { defaults?.set(since, forKey: Self.sinceKey) }
        }
    }

    /// Whether a bubble may come now.
    func isWanted(_ tip: DiscoveryTip) -> Bool { isOn && !isUnderstood(tip) && isDue(tip) }

    /// "Compris" was pressed, or the reader did what it shows.
    func isUnderstood(_ tip: DiscoveryTip) -> Bool { understood.contains(tip.memory) }

    func understand(_ tip: DiscoveryTip) {
        guard isOn, !isUnderstood(tip) else { return }
        understood.insert(tip.memory)
        defaults?.set(understood.sorted(), forKey: Self.key)
    }

    /// The reader uses what a bubble shows: it has nothing left to say.
    func learn(fromUseOf tip: DiscoveryTip) {
        if isPaced { understand(tip) }
    }

    /// A bubble came: its day is taken, whatever becomes of it.
    func noteShown(_ tip: DiscoveryTip) {
        guard isPaced else { return }
        shown[tip.memory, default: []].append(now())
        defaults?.set(shown, forKey: Self.shownKey)
    }

    private func isDue(_ tip: DiscoveryTip) -> Bool {
        guard isPaced else { return true }
        let calendar = Calendar.current, today = calendar.startOfDay(for: now())
        let past = shown[tip.memory] ?? []
        guard past.count < Self.showings else { return false }
        if let last = past.last,
           let back = calendar.date(byAdding: .day, value: Self.daysApart, to: calendar.startOfDay(for: last)),
           today < back
        {
            return false
        }
        guard tip.waitsItsTurn else { return true }
        return !calendar.isDate(since, inSameDayAs: today)
            && !shown.values.joined().contains { calendar.isDate($0, inSameDayAs: today) }
    }

    /// Takes the screen for a page's bubble, or says another holds it.
    func take(for page: UUID) -> Bool {
        guard holder == nil || holder == page else { return false }
        holder = page
        return true
    }

    func release(_ page: UUID) {
        if holder == page { holder = nil }
    }

    /// Never over the App Store captures nor in an end-to-end run, which taps
    /// the very buttons a bubble would cover.
    private static var isOfferedInThisLaunch: Bool {
        #if DEBUG
        return !Showcase.isOn && !ClientIdentity.isTestRun
        #else
        return !ClientIdentity.isTestRun
        #endif
    }

    #if DEBUG
    /// The bubbles' own captures: there at once, iOS never asked, nothing kept.
    static let captured = DiscoveryTips(defaults: nil, delay: .zero, mayAskForAlerts: { true })
    /// The same with the alerts allowed already.
    static let capturedAllowed = DiscoveryTips(defaults: nil, delay: .zero)
    /// For a bubble under the fold: those of the page's head understood, or
    /// one of them would come first.
    static let capturedUnderTheFold: DiscoveryTips = {
        let tips = DiscoveryTips(defaults: nil, delay: .zero)
        tips.understand(.listen)
        tips.understand(.reportError)
        return tips
    }()
    #endif
}

/// Where the buttons a page's bubbles point at are, written by the buttons
/// themselves and read by the bubble alone: a scroll moves the bubble without
/// drawing the page again.
@MainActor
@Observable
final class DiscoveryTipAnchor {
    /// The bubbles that still look for their button: the others cost nothing.
    var watched: Set<DiscoveryTip> = []
    /// Those whose button is on the page.
    private(set) var present: Set<DiscoveryTip> = []
    /// On screen, in the window's coordinates.
    private(set) var frames: [DiscoveryTip: CGRect] = [:]
    /// The bubble whose words stopped being true: it leaves.
    private(set) var withdrawn: DiscoveryTip?
    /// Bumped as a bubble went back into its button, which answers.
    var answered = 0
    /// Where the page is, to reach the bar over it.
    @ObservationIgnored let page = TipProbe()

    func place(_ tip: DiscoveryTip, at frame: CGRect?) {
        if frames[tip] != frame { frames[tip] = frame }
        // True again: it may be withdrawn again.
        if withdrawn == tip, frame != nil { withdrawn = nil }
        if let frame, !frame.isEmpty {
            if !present.contains(tip) { present.insert(tip) }
        } else if present.contains(tip) {
            present.remove(tip)
        }
    }

    /// Keeps where the button is: the bubble goes back into it.
    func withdraw(_ tip: DiscoveryTip) {
        present.remove(tip)
        withdrawn = tip
    }
}

extension EnvironmentValues {
    /// The bubbles understood; nil stands for `DiscoveryTips.shared`.
    @Entry var discoveryTips: DiscoveryTips?
    /// The page's anchor, which its buttons write to. Nil where no screen
    /// shows bubbles: a button marked then does nothing.
    @Entry var discoveryTipAnchor: DiscoveryTipAnchor?
}

extension View {
    /// Marks the button a bubble points at. Empty, the button is left alone:
    /// what the bubble says is not true of it.
    /// - Parameter barButton: every title a plain button of the navigation bar
    ///   takes, its state's included. UIKit draws such a button itself, and
    ///   its title is all it keeps of SwiftUI's: an accessibility identifier
    ///   is there only while something drives the app, never on a reader's phone.
    func discoveryTipTarget(_ tips: [DiscoveryTip], barButton: [LocalizedStringResource] = []) -> some View {
        modifier(DiscoveryTipTarget(tips: tips, barButton: barButton))
    }
}

extension View {
    /// Says from a page whether the reader already uses what a bubble shows: an
    /// author followed, a book kept from friends. The bubble then never comes,
    /// on this page nor on another, whether or not this one shows bubbles.
    func discoveryTipUsed(_ tip: DiscoveryTip, when isUsed: Bool) -> some View {
        modifier(DiscoveryTipUse(tip: tip, isUsed: isUsed))
    }
}

private struct DiscoveryTipUse: ViewModifier {
    let tip: DiscoveryTip
    let isUsed: Bool

    @Environment(\.discoveryTips) private var given

    func body(content: Content) -> some View {
        content.onChange(of: isUsed, initial: true) { _, isUsed in
            if isUsed { (given ?? .shared).learn(fromUseOf: tip) }
        }
    }
}

private struct DiscoveryTipTarget: ViewModifier {
    let tips: [DiscoveryTip]
    let barButton: [LocalizedStringResource]

    @Environment(\.discoveryTipAnchor) private var anchor
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var scale: CGFloat = 1
    /// Where the button last was, said again when the page comes back.
    @State private var frame: CGRect?
    /// Where a menu of the bar is, asked of UIKit.
    @State private var probe = TipProbe()

    private var isInBar: Bool { tips.contains(where: \.isInBar) }

    /// Followed only while a bubble looks for it.
    private var isWatched: Bool {
        guard let anchor else { return false }
        return tips.contains { anchor.watched.contains($0) }
    }

    func body(content: Content) -> some View {
        let isWatched = isWatched
        let isInBar = isInBar
        content
            .background { if isInBar, barButton.isEmpty { TipProbeView(probe: probe) } }
            .scaleEffect(scale)
            .onGeometryChange(for: CGRect?.self) { proxy in
                isWatched && !isInBar ? proxy.frame(in: .global) : nil
            } action: { frame in
                if !isInBar { place(at: frame) }
            }
            .task(id: isWatched && isInBar) {
                if isWatched, isInBar { await followInBar() }
            }
            .onAppear { for tip in tips { anchor?.place(tip, at: frame) } }
            // What the bubble says stopped being true: a book awaited, a saga
            // no longer followed.
            .onChange(of: tips) { old, new in
                for tip in old where !new.contains(tip) { anchor?.withdraw(tip) }
                for tip in new { anchor?.place(tip, at: frame) }
            }
            // Unless another button already took the place: a page that changes
            // its layout draws the new one before it lets the old one go.
            .onDisappear {
                for tip in tips where anchor?.frames[tip] == frame { anchor?.place(tip, at: nil) }
            }
            .onChange(of: anchor?.answered) { _, _ in
                if isWatched, !reduceMotion { bounce() }
            }
    }

    private func place(at frame: CGRect?) {
        self.frame = frame
        for tip in tips { anchor?.place(tip, at: frame) }
    }

    /// The bar lays its buttons out itself, after SwiftUI: a menu reads its
    /// place late, and a plain button is not the one SwiftUI drew, but a bar
    /// button of UIKit's made from it. Its place is asked of the bar while a
    /// bubble needs it, and believed once it reads the same twice.
    private func followInBar() async {
        var last: CGRect?
        while !Task.isCancelled {
            let read = barButton.isEmpty ? probe.frame : inBar?.frame
            if let read, read == last, read != frame { place(at: read) }
            last = read
            try? await Task.sleep(for: .milliseconds(100))
        }
    }

    /// The plain button as the bar draws it.
    private var inBar: TipProbe.BarButton? {
        anchor?.page.barButton(titled: barButton.map { String(localized: $0) })
    }

    private func bounce() {
        // What SwiftUI scales is not what the bar draws.
        if !barButton.isEmpty {
            inBar?.view?.layer.add(Self.beat, forKey: "discovery-tip")
            return
        }
        // A cover or a capsule swells less than an icon.
        withAnimation(.easeOut(duration: 0.14)) { scale = (frame?.width ?? 0) > 60 ? 1.05 : 1.2 } completion: {
            withAnimation(.bouncy(duration: 0.34, extraBounce: 0.2)) { scale = 1 }
        }
    }

    private static var beat: CAAnimation {
        let beat = CAKeyframeAnimation(keyPath: "transform.scale")
        beat.values = [1, 1.2, 0.95, 1.03, 1]
        beat.keyTimes = [0, 0.29, 0.6, 0.8, 1]
        beat.timingFunctions = Array(repeating: CAMediaTimingFunction(name: .easeInEaseOut), count: 4)
        beat.duration = 0.48
        return beat
    }
}

/// Where a view really is, asked of UIKit.
@MainActor
final class TipProbe {
    weak var view: UIView?

    /// A plain button of the bar: where it is, in the window's coordinates,
    /// and what draws it.
    struct BarButton {
        let frame: CGRect
        let view: UIView?
    }

    /// In the window's coordinates, as SwiftUI's global space. Nil before the
    /// view is laid out in one.
    var frame: CGRect? {
        guard let view, view.window != nil, !view.bounds.isEmpty else { return nil }
        return view.convert(view.bounds, to: nil)
    }

    /// The button of one of these titles in the bar of the page the view is
    /// on. Nil when the bar draws none: the bubble then never comes.
    func barButton(titled titles: [String]) -> BarButton? {
        var responder: UIResponder? = view
        while let current = responder {
            if let page = current as? UIViewController, let bar = page.navigationController?.navigationBar {
                let items = page.navigationItem.trailingItemGroups.flatMap(\.barButtonItems)
                guard bar.window != nil,
                      let item = items.first(where: { $0.title.map(titles.contains) ?? false }),
                      let frame = item.frame(in: bar), !frame.isEmpty
                else { return nil }
                return BarButton(
                    frame: bar.convert(frame, to: nil),
                    view: bar.hitTest(CGPoint(x: frame.midX, y: frame.midY), with: nil)
                )
            }
            responder = current.next
        }
        return nil
    }
}

/// A clear view that a probe asks.
struct TipProbeView: UIViewRepresentable {
    let probe: TipProbe

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        probe.view = view
        return view
    }

    func updateUIView(_ view: UIView, context: Context) { probe.view = view }
}
