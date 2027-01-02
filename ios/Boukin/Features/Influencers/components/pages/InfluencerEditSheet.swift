import SwiftUI

/// Correcting what the web says of an account, laid out as a person's form:
/// the two sentences on them, then their handle on each network, each under
/// the network's mark. Written into the shared catalogue, so every reader sees
/// the correction, and never written over by a later lookup.
///
/// The form edits text as the reader sees it and works out the difference only
/// on save: a biography left alone is never sent, one emptied is cleared, and
/// the handles are sent whole once one of them changed.
struct InfluencerEditSheet: View {
    let biography: String?
    let accounts: [InfluencerAccount]
    /// Answers nil once saved, or the message to show when the save failed.
    let onSave: (InfluencerCorrection) async -> String?
    @Environment(\.dismiss) private var dismiss

    @State private var text: String
    @State private var handles: [SocialPlatform: String]
    @State private var isSaving = false
    @State private var errorMessage: String?

    /// The networks a handle builds an address on, in the order the page's
    /// buttons take.
    static let networks: [SocialPlatform] = [.tiktok, .instagram, .youtube, .x, .threads, .bluesky, .facebook]

    init(biography: String?, accounts: [InfluencerAccount], onSave: @escaping (InfluencerCorrection) async -> String?) {
        self.biography = biography
        self.accounts = accounts
        self.onSave = onSave
        _text = State(initialValue: biography ?? "")
        _handles = State(initialValue: Dictionary(
            accounts.map { ($0.platform, $0.handle) },
            uniquingKeysWith: { first, _ in first }
        ))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Biographie") {
                    TextField("Biographie", text: $text, axis: .vertical)
                        .lineLimit(3...8)
                        .accessibilityIdentifier("influencer-edit-biography")
                }
                Section {
                    ForEach(Self.networks, id: \.self) { platform in
                        if let name = platform.name, let logo = platform.logo {
                            LabeledField(title: LocalizedStringKey(stringLiteral: name), image: logo) {
                                TextField("@pseudo", text: handle(of: platform))
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .accessibilityIdentifier("influencer-edit-\(platform.rawValue)")
                            }
                        }
                    }
                } header: {
                    Text("Comptes")
                } footer: {
                    if biographyProblem {
                        Text("La biographie compte au plus 400 caractères.").foregroundStyle(.red)
                    }
                }
            }
            .navigationTitle("Modifier")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    ToolbarIconButton(title: "Annuler", systemImage: "xmark", role: .cancel) { dismiss() }
                }
                ToolbarItem(placement: .confirmingAction) {
                    AsyncToolbarButton(title: "Enregistrer", systemImage: "checkmark") { await save() }
                        .disabled(biographyProblem || correction.isEmpty)
                        .accessibilityIdentifier("influencer-edit-save")
                }
            }
            // Nothing greys while it saves: the confirm button works, the
            // fields wait.
            .allowsHitTesting(!isSaving)
            .alert(
                "Impossible d'enregistrer",
                isPresented: .init(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })
            ) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(errorMessage ?? "")
            }
        }
        .interactiveDismissDisabled(!correction.isEmpty)
        .fittedSheet()
    }

    private func handle(of platform: SocialPlatform) -> Binding<String> {
        Binding(get: { handles[platform] ?? "" }, set: { handles[platform] = $0 })
    }

    /// The server's bound, said in the form rather than after a round trip.
    private var biographyProblem: Bool { trimmed(text).count > 400 }

    /// The handles typed, one per network, in the page's order: a handle
    /// emptied drops its network.
    private var typedAccounts: [InfluencerAccount] {
        Self.networks.compactMap { platform in
            let handle = trimmed(handles[platform] ?? "")
            return handle.isEmpty ? nil : InfluencerAccount(platform: platform, handle: handle)
        }
    }

    private var correction: InfluencerCorrection {
        var correction = InfluencerCorrection()
        let typed = trimmed(text).isEmpty ? nil : trimmed(text)
        if typed != biography { correction.biography = typed.map { .set($0) } ?? .clear }
        let known = accounts.filter { Self.networks.contains($0.platform) }
        if Set(typedAccounts) != Set(known) { correction.accounts = typedAccounts }
        return correction
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        if let failure = await onSave(correction) {
            errorMessage = failure
        } else {
            dismiss()
        }
    }

    private func trimmed(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

#if DEBUG
#Preview {
    InfluencerEditSheet(biography: InfluencerPage.preview.biography, accounts: InfluencerPage.preview.accounts) { _ in nil }
}
#endif
