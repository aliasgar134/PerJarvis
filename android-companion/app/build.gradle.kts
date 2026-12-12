plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ai.jarvis.companion"
    compileSdk = 35

    defaultConfig {
        applicationId = "ai.jarvis.companion"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        val apiBase = providers.gradleProperty("jarvisApiBaseUrl").orElse("").get().trimEnd('/')
        require(apiBase.isBlank() || Regex("^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?$").matches(apiBase)) {
            "jarvisApiBaseUrl must be a clean HTTPS origin"
        }
        buildConfigField("String", "API_BASE_URL", "\"$apiBase\"")
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.10.1")
}
