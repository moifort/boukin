plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.apollo)
}

kotlin {
    jvmToolchain(25)
}

apollo {
    service("shiori") {
        packageName.set("com.polyforms.shiori.graphql")
        // The schema and the operation documents are the iOS app's own: one set of queries,
        // read by both apps, so a query changed for iOS is changed for Android too.
        schemaFiles.from(file("../../shared/schema.graphql"))
        srcDir(file("../../ios/Shiori/Features"))
        // The few operations only Android sends (its store purchase sync).
        srcDir(file("../app/src/main/graphql"))
        generateKotlinModels.set(true)
        listOf(
            "AudibleAsin", "AuthorBiography", "AuthorKey", "AuthorName", "AwaitedEditionId",
            "BookId", "BookTitle", "CoverUrl", "DataReportNote", "DateTime", "Day", "DeviceToken", "GiftMessage",
            "InfluencerBiography", "Isbn13",
            "KindleAsin", "NarratorBiography", "NarratorKey", "NarratorName", "Nationality",
            "PersonName", "PortraitUrl", "Publisher", "ReadingNote", "RecommendationComment", "RecommendationId",
            "SeriesDescription", "SeriesId", "SeriesName", "Subgenre", "Synopsis", "TimeZone",
            "UserId", "WishId",
        ).forEach { mapScalarToKotlinString(it) }
        listOf("Count", "ListeningMinutes", "PageCount", "VolumeNumber", "Year")
            .forEach { mapScalarToKotlinInt(it) }
        listOf("Eur", "Percentage", "StarRating").forEach { mapScalarToKotlinDouble(it) }
    }
}

dependencies {
    api(libs.apollo.runtime)
}
