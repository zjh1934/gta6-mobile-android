# GTA6 Mobile · Android CI 出包

标准 Android Gradle 工程（AGP 8.7.3 / Gradle 8.9）。**不手搓 AXML/DEX/签名**，
由 GitHub Actions runner 自带的 Android SDK（aapt2 / d8 / apksigner）产出可安装 APK。

- 工程：`android_app/`（WebView 壳 + 离线 assets）
- 签名：`android/debug.keystore`（与历史版本同签名，可覆盖安装）
- CI：`.github/workflows/gta6_android_ci.yml` → `assembleDebug` → SDK 工具强校验 → Release 直链

本机出包：`cd android_app && ./gradlew assembleDebug`

内容为 r102 亚洲女性装配体 + 街区分区 + 载具 + 任务计分 + 画质档 + 衣橱换装/染色 + 金币的
离线 WebView 可交互预览；**不是 Godot 运行时**。
