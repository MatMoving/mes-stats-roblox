package com.matmoving.messtats

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject

/**
 * Place l'interface entre la barre d'état, l'encoche, la barre de navigation et le clavier, et lui donne de quoi régler les
 * notifications d'achat. Ce fichier remplace celui que Tauri génère (voir .github/scripts/preparer-android.sh) : selon la
 * version d'Android System WebView, la page ne connaît pas toujours ces marges.
 */
class MainActivity : TauriActivity() {
  /** Le jeu de la notification touchée, jusqu'à ce que la page vienne le chercher. */
  @Volatile
  private var asked = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    val bars = SystemBarStyle.dark(Color.TRANSPARENT) // icônes claires sur fond sombre
    enableEdgeToEdge(bars, bars)
    if (savedInstanceState == null) remember(intent)
    super.onCreate(savedInstanceState)

    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(Color.parseColor("#14100E"))
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val edges = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(edges.left, edges.top, edges.right, edges.bottom)
      WindowInsetsCompat.CONSUMED
    }
    Notices.channels(this)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    remember(intent)
  }

  /** Rouverte depuis la liste des applications récentes, l'application reçoit encore l'ancienne intention : on l'ignore. */
  private fun remember(intent: Intent?) {
    if (intent == null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    asked = intent.getStringExtra(Notices.GAME) ?: ""
  }

  /** À chaque retour dans l'application : relance la surveillance si Android l'avait arrêtée. */
  override fun onResume() {
    super.onResume()
    SalesService.start(this)
  }

  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    webView.addJavascriptInterface(Bridge(), "MesStatsAndroid")
  }

  /** Ce que la page peut demander (ui/js/core/bridge.js, « alerts »). Elle ne contient que l'interface de l'application. */
  inner class Bridge {
    @JavascriptInterface
    fun state(): String {
      val free = getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)
      return JSONObject().put("allowed", Notices.allowed(this@MainActivity)).put("battery", free).toString()
    }

    /** Le réglage vient d'être écrit dans le fichier des comptes : on demande l'autorisation s'il la faut, puis on lance ou on arrête. */
    @JavascriptInterface
    fun turn(on: Boolean) = runOnUiThread {
      if (!on) {
        SalesService.stop(this@MainActivity)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !Notices.allowed(this@MainActivity)) {
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) { SalesService.start(this@MainActivity) }
      } else {
        SalesService.start(this@MainActivity)
      }
    }

    /** Le fond choisi dans les réglages, pour les bandes autour de la page. */
    @JavascriptInterface
    fun color(hex: String) {
      val shade = runCatching { Color.parseColor(hex) }.getOrNull() ?: return
      runOnUiThread { findViewById<View>(android.R.id.content).setBackgroundColor(shade) }
    }

    @JavascriptInterface
    fun test() = Notices.sale(this@MainActivity, JSONObject(Sales.sample()))

    @JavascriptInterface
    fun settings() {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
      }
      show(intent)
    }

    /** Android demande : « Laisser l'application toujours fonctionner en arrière-plan ? » */
    @SuppressLint("BatteryLife")
    @JavascriptInterface
    fun battery() = show(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))

    @JavascriptInterface
    fun asked(): String {
      val game = asked
      asked = ""
      return game
    }

    private fun show(intent: Intent) = runOnUiThread {
      try {
        startActivity(intent)
      } catch (e: RuntimeException) {
        startActivity(Intent(Settings.ACTION_SETTINGS)) // écran absent sur ce téléphone
      }
    }
  }
}
