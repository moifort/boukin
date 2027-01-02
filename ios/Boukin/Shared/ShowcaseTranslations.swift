#if DEBUG
import Foundation

/// The showcase's prose in the languages that draw its English shelf: what an App Store
/// panel lets read, so a German page does not open on an English summary. The titles stay
/// those of the covers shown.
enum ShowcaseTranslations {
    /// An English text of the showcase in an app language, nil when no panel shows it.
    static func text(_ english: String, in language: String?) -> String? {
        guard let language else { return nil }
        return all.first { english.hasPrefix($0.start) }?.texts[language]
    }

    private struct Entry {
        /// How the English text begins: enough to know it by.
        let start: String
        let texts: [String: String]
    }

    private static let all: [Entry] = [
        Entry(start: "The sixth floor of the dungeon", texts: [
            "de": "Die sechste Ebene des Dungeons: Carl und Prinzessin Donut geraten in eine riesige Jagd, in der jede Beute zum Jäger werden kann, während das Publikum der Galaxis auf ihr Überleben wettet.",
            "es": "Sexta planta de la mazmorra: Carl y la Princesa Donut afrontan una inmensa cacería en la que cualquier presa puede convertirse en cazador, mientras los espectadores de la galaxia apuestan por su supervivencia.",
            "it": "Sesto piano del dungeon: Carl e la Principessa Donut affrontano un’immensa caccia in cui ogni preda può diventare cacciatore, mentre gli spettatori della galassia scommettono sulla loro sopravvivenza.",
            "pt-BR": "Sexto andar da masmorra: Carl e a Princesa Donut enfrentam uma imensa caçada em que qualquer presa pode virar caçador, enquanto os espectadores da galáxia apostam na sobrevivência deles.",
        ]),
        Entry(start: "When Earth is razed", texts: [
            "de": "Als die Erde zur Kulisse einer intergalaktischen Spielshow wird, bleibt Carl und Prinzessin Donut, der Katze seiner Ex, nur ein Ausweg: die achtzehn Ebenen des Dungeons hinab, vor Milliarden Zuschauern.",
            "es": "Cuando la Tierra queda arrasada para ser el plató de un concurso intergaláctico, a Carl y a la gata de su ex, la Princesa Donut, solo les queda una salida: bajar las dieciocho plantas de la mazmorra ante miles de millones de espectadores.",
            "it": "Quando la Terra viene rasa al suolo per diventare il set di un gioco televisivo intergalattico, a Carl e alla gatta della sua ex, la Principessa Donut, resta una sola via: scendere i diciotto piani del dungeon sotto gli occhi di miliardi di spettatori.",
            "pt-BR": "Quando a Terra é arrasada para virar cenário de um game show intergaláctico, Carl e a gata da ex, a Princesa Donut, só têm uma saída: descer os dezoito andares da masmorra diante de bilhões de espectadores.",
        ]),
        Entry(start: "A dizzying first contact", texts: [
            "de": "Ein schwindelerregender Erstkontakt, erzählt aus Sicht der Spinnen: das wissenschaftliche Staunen von Project Hail Mary und der Sog von The Three-Body Problem, über Jahrtausende hinweg.",
            "es": "Un primer contacto vertiginoso, contado desde el lado de las arañas: el asombro científico de Project Hail Mary y el vértigo de The Three-Body Problem, a escala de milenios.",
            "it": "Un primo contatto vertiginoso, raccontato dal punto di vista dei ragni: lo stupore scientifico di Project Hail Mary e la vertigine di The Three-Body Problem, lungo i millenni.",
            "pt-BR": "Um primeiro contato vertiginoso, contado do lado das aranhas: o encanto científico de Project Hail Mary e a vertigem de The Three-Body Problem, ao longo de milênios.",
        ]),
        Entry(start: "The last humans flee", texts: [
            "de": "Die letzten Menschen fliehen von einer toten Erde zu einem Planeten, der vor Jahrhunderten bewohnbar gemacht wurde. Sie ahnen nicht, dass dort Generation um Generation eine andere Art aufgestiegen ist und auf sie wartet.",
            "es": "Los últimos humanos huyen de una Tierra muerta hacia un planeta terraformado hace siglos. No saben que allí ha prosperado otra especie, generación tras generación, y que los espera.",
            "it": "Gli ultimi umani fuggono da una Terra morta verso un pianeta terraformato secoli fa. Non sanno che lì un’altra specie è cresciuta, generazione dopo generazione, e che li aspetta.",
            "pt-BR": "Os últimos humanos fogem de uma Terra morta rumo a um planeta terraformado séculos atrás. Não sabem que outra espécie prosperou ali, geração após geração, e que ela os espera.",
        ]),
        Entry(start: "Ryland Grace wakes up alone", texts: [
            "de": "Ryland Grace erwacht allein an Bord eines Raumschiffs, ohne zu wissen, wer er ist und was sein Auftrag war. Nach und nach kehrt die Erinnerung zurück: Er ist die letzte Hoffnung der Menschheit, Lichtjahre von der Erde entfernt. Und vielleicht ist er nicht so allein, wie er dachte.",
            "es": "Ryland Grace despierta solo a bordo de una nave, sin recordar quién es ni cuál es su misión. Poco a poco recupera la memoria: es la última esperanza de la humanidad, a años luz de la Tierra. Y quizá no esté tan solo como creía.",
            "it": "Ryland Grace si sveglia da solo a bordo di un’astronave, senza ricordare chi è né quale sia la sua missione. A poco a poco la memoria ritorna: è l’ultima speranza dell’umanità, ad anni luce dalla Terra. E forse non è solo come credeva.",
            "pt-BR": "Ryland Grace acorda sozinho a bordo de uma nave, sem lembrar quem é nem qual é sua missão. Aos poucos a memória volta: ele é a última esperança da humanidade, a anos-luz da Terra. E talvez não esteja tão sozinho quanto pensava.",
        ]),
        Entry(start: "Rocky! The best duo", texts: [
            "de": "Rocky! Das beste Duo der Science-Fiction seit Jahren. In einem Rutsch gelesen, als Nächstes als Hörbuch.",
            "es": "¡Rocky! El mejor dúo de la ciencia ficción en años. Leído de un tirón, y ahora a por el audiolibro.",
            "it": "Rocky! Il miglior duo della fantascienza da anni. Letto tutto d’un fiato, ora tocca all’audiolibro.",
            "pt-BR": "Rocky! A melhor dupla da ficção científica em anos. Li de uma vez só, agora vou ouvir em áudio.",
        ]),
        Entry(start: "First contact", texts: [
            "de": "Erstkontakt", "es": "Primer contacto", "it": "Primo contatto", "pt-BR": "Primeiro contato",
        ]),
        Entry(start: "You’re going to love Rocky", texts: [
            "de": "Du wirst Rocky lieben.", "es": "Te va a encantar Rocky.", "it": "Rocky ti conquisterà.",
            "pt-BR": "Você vai adorar o Rocky.",
        ]),
        Entry(start: "Remembrance of Earth’s Past · Book 1", texts: [
            "de": "Remembrance of Earth’s Past · Bd. 1", "es": "Remembrance of Earth’s Past · Vol. 1",
            "it": "Remembrance of Earth’s Past · Vol. 1", "pt-BR": "Remembrance of Earth’s Past · Vol. 1",
        ]),
        Entry(start: "like Project Hail Mary", texts: [
            "de": "wie Project Hail Mary", "es": "como Project Hail Mary", "it": "come Project Hail Mary",
            "pt-BR": "como Project Hail Mary",
        ]),
    ]
}
#endif
