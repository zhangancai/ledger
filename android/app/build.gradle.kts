plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.tingzhang.ledger"
    compileSdk = 35

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.tingzhang.ledger"
        minSdk = 29
        targetSdk = 35
        versionCode = 201
        versionName = "2.0.1"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}

/** 构建前把仓库 www/ 同步到 app/src/main/assets/www */
tasks.register<Copy>("syncWwwAssets") {
    from(rootProject.file("../www"))
    into(layout.projectDirectory.dir("src/main/assets/www"))
    exclude("**/.DS_Store")
}

tasks.named("preBuild").configure {
    dependsOn("syncWwwAssets")
}
