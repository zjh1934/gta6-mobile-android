// 标准 Android 应用模块：由 AGP + aapt2 + d8 + apksigner 产出可安装 APK
plugins { id("com.android.application") }

android {
    namespace = "com.yuanbao.avatardressup"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.yuanbao.avatardressup"
        minSdk = 21
        targetSdk = 35
        versionCode = 4
        versionName = "0.1.0-gta6-r146"
    }

    // 复用工程自带 debug.keystore，保证与历史版本同签名、可覆盖安装
    signingConfigs {
        create("gta6") {
            storeFile = file("../../android/debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }
    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("gta6") }
        getByName("release") { signingConfig = signingConfigs.getByName("gta6"); isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// r146：JVM 单元测试（敌人 FSM / 任务链 / 包内数据契约）
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
