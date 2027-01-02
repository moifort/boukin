import SwiftUI

/// Faces to tap instead of typing a name. Whoever is named wears the ring « Partager avec
/// un ami » draws around its picks, the others fade, and a second tap takes the name back.
struct PersonShortcuts: View {
    let people: [KnownPerson]
    /// The id of whoever the field names, if one of them.
    let named: String?
    let onTap: (KnownPerson) -> Void

    private static let avatarSize: CGFloat = 50

    /// One line for everybody when nobody has a last name to set under the first.
    private var hasLastNames: Bool {
        people.contains { Self.parts(of: $0).last != nil }
    }

    var body: some View {
        ScrollView(.horizontal) {
            LazyHStack(alignment: .top, spacing: 0) {
                ForEach(people) { tile($0) }
            }
            .padding(.vertical, 2)
        }
        .contentMargins(.horizontal, 9, for: .scrollContent)
        .scrollIndicators(.hidden)
        .sensoryFeedback(.selection, trigger: named)
    }

    private func tile(_ person: KnownPerson) -> some View {
        let isNamed = person.id == named
        let isFaded = named != nil && !isNamed
        let name = Self.parts(of: person)
        return Button { onTap(person) } label: {
            VStack(spacing: 0) {
                disc(person)
                    .opacity(isFaded ? 0.4 : 1)
                    .padding(4)
                    .overlay { Circle().strokeBorder(.primary, lineWidth: isNamed ? 2 : 0) }
                    .scaleEffect(isNamed ? 1.04 : 1)
                    .padding(.bottom, 5)
                ZStack {
                    // Holds a full line: the first tile sets the height of the rail.
                    Text(verbatim: " ")
                    Text(verbatim: name.first)
                        // A handle is one word: it shrinks a little before it is cut.
                        .minimumScaleFactor(person.isAccount ? 0.8 : 1)
                }
                .font(.caption.weight(.semibold))
                .foregroundStyle(isFaded ? .secondary : .primary)
                if hasLastNames {
                    Text(verbatim: name.last ?? " ")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            .lineLimit(1)
            .padding(.horizontal, 2)
            .frame(width: Self.avatarSize + 22)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .animation(.spring(response: 0.32, dampingFraction: 0.62), value: isNamed)
        .animation(.smooth, value: isFaded)
        .accessibilityLabel(Text(verbatim: person.name))
        .accessibilityAddTraits(isNamed ? .isSelected : [])
        .accessibilityIdentifier("person-shortcut-\(person.id)")
    }

    @ViewBuilder
    private func disc(_ person: KnownPerson) -> some View {
        if person.isAccount {
            InfluencerAvatar(
                initial: person.name.first { $0 != "@" }.map { String($0).uppercased() } ?? "?",
                url: person.pictureURL,
                size: Self.avatarSize
            )
        } else {
            AccountAvatarView(avatar: person.avatar, firstName: person.name, size: Self.avatarSize)
        }
    }

    /// The first name leads, the rest goes under it: "Marc" over "Dubois". An account's
    /// handle stays whole.
    private static func parts(of person: KnownPerson) -> (first: String, last: String?) {
        guard !person.isAccount else { return (person.name, nil) }
        let words = person.name.split(maxSplits: 1, whereSeparator: \.isWhitespace).map(String.init)
        return (words.first ?? person.name, words.count > 1 ? words[1] : nil)
    }
}

#if DEBUG
#Preview {
    @Previewable @State var named: String? = "camille"
    Form {
        Section {
            PersonShortcuts(people: KnownPerson.previews, named: named) { person in
                named = named == person.id ? nil : person.id
            }
            .listRowInsets(.horizontal, 0)
        }
        Section {
            PersonShortcuts(people: [KnownPerson(name: "Maman", gave: 1)], named: nil) { _ in }
                .listRowInsets(.horizontal, 0)
        }
    }
}
#endif
