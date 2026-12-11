import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val siteOrigin = (findProperty("miSiteOrigin") as String).trimEnd('/')
val launchPath = findProperty("miLaunchPath") as String

// The signing key lives outside git, in <repo>/private/. Without it the build falls back to
// Android's debug key, whose fingerprint changes from machine to machine.
val keyProps = rootProject.file((findProperty("miKeystoreProps") as String?) ?: "../private/mi-spike-keystore.properties")

android {
    namespace = "com.intelisoftconsulting.mi.spike"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.intelisoftconsulting.mi.spike"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"

        buildConfigField("String", "SITE_ORIGIN", "\"$siteOrigin\"")
        buildConfigField("String", "LAUNCH_PATH", "\"$launchPath\"")
        val q = "\\\""
        resValue(
            "string",
            "asset_statements",
            "[{${q}relation${q}: [${q}delegate_permission/common.handle_all_urls${q}], " +
                "${q}target${q}: {${q}namespace${q}: ${q}web${q}, ${q}site${q}: ${q}$siteOrigin${q}}}]",
        )
    }

    if (keyProps.exists()) {
        val p = Properties().apply { keyProps.inputStream().use { load(it) } }
        signingConfigs.create("spike") {
            storeFile = keyProps.parentFile.resolve(p.getProperty("storeFile"))
            storePassword = p.getProperty("storePassword")
            keyAlias = p.getProperty("keyAlias")
            keyPassword = p.getProperty("keyPassword")
        }
    }

    buildTypes {
        getByName("debug") {
            if (keyProps.exists()) signingConfig = signingConfigs.getByName("spike")
        }
        getByName("release") {
            isMinifyEnabled = false
            if (keyProps.exists()) signingConfig = signingConfigs.getByName("spike")
        }
    }

    buildFeatures {
        buildConfig = true
        resValues = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.browser:browser:1.10.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.0")
}
