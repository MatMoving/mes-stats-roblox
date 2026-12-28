# Noms appelés depuis l'extérieur du Kotlin : les fonctions écrites en Rust, et celles que la page appelle.
-keep class com.matmoving.messtats.Sales {
  native <methods>;
}
-keepclassmembers class com.matmoving.messtats.MainActivity$Bridge {
  @android.webkit.JavascriptInterface <methods>;
}
