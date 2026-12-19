# SDK Claude : Jackson utilise la réflexion sur les modèles
-keep class com.anthropic.** { *; }
-keep class com.fasterxml.jackson.** { *; }
-keepattributes Signature, *Annotation*, InnerClasses, EnclosingMethod
-dontwarn com.fasterxml.jackson.databind.ext.**
-dontwarn java.beans.**
-dontwarn org.slf4j.**
-dontwarn javax.annotation.**
-dontwarn kotlin.reflect.jvm.internal.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn io.swagger.v3.oas.annotations.**
-dontwarn com.github.victools.**
# SDK Meta
-keep class com.meta.wearable.** { *; }
-keep class com.facebook.** { *; }
-dontwarn com.google.auto.value.**
-dontwarn java.lang.reflect.AnnotatedType
