import SwiftUI

/// Short labels drawn as pills that wrap onto as many lines as they need — a
/// book's genres, where a comma-joined line would truncate on the third one.
struct TagList: View {
    let tags: [String]
    var systemImage: String?

    var body: some View {
        FlowLayout(spacing: 6) {
            ForEach(tags, id: \.self) { tag in
                Pill(text: tag, systemImage: systemImage)
            }
        }
    }
}

/// One word in a capsule: a tag, or a figure set apart from the text around it.
struct Pill: View {
    let text: String
    var systemImage: String?
    /// The word's font: a caption, unless the pill stands beside larger text.
    var font: Font = .caption
    /// A pill that stands for a status takes that status's colour, as the
    /// library row's chips do. Nil draws the neutral grey of a plain fact.
    var tint: Color?
    /// A glyph after the text rather than before it: the arrow of a pill that
    /// leads out of the app reads after what it leads to.
    var trailingSystemImage: String?

    var body: some View {
        HStack(spacing: 4) {
            if let systemImage {
                Image(systemName: systemImage).imageScale(.small)
            }
            Text(text)
            if let trailingSystemImage {
                Image(systemName: trailingSystemImage).imageScale(.small)
            }
        }
        // A pill is one short fact: "7h37" split over two lines reads as two.
        .lineLimit(1)
        .fixedSize()
        .font(font)
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .foregroundStyle(tint.map(AnyShapeStyle.init) ?? AnyShapeStyle(.primary))
        .background(
            tint.map { AnyShapeStyle($0.opacity(0.15)) } ?? AnyShapeStyle(.quaternary),
            in: Capsule()
        )
    }
}

/// Lays its children out left to right, starting a new line when the next one
/// would overflow the proposed width. One wider than a whole line is offered
/// the line, and cuts itself there if it can.
private struct FlowLayout: Layout {
    var spacing: CGFloat
    /// Between two lines; as between two children when nil.
    var lineSpacing: CGFloat? = nil

    private var betweenLines: CGFloat { lineSpacing ?? spacing }

    private func size(of subview: LayoutSubview, within width: CGFloat) -> CGSize {
        let size = subview.sizeThatFits(.unspecified)
        return size.width > width ? subview.sizeThatFits(ProposedViewSize(width: width, height: nil)) : size
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = rows(for: subviews, width: proposal.width ?? .infinity)
        let width = rows.map(\.width).max() ?? 0
        let height = rows.map(\.height).reduce(0, +) + betweenLines * CGFloat(max(rows.count - 1, 0))
        // Never past the width proposed: a word too long to be cut runs past it
        // alone, without the others taking its room.
        return CGSize(width: min(width, proposal.width ?? .infinity), height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in rows(for: subviews, width: bounds.width) {
            var x = bounds.minX
            for index in row.indices {
                let size = size(of: subviews[index], within: bounds.width)
                subviews[index].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + betweenLines
        }
    }

    private struct Row {
        var indices: [Int] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func rows(for subviews: Subviews, width: CGFloat) -> [Row] {
        var rows: [Row] = []
        var current = Row()
        for index in subviews.indices {
            let size = size(of: subviews[index], within: width)
            let needed = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            if needed > width, !current.indices.isEmpty {
                rows.append(current)
                current = Row()
            }
            current.width = current.indices.isEmpty ? size.width : current.width + spacing + size.width
            current.height = max(current.height, size.height)
            current.indices.append(index)
        }
        if !current.indices.isEmpty { rows.append(current) }
        return rows
    }
}

#Preview {
    List {
        TagList(tags: ["Fantasy", "Roman initiatique", "Aventure", "Magie", "Musique"])
    }
}

/// Any views laid out as pills are, wrapping onto as many lines as they need,
/// for a list whose pills do not all look alike.
struct PillFlow<Content: View>: View {
    var spacing: CGFloat = 6
    /// Between two lines; as between two pills when nil.
    var lineSpacing: CGFloat? = nil
    @ViewBuilder let content: Content

    var body: some View {
        FlowLayout(spacing: spacing, lineSpacing: lineSpacing) { content }
    }
}
