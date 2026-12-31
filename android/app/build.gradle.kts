import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

/**
 * 正式上架签名凭据只从环境变量或 gitignored 的本地文件读取，绝不写入仓库：
 *   - 环境变量：TANGRAM_KEYSTORE_FILE / TANGRAM_KEYSTORE_PASSWORD / TANGRAM_KEY_ALIAS / TANGRAM_KEY_PASSWORD
 *   - 本地文件：app/signing.properties（参考 signing.properties.example），或 android/local.properties
 * 密钥文件默认放在 app/apkkey.jks，已被根目录 .gitignore 的 *.jks 忽略。
 */
fun readSigningProperties(): Properties {
    val result = Properties()
    listOf(file("signing.properties"), rootProject.file("local.properties")).forEach { propFile ->
        if (propFile.exists()) propFile.inputStream().use { result.load(it) }
    }
    return result
}

private val signingProps = readSigningProperties()
private fun signingValue(prop: String, env: String): String? =
    System.getenv(env)?.takeIf { it.isNotBlank() }
        ?: signingProps.getProperty(prop)?.takeIf { it.isNotBlank() }

private val releaseStoreFile = signingValue("tangram.keystore.file", "TANGRAM_KEYSTORE_FILE")?.let { file(it) }
private val releaseStorePassword = signingValue("tangram.keystore.password", "TANGRAM_KEYSTORE_PASSWORD")
private val releaseKeyAlias = signingValue("tangram.key.alias", "TANGRAM_KEY_ALIAS")
private val releaseKeyPassword = signingValue("tangram.key.password", "TANGRAM_KEY_PASSWORD")
private val hasReleaseSigning = releaseStoreFile != null && releaseStoreFile.exists() &&
    releaseStorePassword != null && releaseKeyAlias != null && releaseKeyPassword != null

/** 隐私政策 / 服务条款 / 帮助支持所在站点域名，可由 TANGRAM_SITE_URL 覆盖（如 GitHub Pages 地址） */
private val siteUrl = (System.getenv("TANGRAM_SITE_URL")?.takeIf { it.isNotBlank() }
    ?: signingProps.getProperty("tangram.site.url")?.takeIf { it.isNotBlank() }
    ?: "https://tangram-world.app").trimEnd('/')

android {
    namespace = "app.tangram.world"
    compileSdk = 37
    compileSdkMinor = 2

    defaultConfig {
        applicationId = "app.tangram.world"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "SITE_URL", "\"$siteUrl\"")
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = releaseStoreFile
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
                // AGP 9 起改用 enableV*Signing；v1/v2/v3 全开，兼容旧设备并满足 Play 上架要求
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        release {
            // 有正式凭据时用正式密钥；仅本地侧载且未配置凭据时才回退调试签名
            signingConfig = if (hasReleaseSigning) {
                signingConfigs.getByName("release")
            } else {
                logger.warn("未检测到正式签名凭据，release 包将使用 debug 签名（仅可用于本地侧载，不能上架 Play）")
                signingConfigs.getByName("debug")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.11.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.activity:activity-compose:1.12.1")
    implementation("androidx.core:core-ktx:1.19.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}

// 上架用的 AAB 必须使用正式签名：缺少凭据时直接失败，避免误把 debug 签名的包传到 Play Console
tasks.matching { it.name == "bundleRelease" }.configureEach {
    doFirst {
        check(hasReleaseSigning) {
            "缺少正式签名凭据，无法生成上架 AAB。请配置环境变量或 app/signing.properties（见 signing.properties.example）"
        }
    }
}
