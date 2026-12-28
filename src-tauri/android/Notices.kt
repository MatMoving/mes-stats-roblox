package com.matmoving.messtats

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicInteger

/** Les notifications d'Android : une par achat, et celle, discrète et permanente, qui autorise la surveillance. */
object Notices {
  const val WATCHING = 1

  /** Dans l'intention qui ouvre l'application : le jeu de la notification touchée. */
  const val GAME = "jeu"
  private const val SALES = "achats"
  private const val WATCH = "veille"
  private val next = AtomicInteger((System.currentTimeMillis() / 1000).toInt())

  private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)

  /** Le téléphone laisse-t-il Mes Stats afficher des notifications ? */
  fun allowed(context: Context): Boolean = manager(context).areNotificationsEnabled()

  fun channels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val sales = NotificationChannel(SALES, "Achats", NotificationManager.IMPORTANCE_HIGH)
    sales.description = "Une notification à chaque achat dans tes jeux"
    val watch = NotificationChannel(WATCH, "Surveillance en cours", NotificationManager.IMPORTANCE_MIN)
    watch.description = "Android l'exige pour surveiller quand l'application est fermée. Tu peux la masquer ici."
    watch.setShowBadge(false)
    manager(context).createNotificationChannel(sales)
    manager(context).createNotificationChannel(watch)
  }

  private fun builder(context: Context, channel: String): Notification.Builder {
    @Suppress("DEPRECATION")
    val made = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, channel) else Notification.Builder(context)
    return made.setSmallIcon(R.drawable.ic_mes_stats).setColor(0xFFF0A15A.toInt())
  }

  private fun open(context: Context, game: String): PendingIntent {
    val intent = Intent(context, MainActivity::class.java)
      .putExtra(GAME, game)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, game.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun watching(context: Context): Notification =
    builder(context, WATCH)
      .setContentTitle("Mes Stats surveille tes achats")
      .setContentText("Tu seras prévenu à chaque vente")
      .setContentIntent(open(context, ""))
      .setShowWhen(false)
      .setOngoing(true)
      .build()

  /** notice : { game, title, text, at }, préparé par src/veille.rs. */
  fun sale(context: Context, notice: JSONObject) {
    val text = notice.getString("text")
    val made = builder(context, SALES)
      .setContentTitle(notice.getString("title"))
      .setContentText(text)
      .setStyle(Notification.BigTextStyle().bigText(text))
      .setContentIntent(open(context, notice.getString("game")))
      .setWhen(notice.getLong("at") * 1000)
      .setShowWhen(true)
      .setAutoCancel(true)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      @Suppress("DEPRECATION")
      made.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL)
    }
    manager(context).notify(next.incrementAndGet(), made.build())
  }
}
