import SwiftUI

/// « Signaler une erreur »: what is wrong with a book's page, one choice, and
/// for « Autre » what, in a field that opens under it. The nightly data
/// catch-up reads it; the confirmation says when the page is set right, then
/// steps aside on its own, as « Nous écrire » does.
struct DataReportSheet: View {
    /// Sends the report; throws when it did not go.
    let onSend: (DataProblem, String?) async throws -> Void

    @Environment(\.dismiss) private var dismiss

    @State private var problem: DataProblem?
    @State private var note: String
    @State private var isSending = false
    @State private var sent: Bool
    @State private var failure: String?
    @FocusState private var writesNote: Bool
    /// The sheet's height as drawn: shorter while the keyboard of « Autre »
    /// is up, which turns it edge to edge above the keys.
    @State private var drawnHeight: CGFloat?
    /// Its height with no keyboard, the detent less the floating sheet's inset.
    @State private var restingHeight: CGFloat?
    /// Once sent, the detent that keeps the sheet the height the form had, so
    /// the keyboard leaving does not resize it under the confirmation.
    @State private var keptDetent: CGFloat?

    /// - Parameters:
    ///   - shownProblem, shownNote, shownSent: a state drawn at once, for the
    ///     showcase and the previews.
    init(
        shownProblem: DataProblem? = nil,
        shownNote: String = "",
        shownSent: Bool = false,
        onSend: @escaping (DataProblem, String?) async throws -> Void
    ) {
        self.onSend = onSend
        _problem = State(initialValue: shownProblem)
        _note = State(initialValue: shownNote)
        _sent = State(initialValue: shownSent)
    }

    /// The height the board draws it at: the choices and the note, no more.
    static let height: CGFloat = 540

    var body: some View {
        NavigationStack {
            ZStack {
                if sent {
                    confirmation
                        .transition(.scale(scale: 0.8).combined(with: .opacity))
                } else {
                    form
                        .transition(.opacity)
                }
            }
            .animation(.smooth(duration: 0.3), value: sent)
            .sensoryFeedback(.success, trigger: sent)
            .navigationTitle("Signaler une erreur")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: sent ? "Terminé" : "Annuler", systemImage: "xmark", role: .cancel) {
                        dismiss()
                    }
                }
                if !sent {
                    ToolbarItem(placement: .confirmingAction) {
                        ToolbarIconButton(title: "Envoyer", systemImage: "paperplane.fill") {
                            Task { await send() }
                        }
                        .disabled(!canSend || isSending)
                        .accessibilityIdentifier("data-report-send")
                    }
                }
            }
            .task(id: sent) {
                guard sent else { return }
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled else { return }
                dismiss()
            }
            .alert(
                "Envoi impossible",
                isPresented: .init(get: { failure != nil }, set: { if !$0 { failure = nil } })
            ) {
                Button("OK", role: .cancel) { failure = nil }
            } message: {
                Text(failure ?? "")
            }
        }
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { height in
            drawnHeight = height
            if !writesNote { restingHeight = height }
        }
        .presentationDetents([.height(keptDetent ?? Self.height)])
        .groupedSheet()
    }

    private var form: some View {
        ScrollViewReader { scroller in
        Form {
            Section {
                ForEach(DataProblem.allCases) { choice in
                    Button {
                        withAnimation(.smooth) { problem = choice }
                        writesNote = choice == .other
                    } label: {
                        HStack {
                            Text(choice.label)
                                .foregroundStyle(.primary)
                            Spacer()
                            if problem == choice {
                                Image(systemName: "checkmark")
                                    .fontWeight(.semibold)
                                    .foregroundStyle(.primary)
                                    .transition(.scale.combined(with: .opacity))
                            }
                        }
                        .contentShape(.rect)
                    }
                    .accessibilityAddTraits(problem == choice ? .isSelected : [])
                    .accessibilityIdentifier("data-report-\(choice.rawValue)")
                }
                // Glued to « Autre », in the same block, down to its foot.
                if problem == .other {
                    TextField("Dites-nous ce qui ne va pas", text: $note, axis: .vertical)
                        .lineLimit(3...)
                        .focused($writesNote)
                        .listRowBackground(Color(.tertiarySystemFill))
                        .transition(.opacity.combined(with: .move(edge: .top)))
                        .accessibilityIdentifier("data-report-note")
                        .id(Self.noteRow)
                }
            }
        }
        // The choices right under the bar, as the board draws them.
        .contentMargins(.top, 8, for: .scrollContent)
        // Room under the field so it clears the sheet's rounded foot.
        .contentMargins(.bottom, 16, for: .scrollContent)
        .scrollBounceBehavior(.basedOnSize)
        // The keyboard squeezes the sheet: bring the whole field above it.
        .task(id: writesNote) {
            guard writesNote else { return }
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            withAnimation(.smooth) { scroller.scrollTo(Self.noteRow, anchor: .bottom) }
        }
        // Typing scrolls to the caret alone, after the change: keep the whole
        // field in view once it has.
        .task(id: note) {
            guard writesNote else { return }
            try? await Task.sleep(for: .milliseconds(150))
            guard !Task.isCancelled else { return }
            withAnimation(.smooth) { scroller.scrollTo(Self.noteRow, anchor: .bottom) }
        }
        }
    }

    private static let noteRow = "note"

    /// Centred confirmation that replaces the form once the report went.
    private var confirmation: some View {
        VStack(spacing: 16) {
            Image(systemName: "checkmark.circle.fill")
                .font(.system(size: 76))
                .foregroundStyle(.green)
                .symbolEffect(.bounce, options: .nonRepeating, value: sent)

            Text("Signalement envoyé")
                .font(.title3.weight(.semibold))

            Text("Merci, la fiche sera vérifiée et corrigée sous 24 heures.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding(.horizontal, 40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var trimmedNote: String? {
        let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    /// A choice, and for « Autre » what it is.
    private var canSend: Bool {
        guard let problem else { return false }
        return problem != .other || trimmedNote != nil
    }

    private func send() async {
        guard let problem, canSend else { return }
        isSending = true
        defer { isSending = false }
        do {
            try await onSend(problem, problem == .other ? trimmedNote : nil)
            if writesNote {
                if let drawnHeight, let restingHeight {
                    keptDetent = Self.height - (restingHeight - drawnHeight)
                }
                // The sheet turns back from edge to edge as the keys leave:
                // the confirmation comes once it has settled, not mid-morph.
                writesNote = false
                try? await Task.sleep(for: .milliseconds(400))
            }
            sent = true
        } catch {
            guard !isCancellation(error) else { return }
            failure = reportError(error)
        }
    }
}

#Preview("Choix") {
    Color.clear
        .sheet(isPresented: .constant(true)) {
            DataReportSheet { _, _ in }
        }
}

#Preview("Autre") {
    Color.clear
        .sheet(isPresented: .constant(true)) {
            DataReportSheet(shownProblem: .other) { _, _ in }
        }
}

#Preview("Envoyé") {
    Color.clear
        .sheet(isPresented: .constant(true)) {
            DataReportSheet(shownSent: true) { _, _ in }
        }
}
