package com.polyforms.shiori.features.book

import com.apollographql.apollo.api.Optional
import com.polyforms.shiori.graphql.ReportDataErrorMutation
import com.polyforms.shiori.graphql.type.DataProblem
import com.polyforms.shiori.graphql.type.DataReportPlace
import com.polyforms.shiori.graphql.type.ReportedBookInput
import com.polyforms.shiori.shared.*

enum class Problem(val label: String) {
    MISSING_SERIES("Série manquante"), WRONG_SERIES("Mauvaise série ou mauvais tome"),
    WRONG_BOOK("Mauvais livre"), WRONG_SYNOPSIS("Résumé faux"), WRONG_COVER("Mauvaise couverture"),
    WRONG_DETAILS("Informations fausses"), OTHER("Autre");

    fun accepts(note: String) = this != OTHER || note.trim().length in 1..1000
}

enum class ReportPlace { LIBRARY, FRIEND, DISCOVERY }

data class DataReport(val book: Book, val place: ReportPlace, val problem: Problem, val note: String) {
    val recordId get() = book.id.takeUnless { place == ReportPlace.DISCOVERY }
    val detail get() = note.trim().takeIf { problem == Problem.OTHER }

    suspend fun send() {
        require(problem.accepts(note))
        if (Showcase.isOn) return
        val input = ReportedBookInput(
            authors = book.authors, title = book.title, bookId = Optional.presentIfNotNull(recordId),
            format = Optional.present(book.format.graphQL), language = Optional.presentIfNotNull(book.language?.graphQL),
            isbn13 = Optional.presentIfNotNull(book.isbn13), publisher = Optional.presentIfNotNull(book.publisher),
            seriesName = Optional.presentIfNotNull(book.series?.name), volume = Optional.presentIfNotNull(book.series?.volume),
        )
        GraphQLClient.perform(ReportDataErrorMutation(
            book = input, problem = DataProblem.safeValueOf(problem.name),
            place = DataReportPlace.safeValueOf(place.name), note = Optional.presentIfNotNull(detail),
        ), changesLibrary = false)
    }
}
