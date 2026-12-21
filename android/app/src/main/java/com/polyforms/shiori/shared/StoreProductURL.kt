package com.polyforms.shiori.shared

import java.net.URI
import java.net.URLDecoder

/**
 * The link itself when it leads to the book: an Audible recording's page (`/pd/<asin>`), an
 * Amazon product page (`/dp/<asin>`), or an Amazon search for an ISBN, which lands on that one
 * edition. Null for a search on a title and an author, which may list anything: a store is
 * offered only with a book behind it.
 */
val String.storeProductPage: String?
    get() {
        val uri = runCatching { URI(this) }.getOrNull() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val path = uri.path.orEmpty()
        if ("audible." in host) return if ("/pd/" in path) this else null
        if ("amazon." !in host) return null
        if ("/dp/" in path) return this
        val keywords = uri.rawQuery.orEmpty().split('&')
            .firstOrNull { it.startsWith("k=") }
            ?.removePrefix("k=")
            ?.let { URLDecoder.decode(it, "UTF-8") }
            .orEmpty()
        val isISBN = keywords.length == 13 && keywords.all(Char::isDigit)
        return if (path == "/s" && isISBN) this else null
    }
