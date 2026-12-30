# JNA and the uniffi bindings are reached by reflection from native code.
-keep class com.sun.jna.** { *; }
-keepclassmembers class * extends com.sun.jna.** { public *; }
-keep class computer.iroh.** { *; }
-dontwarn java.awt.**
