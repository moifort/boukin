import SwiftUI

/// One entry of the settings list: a grey badge, a title, and under it a
/// value read at runtime — an email, a version, a store — which the caller
/// localizes since it is data, not a key.
struct SettingsRow: View {
    let icon: String
    /// A logo of the asset catalogue drawn in place of `icon`.
    private var logo: String?
    let title: LocalizedStringKey
    let subtitle: String?
    /// The subscription's row: the badge in Premium gold, the glyph in its ink,
    /// the same pair as `PremiumBadge`, the one coloured mark of the app.
    private var isGold = false
    /// Nothing to tap for now: see `unavailable()`.
    private var isUnavailable = false

    /// The badge box scales with Dynamic Type; the glyph is sized to a fixed
    /// fraction of it, so its inset stays constant at every text size.
    @ScaledMetric(relativeTo: .body) private var iconBadgeSize: CGFloat = 28
    private var glyphSize: CGFloat { iconBadgeSize * 0.5 }
    /// The middle of a title over one line of subtitle.
    @ScaledMetric(relativeTo: .body) private var twoLineCenter: CGFloat = 20

    init(icon: String, title: LocalizedStringKey, subtitle: String? = nil) {
        self.icon = icon
        self.title = title
        self.subtitle = subtitle
    }

    /// The subscription's row, its badge in Premium gold.
    init(goldIcon icon: String, title: LocalizedStringKey, subtitle: String? = nil) {
        self.init(icon: icon, title: title, subtitle: subtitle)
        isGold = true
    }

    /// A row for a service, its logo in the badge.
    init(logo: String, title: LocalizedStringKey, subtitle: String? = nil) {
        self.init(icon: "", title: title, subtitle: subtitle)
        self.logo = logo
    }

    /// The row drawn out of reach: its icon and title fade, while the subtitle,
    /// which says why, reads as on any other row. In place of `.disabled`,
    /// which fades the subtitle's grey past reading.
    func unavailable() -> SettingsRow {
        var row = self
        row.isUnavailable = true
        return row
    }

    var body: some View {
        Label {
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .foregroundStyle(isUnavailable ? AnyShapeStyle(.tertiary) : AnyShapeStyle(.primary))
                if let subtitle {
                    Text(verbatim: subtitle)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            // Read by the row's label style: the badge stays level with the top
            // of a subtitle that wraps, not with the middle of the row.
            .alignmentGuide(VerticalAlignment.center) { min($0.height / 2, twoLineCenter) }
        } icon: {
            glyph
                .font(.system(size: glyphSize))
                // Monochrome like every icon, the glyph in the text's colour,
                // but for the subscription's gold.
                .foregroundStyle(glyphStyle)
                .frame(width: iconBadgeSize, height: iconBadgeSize)
                .background(
                    isGold ? AnyShapeStyle(PremiumGold.gradient) : AnyShapeStyle(Color(.tertiarySystemFill)),
                    in: RoundedRectangle(cornerRadius: iconBadgeSize * 6 / 28, style: .continuous)
                )
        }
        .labelStyle(SettingsRowLabelStyle(iconWidth: iconBadgeSize * 24 / 28))
        // A plain button only answers where something is drawn: stretched and
        // shaped, the whole row is the target, not just its title.
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
    }

    private var glyphStyle: AnyShapeStyle {
        if isGold { return AnyShapeStyle(PremiumGold.ink) }
        return isUnavailable ? AnyShapeStyle(.tertiary) : AnyShapeStyle(.primary)
    }

    @ViewBuilder private var glyph: some View {
        if let logo {
            Image(logo)
                .resizable()
                .scaledToFit()
                .frame(width: glyphSize * 1.2, height: glyphSize * 1.2)
        } else {
            Image(systemName: icon)
        }
    }
}

/// A list's own label layout, its icon column, gap and glyph scale, so the text
/// lines up with the profile's row, but one that heeds the title's alignment
/// guide, which the system's ignores.
private struct SettingsRowLabelStyle: LabelStyle {
    let iconWidth: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 16) {
            configuration.icon.imageScale(.large).frame(width: iconWidth)
            configuration.title
        }
    }
}

#Preview {
    List {
        SettingsRow(icon: "person.crop.circle.fill", title: "Profil", subtitle: "thibaut@example.com")
        SettingsRow(goldIcon: "sparkles", title: "Boukin Premium", subtitle: "Import IA sans compter")
        SettingsRow(
            icon: "square.and.arrow.up", title: "Exporter ma bibliothèque",
            subtitle: "Ajoutez un premier livre pour l'exporter"
        )
        .unavailable()
        SettingsRow(
            icon: "cart.fill", title: "Partenaire Amazon",
            subtitle: "En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises."
        )
    }
}
