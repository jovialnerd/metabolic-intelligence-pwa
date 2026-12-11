import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val siteOrigin = (findProperty("miSiteOrigin") as String).trimEnd('/')

// The signing key lives outside git, in <repo>/private/ (made on 2026-12-11; GitHub gets it from
// the MI_APP_* repository secrets). Without it the debug build falls back to Android's debug key.
val keyProps = rootProject.file((findProperty("miKeystoreProps") as String?) ?: "../private/mi-app-keystore.properties")
val runNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.intelisoftconsulting.mi"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.intelisoftconsulting.mi"
        minSdk = 28
        targetSdk = 35
        versionCode = runNumber
        versionName = "1.0.0"

        buildConfigField("String", "SITE_ORIGIN", "\"$siteOrigin\"")
        val q = "\\\""
        resValue(
            "string",
            "asset_statements",
            "[{${q}relation${q}: [${q}delegate_permission/common.handle_all_urls${q}], " +
                "${q}target${q}: {${q}namespace${q}: ${q}web${q}, ${q}site${q}: ${q}$siteOrigin${q}}}]",
        )
        resValue("string", "privacy_url", "$siteOrigin/privacy.html")
    }

    // Production opens the site root; staging opens /staging/ and installs beside it.
    flavorDimensions += "site"
    productFlavors {
        create("prod") {
            dimension = "site"
            buildConfigField("String", "LAUNCH_PATH", "\"/\"")
        }
        create("staging") {
            dimension = "site"
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
            buildConfigField("String", "LAUNCH_PATH", "\"/staging/\"")
        }
    }

    if (keyProps.exists()) {
        val p = Properties().apply { keyProps.inputStream().use { load(it) } }
        signingConfigs.create("app") {
            storeFile = keyProps.parentFile.resolve(p.getProperty("storeFile"))
            storePassword = p.getProperty("storePassword")
            keyAlias = p.getProperty("keyAlias")
            keyPassword = p.getProperty("keyPassword")
        }
    }

    buildTypes {
        getByName("debug") {
            if (keyProps.exists()) signingConfig = signingConfigs.getByName("app")
        }
        getByName("release") {
            isMinifyEnabled = false
            if (keyProps.exists()) signingConfig = signingConfigs.getByName("app")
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

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

kotlin {
    compilerOptions { jvmTarget.set(JvmTarget.JVM_17) }
}

dependencies {
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.browser:browser:1.10.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.0")
    testImplementation("junit:junit:4.13.2")
}
