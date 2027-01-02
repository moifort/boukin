package com.polyforms.boukin.widgets

import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.lifecycle.lifecycleScope
import com.polyforms.boukin.shared.L
import com.polyforms.shiori.widgets.OverviewWidgetReceiver
import com.polyforms.shiori.widgets.PileWidgetReceiver
import com.polyforms.shiori.widgets.ReleaseWidgetReceiver
import com.polyforms.shiori.widgets.StatisticsWidgetReceiver
import kotlinx.coroutines.launch

internal val secondStyle = booleanPreferencesKey("secondStyle")

/** The launcher's configure or reconfigure action applies to this widget instance alone. */
class WidgetOptions : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(id)?.provider
        if (provider == null || provider.packageName != packageName) return finish()
        val kind = when (provider.className) {
            PileWidgetReceiver::class.java.name -> ShelfKind.PILE
            ReleaseWidgetReceiver::class.java.name -> ShelfKind.RELEASES
            StatisticsWidgetReceiver::class.java.name -> ShelfKind.STATISTICS
            OverviewWidgetReceiver::class.java.name -> ShelfKind.OVERVIEW
            else -> return finish()
        }
        val choices = when (kind) {
            ShelfKind.READING -> return finish()
            ShelfKind.PILE -> arrayOf(L("Éventail"), L("Au hasard"))
            ShelfKind.RELEASES -> arrayOf(L("Compte à rebours"), L("Affiche"))
            ShelfKind.STATISTICS -> arrayOf(L("Par mois"), L("Mosaïque"))
            ShelfKind.OVERVIEW -> arrayOf(L("Lecture et pile à lire"), L("Découverte du mois"))
        }
        val glanceId = GlanceAppWidgetManager(this).getGlanceIdBy(id)
        fun save(second: Boolean) {
            lifecycleScope.launch {
                updateAppWidgetState(this@WidgetOptions, glanceId) {
                    it[secondStyle] = second
                }
                kind.widget().update(this@WidgetOptions, glanceId)
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
                finish()
            }
        }
        lifecycleScope.launch {
            val prefs = getAppWidgetState(this@WidgetOptions, PreferencesGlanceStateDefinition, glanceId)
            AlertDialog.Builder(this@WidgetOptions).setTitle(L("Style"))
                .setSingleChoiceItems(choices, if (prefs[secondStyle] == true) 1 else 0) { dialog, index ->
                    dialog.dismiss()
                    save(index == 1)
                }
                .setOnCancelListener { finish() }.show()
        }
    }
}
