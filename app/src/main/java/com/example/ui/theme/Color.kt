package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color

// Bombay Nest Realities Official Brand Colors
val PrimaryNavyBlue = Color(0xFF071F43)
val DeepNavy = Color(0xFF061832)
val PremiumGold = Color(0xFFD9A441)
val LightGold = Color(0xFFF3C66A)
val AppWhite = Color(0xFFFFFFFF)
val AppBackground = Color(0xFFF7F8FA)

// Base static palette tokens used by Theme.kt
val BaseMidnightNavy = PrimaryNavyBlue
val BaseDeepNavy = DeepNavy
val BaseMidnightNavySurface = Color(0xFF0C2B59)
val BaseMidnightNavyCard = Color(0xFF0A254D)
val BaseMidnightNavyBorder = Color(0xFF183C6E)

val LuxuryGold = PremiumGold
val LuxuryGoldLight = LightGold
val LuxuryGoldDark = Color(0xFFB8852B)
val LuxuryGoldContainer = Color(0xFF2E2412)

val BaseDarkText = Color(0xFF1E2837)
val BaseMutedText = Color(0xFF8697AB)
val BaseLightMutedText = Color(0xFF56677C)

// Dynamic theme-adaptive color accessors across all screens
val MidnightNavy: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.background

val MidnightNavyDark: Color
    @Composable
    @ReadOnlyComposable
    get() = DeepNavy

val MidnightNavySurface: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.surfaceVariant

val MidnightNavyCard: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.surface

val MidnightNavyBorder: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.outline

val CleanWhite: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurface

val DarkText: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurface

val MutedText: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurfaceVariant

val LightMutedText: Color
    @Composable
    @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurfaceVariant

val SuccessGreen = Color(0xFF219653)
val SuccessGreenLight = Color(0xFF27AE60)
val AlertRed = Color(0xFFD64545)
val AlertRedLight = Color(0xFFEB5757)
val WarningAmber = Color(0xFFF2994A)
val InfoBlue = Color(0xFF2F80ED)
