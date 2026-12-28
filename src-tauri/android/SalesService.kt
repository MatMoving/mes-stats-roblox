package com.matmoving.messtats

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** La surveillance écrite en Rust (src/veille.rs), la même que sur Windows. */
object Sales {
  init {
    System.loadLibrary("mes_stats_lib")
  }

  /** Lit les achats chez Roblox avec la clé du compte. Renvoie { state, notices }, en JSON. */
  external fun check(dir: String): String

  /** La notification du bouton « Envoyer un essai ». */
  external fun sample(): String
}

/**
 * Prévient à chaque achat, même quand l'application est fermée.
 *
 * Android ne laisse une application travailler fermée que par un « service au premier plan », avec une petite notification
 * permanente. Celui-ci a son propre processus, sans interface. Entre deux vérifications il ne fait rien et le téléphone dort :
 * une alarme le réveille, toutes les 30 secondes écran allumé, toutes les 2 minutes écran éteint.
 */
class SalesService : Service() {
  private val worker = Executors.newSingleThreadExecutor()
  private val busy = AtomicBoolean(false)

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    Notices.channels(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      startForeground(Notices.WATCHING, Notices.watching(this))
    } catch (e: RuntimeException) {
      // Android refuse parfois un démarrage en arrière-plan : la prochaine ouverture de l'application relancera la surveillance.
      Log.w(TAG, "Service refusé", e)
      stopSelf()
      return START_NOT_STICKY
    }
    if (busy.compareAndSet(false, true)) worker.execute { pass() }
    return START_STICKY
  }

  override fun onDestroy() {
    getSystemService(AlarmManager::class.java).cancel(again())
    worker.shutdown()
    super.onDestroy()
  }

  private fun pass() {
    val awake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MesStats:achats")
    awake.acquire(60_000)
    var state = "reseau"
    try {
      val report = JSONObject(Sales.check(dataDir.absolutePath))
      state = report.getString("state")
      val list = report.getJSONArray("notices")
      for (i in 0 until list.length()) Notices.sale(this, list.getJSONObject(i))
    } catch (e: Exception) {
      Log.w(TAG, "Vérification des achats", e)
    }
    busy.set(false)
    if (state == "arret") stopSelf() else sleep(state)
    if (awake.isHeld) awake.release()
  }

  private fun sleep(state: String) {
    val power = getSystemService(PowerManager::class.java)
    val pause = when {
      state != "ok" -> 180_000L // pas de réseau, ou un droit manque à la clé
      power.isPowerSaveMode -> 300_000L
      power.isInteractive -> 30_000L
      else -> 120_000L
    }
    val alarm = getSystemService(AlarmManager::class.java)
    val at = SystemClock.elapsedRealtime() + pause
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarm.canScheduleExactAlarms()) {
      alarm.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, again())
    } else {
      alarm.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, again())
    }
  }

  private fun again(): PendingIntent {
    val intent = Intent(this, SalesService::class.java)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      PendingIntent.getForegroundService(this, 0, intent, flags)
    } else {
      PendingIntent.getService(this, 0, intent, flags)
    }
  }

  companion object {
    private const val TAG = "MesStats"

    /** L'interface a-t-elle activé les notifications ? Elle l'écrit dans le fichier des comptes, sous « alert ». */
    private fun wanted(context: Context): Boolean =
      try {
        JSONObject(File(context.dataDir, "comptes.json").readText()).optJSONObject("alert")?.optBoolean("on") == true
      } catch (e: Exception) {
        false
      }

    /** Lance la surveillance si elle est activée et permise. Déjà lancée, elle vérifie tout de suite. */
    fun start(context: Context) {
      if (!wanted(context) || !Notices.allowed(context)) return
      val intent = Intent(context, SalesService::class.java)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
      } catch (e: RuntimeException) {
        Log.w(TAG, "Surveillance pas lancée", e)
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, SalesService::class.java))
    }
  }
}

/** Relance la surveillance quand le téléphone redémarre, et après une mise à jour de l'application. */
class StartReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      SalesService.start(context)
    }
  }
}
