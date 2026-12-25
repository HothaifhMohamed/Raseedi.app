# Project-specific ProGuard / R8 rules for Raseedi Android release builds.

# Preserve source/line info for crash diagnostics without blocking optimization.
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep MainActivity and WebView JS bridge methods intact.
-keep public class com.raseedi.app.MainActivity { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Capacitor core bridge & plugins discovered via reflection from capacitor.plugins.json.
-keep public class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep @interface com.getcapacitor.annotation.** { *; }
-keep @interface com.getcapacitor.PluginMethod { *; }

# Keep biometric plugin entry points.
-keep public class ee.forgr.biometric.** { *; }

# Keep Google Mobile Ads WebView registration API intact.
-keep public class com.google.android.gms.ads.MobileAds { *; }
-dontwarn com.google.android.gms.ads.**
-dontwarn com.google.firebase.messaging.**
