import SwiftUI

/// A cover as the TV app sets a poster on its shelves: dimmed a little, a
/// thin light rim inside the edge, the cover melting into a blur at its foot
/// where a short line sits in white, and in the top corner outlined tags for
/// a foreign edition's language and a recording's "Audio", never
/// headphones. The home's pile and a book's
/// saga draw their covers with it.
struct PosterCover: View {
    let book: Book
    /// The line inside the foot: how long on the pile, "Tome 3".
    let caption: String
    /// Explicit width; nil follows the device — 102 pt on a phone, 160 pt on an iPad.
    var width: CGFloat? = nil
    /// The language and "Audio" tags in the corner. Off where the context
    /// already says them: a saga's volumes under one edition's own page.
    var showsEditionTags = true
    /// The line's colour: orange for the day a volume comes out.
    var captionColor: Color = .white
    /// Two for a caption that is a whole title, centred at the foot.
    var captionLines = 1
    /// How dark the cover is drawn under its line: a little, as the TV app
    /// dims its posters; more for a volume not out yet.
    var dimming: Double = 0.12
    /// The white bookmark hanging from the top edge: a book being read.
    var marksReading = false
    /// Stars drawn in place of the line, a half one cut down the middle.
    var rating: Double?
    /// A heart drawn in place of the stars: a favourite.
    var isFavorite = false
    /// The stars or heart are lent by the book's saga: drawn with opacity.
    var ratingIsInherited = false
    /// The cover in black and white: a book given up on.
    var isGreyed = false
    /// An outlined word drawn in the corner in place of "Audio".
    var cornerTag: String?
    /// A release's day as a small calendar leaf, in place of every tag.
    var releaseDate: String?
    /// The corners' radius: square inside a card whose own corners round it.
    var corner: CGFloat = PosterCover.cornerRadius
    /// Stretched to a card's whole height rather than its 2:3 shape, as the
    /// home's "En cours" card stands its cover: nil keeps the poster's.
    var height: CGFloat?

    /// A pill sits across the top: a friend's face and name, an author's
    /// portrait. A cover without a photo then prints its title and author
    /// in the band between that pill and the foot, where they stay readable.
    /// "Audio" is not said there: the pill takes its corner.
    var clearsTopPill = false

    @Environment(\.horizontalSizeClass) private var sizeClass

    /// The poster's width on a phone and on an iPad, where the last one in
    /// view is cut at each of the three widths so the row reads as scrolling.
    static let phoneWidth: CGFloat = 102
    static let tabletWidth: CGFloat = 160

    @MainActor static func railWidth(in sizeClass: UserInterfaceSizeClass?) -> CGFloat {
        TabSelection.standAtTop(in: sizeClass) ? tabletWidth : phoneWidth
    }

    private var resolvedWidth: CGFloat { width ?? Self.railWidth(in: sizeClass) }

    /// The band the pill and the foot leave free, for the typeset stand-in.
    private var placeholderBand: EdgeInsets? {
        guard clearsTopPill else { return nil }
        // The pill's 26 pt and its 6 pt margin; the foot's line and its 9 pt.
        // The tags sit between the pill and the print.
        let top = cornerHeight.map { Self.tagTopUnderPill + $0 + 3 } ?? 34
        return EdgeInsets(top: top, leading: 0, bottom: hasFoot ? 34 : 10, trailing: 0)
    }

    /// The poster's height: its 2:3 shape, or the card's when taller.
    private var drawnHeight: CGFloat { max(resolvedWidth * 1.5, height ?? 0) }

    static let cornerRadius: CGFloat = 8
    /// Where the corner's tags start under a pill, which would cover them:
    /// its 6 pt margin, its 26 pt and a gap.
    private static let tagTopUnderPill: CGFloat = 36

    /// The foot melts into its blur with no line of its own: the caller sets
    /// what sits there, as the statistics' genres set a figure.
    var meltsFoot = false

    /// A line or stars sit in the foot.
    private var hasFoot: Bool { !caption.isEmpty || rating != nil || meltsFoot }

    /// What sits in the top corner, over where a stand-in's title starts: the
    /// calendar leaf's height, a tag's, or nothing.
    private var cornerHeight: CGFloat? {
        if releaseDate != nil { return ReleaseDateBadge.compactHeight }
        return wearsTags ? OutlinedTag.coverHeight : nil
    }

    /// Under a pill the corner is taken, and "Audio" gives way to it: set
    /// below, it hid the title. A foreign edition's language stays.
    private var editionTags: CoverTags {
        CoverTags(language: book.language, isAudio: book.format == .audiobook && !clearsTopPill)
    }

    private var wearsTags: Bool {
        cornerTag != nil || (showsEditionTags && !editionTags.isEmpty)
    }

    var body: some View {
        cover
            // Dimmed a little, as the TV app's posters are: a white cover no
            // longer glares beside a dark one.
            .overlay {
                RoundedRectangle(cornerRadius: corner, style: .continuous)
                    .fill(.black.opacity(dimming))
            }
            // Nothing to say in the foot, no blur there: the cover stays
            // sharp to its edge, as a rail whose title already says it.
            .overlay { if hasFoot { footBlur } }
            .overlay(alignment: .topTrailing) {
                if let releaseDate {
                    ReleaseDateBadge(date: releaseDate, onGlass: true, isCompact: true)
                        .sizedForCover()
                        .padding(6)
                        .padding(.top, clearsTopPill ? Self.tagTopUnderPill - 6 : 0)
                } else if let cornerTag {
                    OutlinedTag(text: cornerTag)
                        .sizedForCover()
                        .padding(6)
                        .padding(.top, clearsTopPill ? Self.tagTopUnderPill - 6 : 0)
                } else if showsEditionTags {
                    editionTags
                        .sizedForCover()
                        .padding(6)
                        .padding(.top, clearsTopPill ? Self.tagTopUnderPill - 6 : 0)
                }
            }
            .overlay(alignment: .topLeading) {
                if marksReading {
                    BookmarkRibbon(width: resolvedWidth < 110 ? 12 : 14)
                        .padding(.leading, resolvedWidth < 110 ? 10 : 12)
                }
            }
            .overlay(alignment: .bottom) {
                Group {
                    if let rating {
                        PosterStars(rating: rating, isFavorite: isFavorite, inherited: ratingIsInherited)
                            .foregroundStyle(captionColor)
                            .accessibilityLabel(caption)
                    } else {
                        Text(caption)
                            .lineLimit(captionLines)
                            .multilineTextAlignment(.center)
                            .minimumScaleFactor(captionLines > 1 && resolvedWidth >= 100 ? 0.85 : 0.7)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(captionColor)
                    }
                }
                // The foot kept for it is fixed: enlarged, the line would be
                // cut and run over a stand-in's title.
                .sizedForCover()
                .shadow(color: .black.opacity(0.5), radius: 4)
                .padding(.horizontal, 6)
                .padding(.bottom, 9)
            }
            // The thin light rim inside the edge the TV app's posters carry;
            // none for a cover set edge to edge in a card, as "En cours" has.
            .overlay {
                if corner > 0 {
                    RoundedRectangle(cornerRadius: corner, style: .continuous)
                        .strokeBorder(.white.opacity(0.22), lineWidth: 1)
                }
            }
    }

    /// A poster with the line and marks the Library tab gives it.
    init(
        book: Book,
        label: PosterLabel,
        width: CGFloat? = nil,
        showsEditionTags: Bool = true,
        corner: CGFloat = PosterCover.cornerRadius,
        height: CGFloat? = nil,
        clearsTopPill: Bool = false
    ) {
        self.book = book
        self.clearsTopPill = clearsTopPill
        self.corner = corner
        self.height = height
        caption = label.caption
        captionLines = label.captionLines
        self.width = width
        self.showsEditionTags = showsEditionTags
        dimming = label.dimming
        marksReading = label.marksReading
        rating = label.rating
        isFavorite = label.isFavorite
        ratingIsInherited = label.ratingIsInherited
        isGreyed = label.isGreyed
        cornerTag = label.cornerTag
        releaseDate = label.releaseDate
    }

    init(
        book: Book,
        caption: String,
        width: CGFloat? = nil,
        showsEditionTags: Bool = true,
        captionColor: Color = .white,
        dimming: Double = 0.12,
        meltsFoot: Bool = false
    ) {
        self.book = book
        self.caption = caption
        self.width = width
        self.showsEditionTags = showsEditionTags
        self.captionColor = captionColor
        self.dimming = dimming
        self.meltsFoot = meltsFoot
    }

    /// The cover as drawn here: without a photo, the typeset stand-in keeps
    /// its title and drops its author line, whose place the caption takes;
    /// under a pill, both move to the band left free.
    private var cover: some View {
        BookCover(
            book: book,
            width: resolvedWidth,
            showsAudioTag: false,
            minHeight: height,
            cornerRadius: corner,
            showsPlaceholderAuthor: placeholderBand != nil,
            placeholderBand: placeholderBand,
            placeholderHeadInset: cornerHeight.map { 6 + $0 + 3 } ?? 0,
            placeholderFootInset: placeholderBand == nil && hasFoot ? drawnHeight * 0.42 : 0
        )
        .saturation(isGreyed ? 0 : 1)
    }

    /// The cover blurred into its foot, more the lower it goes, as the TV
    /// app's tiles melt under their label: the print of a cover never fights
    /// the line, and nothing darkens it. The cover as drawn, photo or the
    /// typeset stand-in alike: blurring only a photo left the stand-in's
    /// print sharp under "Tome 2".
    @ViewBuilder private var footBlur: some View {
        if let url = book.coverURL {
            CoverEffectImage(
                url: url,
                effect: .melt(
                    width: Int(resolvedWidth),
                    height: Int(drawnHeight),
                    blur: 20,
                    fadeStart: 0.4,
                    fadeEnd: 0.92,
                    dimming: dimming
                )
            ) {
                standInBlur
            }
            .frame(width: resolvedWidth, height: drawnHeight)
            .saturation(isGreyed ? 0 : 1)
            .clipShape(.rect(cornerRadius: corner, style: .continuous))
            .allowsHitTesting(false)
        } else {
            standInBlur
        }
    }

    /// The typeset stand-in has no image to compute a blur from: drawn once
    /// into one texture, it is not blurred again on each frame.
    @ViewBuilder private var standInBlur: some View {
        // Under a pill the print sits above the foot, kept sharp: blurring
        // a plain tint changes nothing a reader sees.
        if placeholderBand == nil { standInFootBlur }
    }

    private var standInFootBlur: some View {
        // Scaled up before the blur, as CoverBackdrop does, so the edges
        // blur on the cover itself rather than on the transparent corners.
        Color.clear
            .overlay {
                cover
                    .scaleEffect(1.15)
                    .blur(radius: 10, opaque: true)
            }
            .overlay {
                RoundedRectangle(cornerRadius: corner, style: .continuous)
                    .fill(.black.opacity(dimming))
            }
            .clipShape(.rect(cornerRadius: corner, style: .continuous))
            .mask {
                // Eased from the middle of the cover to its foot: a short
                // straight ramp showed where the blur began.
                LinearGradient(
                    stops: (0...10).map { step in
                        let t = Double(step) / 10
                        return .init(color: .black.opacity(t * t * (3 - 2 * t)), location: 0.4 + 0.52 * t)
                    },
                    startPoint: .top,
                    endPoint: .bottom
                )
            }
            .drawingGroup()
            .allowsHitTesting(false)
    }
}

/// A read book's stars in a poster's foot: always five, the ones not given
/// drawn as outlines, so every rated cover carries a row of the same length.
/// A favourite wears a heart instead; five stars without one stay stars.
private struct PosterStars: View {
    let rating: Double
    let isFavorite: Bool
    var inherited: Bool = false

    var body: some View {
        Group {
            if isFavorite {
                Image(systemName: "heart.fill")
            } else {
                HStack(spacing: 1) {
                    ForEach(1...5, id: \.self) { star in
                        let symbol = StarSymbol(star: star, rating: rating)
                        Image(systemName: symbol.name)
                            .opacity(symbol == .empty ? 0.7 : 1)
                    }
                }
            }
        }
        .font(.footnote.weight(.semibold))
        .opacity(inherited ? RatingStars.inheritedOpacity : 1)
    }
}

#Preview("Labels") {
    HStack(spacing: 13) {
        PosterCover(book: .preview, label: PosterLabel(caption: "★★★½", rating: 3.5))
        PosterCover(book: .preview, label: PosterLabel(caption: "★★★★★", rating: 5))
        PosterCover(book: .preview, label: PosterLabel(caption: "Coup de cœur", rating: 5, isFavorite: true))
        PosterCover(book: .preview, label: PosterLabel(caption: "depuis 6j", marksReading: true))
        PosterCover(book: .previewFromShelf, label: PosterLabel(caption: "68%", marksReading: true))
        PosterCover(book: .preview, label: PosterLabel(caption: "Abandonné", dimming: PosterLabel.setAsideDimming, isGreyed: true))
    }
    .padding()
    .background(.black)
}

#Preview {
    HStack(spacing: 13) {
        PosterCover(book: .preview, caption: "Tome 1")
        PosterCover(book: .previewFromShelf, caption: "10 jours")
        PosterCover(book: .preview, label: PosterLabel(caption: "Pika", releaseDate: "2027-01-22"))
        PosterCover(book: Book(id: "3", title: "L'écorchée", authors: ["Donato Carrisi"], status: .toRead), caption: "Tome 2")
    }
    .padding()
}

#Preview("Under a pill") {
    HStack(spacing: 13) {
        PosterCover(
            book: Book(id: "1", title: "Fondation", authors: ["Isaac Asimov"], status: .read),
            label: PosterLabel(caption: "Lu aujourd'hui"),
            clearsTopPill: true
        )
        PosterCover(
            book: Book(id: "2", title: "L'Assassin royal : L'Apprenti assassin", authors: ["Robin Hobb"], status: .read),
            label: PosterLabel(caption: "★★★★", rating: 4),
            clearsTopPill: true
        )
        PosterCover(
            book: Book(id: "3", title: "The Name of the Wind", authors: ["Patrick Rothfuss"], format: .audiobook, status: .toRead),
            label: PosterLabel(caption: "Envie"),
            clearsTopPill: true
        )
    }
    .padding()
    .background(.black)
}
