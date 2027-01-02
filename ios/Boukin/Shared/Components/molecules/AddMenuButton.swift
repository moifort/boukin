import SwiftUI

/// What the "+ Ajouter" of a book the reader does not hold made of it, said
/// in its place by a glass capsule: one action at a time — on the pile, read
/// already, on the wish list, an edition awaited — or the book held already.
enum TakenState: Equatable, Sendable {
    case toRead(isAudio: Bool)
    case read(isAudio: Bool)
    case wished
    case awaited(ReleaseFormat)
    /// Known already, with no book of it kept.
    case known(WayKnown)
    /// In the library already, in any format: nothing left to take.
    case owned

    var title: LocalizedStringKey {
        switch self {
        case let .toRead(isAudio): isAudio ? "À écouter" : "À lire"
        case let .read(isAudio): isAudio ? "Écouté" : "Lu"
        case .wished: "Envie"
        case let .awaited(format): format == .audiobook ? "Audio" : "Traduction"
        case let .known(how):
            switch how {
            case .read: "Lu"
            case .listened: "Écouté"
            case .watched: "Vu"
            }
        case .owned: "Ajouté"
        }
    }

    /// The icon of the menu's entry that was chosen.
    var symbol: String {
        switch self {
        case let .toRead(isAudio): isAudio ? "headphones" : "bookmark.fill"
        case .known(.watched): "tv"
        case .read, .owned, .known: "checkmark"
        case .wished: "bookmark"
        case let .awaited(format): format.awaitedSymbol
        }
    }

    /// What the capsule's icon does as it appears: the bookmark slips into
    /// the book, the check hops, the binoculars sweep the horizon.
    var gesture: IconGesture {
        switch self {
        case .toRead, .wished: .slip
        case .read, .owned, .known: .hop
        case .awaited: .sweep
        }
    }

    /// Asked before the choice is taken back, in a dialog hung on the
    /// capsule: what the tap will undo.
    var undoQuestion: LocalizedStringKey {
        switch self {
        case .wished: "Retirer de la liste d'envies ?"
        case let .toRead(isAudio): isAudio ? "Retirer de la pile à écouter ?" : "Retirer de la pile à lire ?"
        case let .read(isAudio): isAudio ? "Retirer des livres écoutés ?" : "Retirer des livres lus ?"
        case let .awaited(format):
            format == .audiobook ? "Ne plus guetter l'audio ?" : "Ne plus guetter la traduction ?"
        case let .known(how):
            switch how {
            case .read: "Retirer des livres lus ?"
            case .listened: "Retirer des livres écoutés ?"
            case .watched: "Retirer des histoires vues ?"
            }
        case .owned: ""
        }
    }

    /// What else taking it back does, under the question: a story known only
    /// left the lists.
    var undoConsequence: LocalizedStringKey? {
        if case .known = self { "Le livre pourra être proposé à nouveau." } else { nil }
    }

    /// The dialog's red button, as short as it can be.
    var undoAction: LocalizedStringKey {
        switch self {
        case .awaited: "Ne plus guetter"
        default: "Retirer"
        }
    }

    /// Said by VoiceOver.
    var accessibilityTitle: String {
        switch self {
        case let .toRead(isAudio): isAudio ? String(localized: "À écouter") : String(localized: "À lire")
        case let .read(isAudio): isAudio ? String(localized: "Écouté") : String(localized: "Lu")
        case .wished: String(localized: "Dans vos envies")
        case let .awaited(format):
            format == .audiobook ? String(localized: "Audio guetté") : String(localized: "Traduction guettée")
        case let .known(how):
            switch how {
            case .read: String(localized: "Lu")
            case .listened: String(localized: "Écouté")
            case .watched: String(localized: "Vu")
            }
        case .owned: String(localized: "Déjà dans votre bibliothèque")
        }
    }
}

/// "+ Ajouter", the one button of a book the reader does not hold, wherever
/// it may be taken: Actualité's large cards, the home's hero, and the pages
/// of a suggestion, a prize's winner, a friend's book, an edition awaited and
/// a volume announced once out. White, it opens the menu of everything the
/// book can become — on the pile or read, in print or as a recording, on the
/// wish list, an edition awaited — and the reader picks one thing.
///
/// Once the choice went through, the button turns to glass and says what was
/// done, with the icon of the entry chosen: "Envie", "À lire", "À écouter",
/// "Lu", "Écouté", "Vu", "Traduction", "Audio". A second tap asks first, in a
/// dialog hung on the capsule ("Retirer de la liste d'envies ?"), then undoes
/// it and gives "+ Ajouter" back. A book held already says "Ajouté" with a check.
/// Nothing counts down: a book taken from the home's hero or a large card
/// keeps its place, saying so, until the reader leaves the screen.
///
/// Turned down (the closed eye beside it), the button greys but stays live:
/// a tap says the book interests the reader after all, and takes the refusal
/// back rather than opening the menu. Nothing it sends needs an answer: the
/// caller says the choice at once and sends it behind, without a ring;
/// refused, the button goes back and shakes. No GlassEffectContainer around it: a
/// menu opened from inside one loses a moving tap on a row over a
/// neighbouring button.
struct AddMenuButton<MenuItems: View>: View {
    enum Size {
        /// A large card's foot: 28 pt, as the "En cours" card's small buttons.
        case card
        /// A book page's hero: 50 pt, beside its other round buttons.
        case page
    }

    var size: Size = .card
    /// Round on glass, the "+" alone: beside a store's white button, which
    /// keeps the white, or on the home's hero beside "Découvrir". Its
    /// capsule keeps its words once a choice was made.
    var isRound = false
    /// "+ Ajouter" in words on glass rather than white: beside a white call
    /// to action it does not lead, as on the home's hero beside "Découvrir".
    var isGlass = false
    /// Once a choice was made, its icon alone on a round glass button, its
    /// words left to VoiceOver: where the row has no room to say them.
    var saysDoneByIcon = false
    /// What the reader made of the book; nil while nothing was chosen.
    var done: TakenState? = nil
    /// Greyed out and inert: the book cannot be taken from here.
    var isDisabled = false
    /// Bumped by the caller when the server refused a choice: it shakes.
    var refusals = 0
    /// A tap on the capsule: the choice taken back. Nil leaves it inert (a
    /// book held already).
    var onUndo: (() -> Void)? = nil
    @ViewBuilder let menu: () -> MenuItems

    /// Bumped as a choice is said: its icon plays its gesture then.
    @State private var capsuleShown = 0
    /// The capsule was tapped: its dialog asks before undoing.
    @State private var confirmsUndo = false

    /// One button throughout, whatever it says: the menu's own, its label
    /// morphing in place — the "+" turns into the chosen entry's icon, the
    /// words slide in, the white fill melts into glass and the circle
    /// stretches into a capsule. Two buttons swapped (a Menu for a Button)
    /// would cross over: glass does not fade, so the "+" stayed drawn over
    /// the capsule until it vanished in one frame. Once a choice is made, a
    /// clear button laid over the menu takes the tap.
    var body: some View {
        Menu { menu() } label: { label }
            .menuStyle(.button)
            .buttonStyle(style)
            .disabled(isDisabled)
            .allowsHitTesting(done == nil)
            .accessibilityHidden(done != nil)
            .accessibilityLabel("Ajouter")
            .accessibilityIdentifier("add-menu")
            .asksHowKnown()
            .overlay { tapOverlay }
            .opacity(isDisabled ? 0.45 : 1)
            .animation(.bouncy(duration: 0.4), value: done)
            .refusalShake(trigger: refusals)
            .sensoryFeedback(trigger: done) { _, done in
                done != nil ? .success : .impact(weight: .light)
            }
            .onChange(of: done) { _, done in
                if done != nil { capsuleShown += 1 }
            }
    }

    private var height: CGFloat { size == .card ? 28 : 50 }
    private var font: Font { size == .card ? .caption.weight(.semibold) : .headline }
    private var iconFont: Font { size == .card ? .caption.weight(.semibold) : .title3.weight(.medium) }
    private var padding: CGFloat { size == .card ? 10 : 20 }

    /// Round while it says nothing but its icon: the "+" beside a store, or
    /// a choice said by its icon alone.
    private var isIconOnly: Bool { done == nil ? isRound : saysDoneByIcon }

    /// A capsule drawn by the label itself (a circle is a capsule as wide as
    /// it is high), so the shape stretches rather than being swapped.
    private var style: ActionButtonStyle {
        let isWhite = done == nil && !isRound && !isGlass
        return ActionButtonStyle(
            fill: isWhite ? .white : .glass,
            shape: .capsule,
            isBare: true,
            isRaised: isWhite && size == .page
        )
    }

    private var label: some View {
        HStack(spacing: isIconOnly ? 0 : (size == .card ? 5 : 8)) {
            Image(systemName: done?.symbol ?? "plus")
                .font(isIconOnly ? iconFont : font)
                .contentTransition(.symbolEffect(.replace))
                .iconGesture(done?.gesture ?? .hop, trigger: capsuleShown)
            if !isIconOnly {
                Text(done?.title ?? "Ajouter")
                    .font(font)
                    .contentTransition(.interpolate)
                    .transition(.opacity.combined(with: .scale(scale: 0.8, anchor: .leading)))
            }
        }
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, isIconOnly ? 0 : padding)
        .frame(minWidth: height, minHeight: height)
    }

    /// Takes the tap once the menu has nothing to offer: a choice to take
    /// back.
    @ViewBuilder private var tapOverlay: some View {
        if let done {
            Button { confirmsUndo = true } label: { Color.clear.contentShape(.capsule) }
                .buttonStyle(.plain)
                .allowsHitTesting(onUndo != nil)
                .accessibilityLabel(Text(done.accessibilityTitle))
                .accessibilityHint(onUndo == nil ? "" : String(localized: "Annule ce choix"))
                .accessibilityIdentifier("add-taken")
                // Attached to the button, as "Supprimer" asks: the dialog rises
                // from the button that asked, and nothing changes until confirmed.
                .confirmationDialog(
                    done.undoQuestion, isPresented: $confirmsUndo, titleVisibility: .visible
                ) {
                    Button(done.undoAction, role: .destructive) { onUndo?() }
                        .accessibilityIdentifier("add-taken-confirm")
                    Button("Annuler", role: .cancel) {}
                } message: {
                    if let consequence = done.undoConsequence { Text(consequence) }
                }
        }
    }
}

extension AnyTransition {
    /// "+ Ajouter" leaving a row whose eye widens into « Masqué », and the eye
    /// leaving one whose "+ Ajouter" says a choice.
    static var addMenuLeaving: AnyTransition { .scale(scale: 0.6, anchor: .leading).combined(with: .opacity) }
}

/// The barred eye beside "+ Ajouter": one tap turns the book down, its cover
/// going black and white, and the eye fills white; a second tap takes the
/// refusal back. Glass while the book is offered.
struct NotInterestedToggle: View {
    let isOn: Bool
    var size: AddMenuButton<EmptyView>.Size = .card
    /// Not taken back in time: what leaves with the book.
    let hiding: ActionToggle.Hiding
    let onToggle: (Bool) async -> Void

    var body: some View {
        ActionToggle(
            isOn: isOn,
            symbol: "eye.slash",
            turnOnLabel: "Pas intéressé",
            turnOffLabel: "Ça m'intéresse finalement",
            size: size == .card ? 28 : 50,
            gesture: .blink,
            hiding: hiding,
            onToggle: onToggle
        )
        .accessibilityIdentifier("discovery-dismiss")
    }
}

#Preview {
    VStack(alignment: .leading, spacing: 20) {
        AddMenuButton { Button("À lire") {} }
        AddMenuButton(done: .wished, onUndo: {}) { Button("À lire") {} }
        AddMenuButton(size: .page) { Button("À lire") {} }
        AddMenuButton(size: .page, done: .toRead(isAudio: true), onUndo: {}) { Button("À lire") {} }
        AddMenuButton(size: .page, done: .awaited(.book), onUndo: {}) { Button("À lire") {} }
        AddMenuButton(size: .page, isGlass: true) { Button("À lire") {} }
        AddMenuButton(size: .page, saysDoneByIcon: true, done: .wished, onUndo: {}) { Button("À lire") {} }
        AddMenuButton(size: .page, done: .known(.watched), onUndo: {}) { Button("À lire") {} }
        AddMenuButton(done: .owned) { EmptyView() }
    }
    .padding()
    .background(.black)
}

extension Duration {
    /// How long an add menu takes to fold back into its button: the choice is
    /// said then, the button morphing as the menu lands, neither under the
    /// folding menu (unseen) nor after a pause (the "+" lingering).
    static let addMenuFold: Duration = .milliseconds(320)
}
