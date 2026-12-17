package com.polyforms.shiori.widgets

import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.lifecycle.lifecycleScope
import com.polyforms.shiori.shared.L
import kotlinx.coroutines.launch

internal val secondStyle = booleanPreferencesKey("secondStyle")
internal val selectedBook = stringPreferencesKey("selectedBook")

/** The launcher's configure or reconfigure action applies to this widget instance alone. */
class WidgetOptions : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(id)?.provider
        if (provider == null || provider.packageName != packageName) return finish()
        val kind = when (provider.className) {
            ReadingWidgetReceiver::class.java.name -> ShelfKind.READING
            AudioWidgetReceiver::class.java.name -> ShelfKind.AUDIO
            PileWidgetReceiver::class.java.name -> ShelfKind.PILE
            ReleaseWidgetReceiver::class.java.name -> ShelfKind.RELEASES
            StatisticsWidgetReceiver::class.java.name -> ShelfKind.STATISTICS
            OverviewWidgetReceiver::class.java.name -> ShelfKind.OVERVIEW
            else -> return finish()
        }
        val choices = when (kind) {
            ShelfKind.READING -> arrayOf(L("Pleine image"), L("Marque-page"))
            ShelfKind.AUDIO -> arrayOf(L("Pochette"), L("Chapitre"))
            ShelfKind.PILE -> arrayOf(L("Éventail"), L("Au hasard"))
            ShelfKind.RELEASES -> arrayOf(L("Compte à rebours"), L("Affiche"))
            ShelfKind.STATISTICS -> arrayOf(L("Par mois"), L("Mosaïque"))
            ShelfKind.OVERVIEW -> arrayOf(L("Lecture et pile à lire"), L("Découverte du mois"))
        }
        val glanceId = GlanceAppWidgetManager(this).getGlanceIdBy(id)
        fun save(second: Boolean, book: WidgetBook? = null) {
            lifecycleScope.launch {
                updateAppWidgetState(this@WidgetOptions, glanceId) {
                    it[secondStyle] = second
                    it[selectedBook] = book?.id.orEmpty()
                }
                kind.widget().update(this@WidgetOptions, glanceId)
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
                finish()
            }
        }
        lifecycleScope.launch {
            val prefs = getAppWidgetState(this@WidgetOptions, PreferencesGlanceStateDefinition, glanceId)
            val books = WidgetFiles.snapshot()?.shelf?.reading.orEmpty()
            AlertDialog.Builder(this@WidgetOptions).setTitle(L("Style"))
                .setSingleChoiceItems(choices, if (prefs[secondStyle] == true) 1 else 0) { dialog, index ->
                    dialog.dismiss()
                    if (books.size > 1 && (kind == ShelfKind.READING || kind == ShelfKind.OVERVIEW && index == 0)) {
                        AlertDialog.Builder(this@WidgetOptions).setTitle(L("Livre"))
                            .setItems(books.map { it.title }.toTypedArray()) { _, position -> save(index == 1, books[position]) }
                            .setOnCancelListener { finish() }.show()
                    } else save(index == 1)
                }
                .setOnCancelListener { finish() }.show()
        }
    }
}
