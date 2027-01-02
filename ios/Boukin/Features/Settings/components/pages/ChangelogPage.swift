import SwiftUI

/// What each version changed, the newest version first, and a pending
/// section on top when one is being written. Laid out as a rendered markdown
/// document: a heading per version, its notes as a tight bulleted list.
struct ChangelogPage: View {
    let entries: [ChangelogEntry]
    let isLoading: Bool
    let errorMessage: String?
    let onRefresh: () async -> Void

    var body: some View {
        Group {
            if isLoading && entries.isEmpty {
                ProgressView()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let errorMessage, entries.isEmpty {
                EmptyState.failure("Notes de version indisponibles", message: errorMessage) {
                    await onRefresh()
                }
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 28) {
                        ForEach(entries) { entry in
                            ChangelogVersion(entry: entry)
                        }
                    }
                    .padding(.horizontal, 20)
                    .padding(.top, 8)
                    .padding(.bottom, 40)
                }
                .refreshable { await onRefresh() }
                .transition(.opacity)
            }
        }
        .animation(.smooth, value: entries.isEmpty)
        .navigationTitle("Nouveautés")
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// One version: its number and date on one line, then its notes.
private struct ChangelogVersion: View {
    let entry: ChangelogEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(entry.version)
                    .font(.title3.weight(.semibold))
                Group {
                    if let date = entry.date {
                        Text(date.formatted(date: .abbreviated, time: .omitted))
                    } else {
                        Text("À venir")
                    }
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 5) {
                ForEach(Array(entry.notes.enumerated()), id: \.offset) { _, note in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(verbatim: "•")
                            .foregroundStyle(.secondary)
                            .accessibilityHidden(true)
                        Text(Self.rendered(note))
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .font(.subheadline)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// A note's inline markdown (bold, italics, links) rendered; plain text
    /// when it does not parse.
    private static func rendered(_ note: String) -> AttributedString {
        (try? AttributedString(
            markdown: note,
            options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)
        )) ?? AttributedString(note)
    }
}

#Preview {
    NavigationStack {
        ChangelogPage(entries: ChangelogEntry.previews, isLoading: false, errorMessage: nil) {}
    }
}
