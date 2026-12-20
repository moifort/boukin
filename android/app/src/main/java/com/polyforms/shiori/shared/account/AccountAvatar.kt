package com.polyforms.shiori.shared.account

import com.polyforms.shiori.R
import com.polyforms.shiori.shared.L
import com.polyforms.shiori.shared.SystemTint

/** A hero of fiction a reader can wear as their face. */
enum class AvatarHero(val imageRes: Int, private val label: String, val shelf: Shelf) {
    CARL(R.drawable.avatar_carl, "Carl", Shelf.DUNGEON),
    DONUT(R.drawable.avatar_donut, "Princesse Donut", Shelf.DUNGEON),
    MONGO(R.drawable.avatar_mongo, "Mongo", Shelf.DUNGEON),
    KATIA(R.drawable.avatar_katia, "Katia Grim", Shelf.DUNGEON),
    MORDECAI(R.drawable.avatar_mordecai, "Mordecai", Shelf.DUNGEON),
    KVOTHE(R.drawable.avatar_kvothe, "Kvothe", Shelf.FANTASY),
    DENNA(R.drawable.avatar_denna, "Denna", Shelf.FANTASY),
    FITZ(R.drawable.avatar_fitz, "Fitz", Shelf.FANTASY),
    FOOL(R.drawable.avatar_fool, "Le Fou", Shelf.FANTASY),
    NIGHTEYES(R.drawable.avatar_nighteyes, "Œil-de-Nuit", Shelf.FANTASY),
    VAELIN(R.drawable.avatar_vaelin, "Vaelin Al Sorna", Shelf.FANTASY),
    BENVENUTO(R.drawable.avatar_benvenuto, "Benvenuto", Shelf.FANTASY),
    GERALT(R.drawable.avatar_geralt, "Geralt", Shelf.FANTASY),
    VIN(R.drawable.avatar_vin, "Vin", Shelf.FANTASY),
    KALADIN(R.drawable.avatar_kaladin, "Kaladin", Shelf.FANTASY),
    LOCKE_LAMORA(R.drawable.avatar_locke_lamora, "Locke Lamora", Shelf.FANTASY),
    VIOLET(R.drawable.avatar_violet, "Violet", Shelf.FANTASY),
    GANDALF(R.drawable.avatar_gandalf, "Gandalf", Shelf.FANTASY),
    BILBO(R.drawable.avatar_bilbo, "Bilbo", Shelf.FANTASY),
    FRODO(R.drawable.avatar_frodo, "Frodon", Shelf.FANTASY),
    GALADRIEL(R.drawable.avatar_galadriel, "Galadriel", Shelf.FANTASY),
    ARYA(R.drawable.avatar_arya, "Arya", Shelf.FANTASY),
    TYRION(R.drawable.avatar_tyrion, "Tyrion", Shelf.FANTASY),
    HARRY(R.drawable.avatar_harry, "Cerf de Harry", Shelf.FANTASY),
    HERMIONE(R.drawable.avatar_hermione, "Loutre d’Hermione", Shelf.FANTASY),
    ROCKY(R.drawable.avatar_rocky, "Rocky", Shelf.SCIENCE_FICTION),
    GRACE(R.drawable.avatar_grace, "Ryland Grace", Shelf.SCIENCE_FICTION),
    SHRIKE(R.drawable.avatar_shrike, "Le Gritche", Shelf.SCIENCE_FICTION),
    SELDON(R.drawable.avatar_seldon, "Hari Seldon", Shelf.SCIENCE_FICTION),
    DANEEL(R.drawable.avatar_daneel, "Daneel Olivaw", Shelf.SCIENCE_FICTION),
    YE_WENJIE(R.drawable.avatar_ye_wenjie, "Ye Wenjie", Shelf.SCIENCE_FICTION),
    LUO_JI(R.drawable.avatar_luo_ji, "Luo Ji", Shelf.SCIENCE_FICTION),
    PORTIA(R.drawable.avatar_portia, "Portia", Shelf.SCIENCE_FICTION),
    PAUL_ATREIDES(R.drawable.avatar_paul_atreides, "Paul Atréides", Shelf.SCIENCE_FICTION),
    CHANI(R.drawable.avatar_chani, "Chani", Shelf.SCIENCE_FICTION),
    MURDERBOT(R.drawable.avatar_murderbot, "AssaSynth", Shelf.SCIENCE_FICTION),
    BREQ(R.drawable.avatar_breq, "Breq", Shelf.SCIENCE_FICTION),
    KATNISS(R.drawable.avatar_katniss, "Katniss", Shelf.SCIENCE_FICTION),
    ENDER(R.drawable.avatar_ender, "Ender", Shelf.SCIENCE_FICTION),
    WATNEY(R.drawable.avatar_watney, "Mark Watney", Shelf.SCIENCE_FICTION),
    WINSTON(R.drawable.avatar_winston, "Winston Smith", Shelf.SCIENCE_FICTION),
    ARTHUR_DENT(R.drawable.avatar_arthur_dent, "Arthur Dent", Shelf.SCIENCE_FICTION),
    MARVIN(R.drawable.avatar_marvin, "Marvin", Shelf.SCIENCE_FICTION),
    ELEA(R.drawable.avatar_elea, "Éléa", Shelf.SCIENCE_FICTION),
    ALGERNON(R.drawable.avatar_algernon, "Algernon", Shelf.SCIENCE_FICTION),
    NEMO(R.drawable.avatar_nemo, "Nemo", Shelf.SCIENCE_FICTION),
    TIME_TRAVELLER(R.drawable.avatar_time_traveller, "Le Voyageur", Shelf.SCIENCE_FICTION),
    ULYSSES(R.drawable.avatar_ulysses, "Ulysse", Shelf.LEGENDS),
    PENELOPE(R.drawable.avatar_penelope, "Pénélope", Shelf.LEGENDS),
    SCHEHERAZADE(R.drawable.avatar_scheherazade, "Shéhérazade", Shelf.LEGENDS),
    MONKEY_KING(R.drawable.avatar_monkey_king, "Sun Wukong", Shelf.LEGENDS),
    MULAN(R.drawable.avatar_mulan, "Mulan", Shelf.LEGENDS),
    MERLIN(R.drawable.avatar_merlin, "Merlin", Shelf.LEGENDS),
    ARTHUR(R.drawable.avatar_arthur, "Arthur", Shelf.LEGENDS),
    MORGAN(R.drawable.avatar_morgan, "Morgane", Shelf.LEGENDS),
    QUIXOTE(R.drawable.avatar_quixote, "Don Quichotte", Shelf.CLASSICS),
    ELIZABETH_BENNET(R.drawable.avatar_elizabeth_bennet, "Elizabeth Bennet", Shelf.CLASSICS),
    JANE_EYRE(R.drawable.avatar_jane_eyre, "Jane Eyre", Shelf.CLASSICS),
    JEAN_VALJEAN(R.drawable.avatar_jean_valjean, "Jean Valjean", Shelf.CLASSICS),
    ESMERALDA(R.drawable.avatar_esmeralda, "Esmeralda", Shelf.CLASSICS),
    DANTES(R.drawable.avatar_dantes, "Edmond Dantès", Shelf.CLASSICS),
    ANNA_KARENINA(R.drawable.avatar_anna_karenina, "Anna Karénine", Shelf.CLASSICS),
    DARTAGNAN(R.drawable.avatar_dartagnan, "D’Artagnan", Shelf.CLASSICS),
    HAMLET(R.drawable.avatar_hamlet, "Hamlet", Shelf.CLASSICS),
    CLEOPATRA(R.drawable.avatar_cleopatra, "Cléopâtre", Shelf.CLASSICS),
    LITTLE_PRINCE(R.drawable.avatar_little_prince, "Le Petit Prince", Shelf.CHILDHOOD),
    FOX(R.drawable.avatar_fox, "Le Renard", Shelf.CHILDHOOD),
    ALICE(R.drawable.avatar_alice, "Alice", Shelf.CHILDHOOD),
    CHESHIRE_CAT(R.drawable.avatar_cheshire_cat, "Le Chat du Cheshire", Shelf.CHILDHOOD),
    DOROTHY(R.drawable.avatar_dorothy, "Dorothy", Shelf.CHILDHOOD),
    PETER_PAN(R.drawable.avatar_peter_pan, "Peter Pan", Shelf.CHILDHOOD),
    PIPPI(R.drawable.avatar_pippi, "Fifi Brindacier", Shelf.CHILDHOOD),
    MATILDA(R.drawable.avatar_matilda, "Matilda", Shelf.CHILDHOOD),
    TINTIN(R.drawable.avatar_tintin, "Tintin", Shelf.COMICS),
    HADDOCK(R.drawable.avatar_haddock, "Haddock", Shelf.COMICS),
    ASTERIX(R.drawable.avatar_asterix, "Astérix", Shelf.COMICS),
    OBELIX(R.drawable.avatar_obelix, "Obélix", Shelf.COMICS),
    LUCKY_LUKE(R.drawable.avatar_lucky_luke, "Lucky Luke", Shelf.COMICS),
    GASTON(R.drawable.avatar_gaston, "Gaston Lagaffe", Shelf.COMICS),
    SPIROU(R.drawable.avatar_spirou, "Spirou", Shelf.COMICS),
    SMURFETTE(R.drawable.avatar_smurfette, "Schtroumpfette", Shelf.COMICS),
    GOKU(R.drawable.avatar_goku, "Son Goku", Shelf.MANGA),
    NARUTO(R.drawable.avatar_naruto, "Naruto", Shelf.MANGA),
    LUFFY(R.drawable.avatar_luffy, "Luffy", Shelf.MANGA),
    NAMI(R.drawable.avatar_nami, "Nami", Shelf.MANGA),
    SAILOR_MOON(R.drawable.avatar_sailor_moon, "Sailor Moon", Shelf.MANGA),
    NAUSICAA(R.drawable.avatar_nausicaa, "Nausicaä", Shelf.MANGA),
    GUTS(R.drawable.avatar_guts, "Guts", Shelf.MANGA),
    LIGHT_YAGAMI(R.drawable.avatar_light_yagami, "Light Yagami", Shelf.MANGA),
    DRACULA(R.drawable.avatar_dracula, "Dracula", Shelf.GOTHIC),
    CREATURE(R.drawable.avatar_creature, "La Créature", Shelf.GOTHIC),
    INVISIBLE_MAN(R.drawable.avatar_invisible_man, "L'Homme invisible", Shelf.GOTHIC),
    DORIAN_GRAY(R.drawable.avatar_dorian_gray, "Dorian Gray", Shelf.GOTHIC),
    PHANTOM(R.drawable.avatar_phantom, "Le Fantôme", Shelf.GOTHIC),
    RAVEN(R.drawable.avatar_raven, "Le Corbeau", Shelf.GOTHIC),
    HOLMES(R.drawable.avatar_holmes, "Sherlock Holmes", Shelf.CRIME),
    LUPIN(R.drawable.avatar_lupin, "Arsène Lupin", Shelf.CRIME),
    POIROT(R.drawable.avatar_poirot, "Hercule Poirot", Shelf.CRIME),
    MARPLE(R.drawable.avatar_marple, "Miss Marple", Shelf.CRIME),
    MAIGRET(R.drawable.avatar_maigret, "Maigret", Shelf.CRIME),
    DUPIN(R.drawable.avatar_dupin, "Dupin", Shelf.CRIME),
    ROULETABILLE(R.drawable.avatar_rouletabille, "Rouletabille", Shelf.CRIME),
    FATHER_BROWN(R.drawable.avatar_father_brown, "Père Brown", Shelf.CRIME),
    LISBETH(R.drawable.avatar_lisbeth, "Lisbeth Salander", Shelf.CRIME),
    ADAMSBERG(R.drawable.avatar_adamsberg, "Adamsberg", Shelf.CRIME),
    HARRY_HOLE(R.drawable.avatar_harry_hole, "Harry Hole", Shelf.CRIME),
    WALLANDER(R.drawable.avatar_wallander, "Wallander", Shelf.CRIME),
    BOSCH(R.drawable.avatar_bosch, "Harry Bosch", Shelf.CRIME),
    REACHER(R.drawable.avatar_reacher, "Jack Reacher", Shelf.CRIME),
    CLARICE(R.drawable.avatar_clarice, "Clarice Starling", Shelf.CRIME),
    LECTER(R.drawable.avatar_lecter, "Hannibal Lecter", Shelf.CRIME),
    NICHOLAI(R.drawable.avatar_nicholai, "Nicholai Hel", Shelf.CRIME);

    val graphQLName: String get() = name
    val displayName: String get() = L(label)

    enum class Shelf(private val label: String) {
        DUNGEON("Dungeon Crawler Carl"),
        FANTASY("Fantasy"),
        SCIENCE_FICTION("Science-fiction"),
        LEGENDS("Mythes et légendes"),
        CLASSICS("Grands classiques"),
        CHILDHOOD("Jeunesse"),
        COMICS("Bande dessinée"),
        MANGA("Manga"),
        GOTHIC("Fantastique"),
        CRIME("Polar");

        val title: String get() = L(label)
        val heroes: List<AvatarHero> get() = AvatarHero.entries.filter { it.shelf == this }
    }

    companion object {
        fun ofGraphQL(name: String): AvatarHero? = entries.firstOrNull { it.graphQLName == name }
    }
}

/** A plain colour behind the reader's initials. */
enum class AvatarColor {
    PINK, GREEN, BLUE, ORANGE, PURPLE, RED;

    val graphQLName: String get() = name

    val displayName: String
        get() = when (this) {
            PINK -> L("Rose")
            GREEN -> L("Vert")
            BLUE -> L("Bleu")
            ORANGE -> L("Orange")
            PURPLE -> L("Lilas")
            RED -> L("Rouge")
        }

    val tint: SystemTint
        get() = when (this) {
            PINK -> SystemTint.PINK
            GREEN -> SystemTint.GREEN
            BLUE -> SystemTint.BLUE
            ORANGE -> SystemTint.ORANGE
            PURPLE -> SystemTint.PURPLE
            RED -> SystemTint.RED
        }
}

/** The face a reader shows: their initials, a colour, a hero, or their photo. */
sealed interface AccountAvatar {
    data object Initials : AccountAvatar
    data class Tinted(val color: AvatarColor) : AccountAvatar
    data class Hero(val hero: AvatarHero) : AccountAvatar
    data class Photo(val url: String) : AccountAvatar
    data class PickedPhoto(val data: ByteArray) : AccountAvatar
}

/** "TM" for "Thibaut Mottet": the first letters of the first two words. */
fun initials(name: String?): String =
    (name ?: "").split(' ', '-').filter { it.isNotEmpty() }.take(2).map { it.first().uppercase() }.joinToString("")

/** A photo cropped to its centre square at 512 pixels, as the avatar upload takes it. */
fun squarePhoto(data: ByteArray): ByteArray? {
    val image = android.graphics.BitmapFactory.decodeByteArray(data, 0, data.size) ?: return null
    val side = minOf(image.width, image.height)
    val square = android.graphics.Bitmap.createBitmap(image, (image.width - side) / 2, (image.height - side) / 2, side, side)
    val scaled = android.graphics.Bitmap.createScaledBitmap(square, 512, 512, true)
    return java.io.ByteArrayOutputStream().use { out ->
        scaled.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, out)
        out.toByteArray()
    }
}
