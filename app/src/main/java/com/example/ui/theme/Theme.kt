package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary = PremiumGold,
    onPrimary = DeepNavy,
    primaryContainer = LuxuryGoldContainer,
    onPrimaryContainer = LightGold,
    secondary = LightGold,
    onSecondary = DeepNavy,
    secondaryContainer = BaseMidnightNavyCard,
    onSecondaryContainer = LightGold,
    tertiary = SuccessGreen,
    onTertiary = Color.White,
    background = DeepNavy,
    onBackground = AppWhite,
    surface = BaseMidnightNavyCard,
    onSurface = AppWhite,
    surfaceVariant = BaseMidnightNavySurface,
    onSurfaceVariant = BaseMutedText,
    outline = BaseMidnightNavyBorder,
    error = AlertRed,
    onError = Color.White
)

private val LightColorScheme = lightColorScheme(
    primary = PrimaryNavyBlue,
    onPrimary = AppWhite,
    primaryContainer = Color(0xFFF9EED4),
    onPrimaryContainer = PrimaryNavyBlue,
    secondary = PremiumGold,
    onSecondary = DeepNavy,
    secondaryContainer = Color(0xFFF0E5D0),
    onSecondaryContainer = DeepNavy,
    tertiary = SuccessGreen,
    onTertiary = Color.White,
    background = AppBackground,
    onBackground = BaseDarkText,
    surface = Color.White,
    onSurface = BaseDarkText,
    surfaceVariant = Color(0xFFEDF1F7),
    onSurfaceVariant = BaseLightMutedText,
    outline = Color(0xFFD6DCE7),
    error = AlertRed,
    onError = Color.White
)

@Composable
fun MyApplicationTheme(
    darkTheme: Boolean = false, // Default is Light Mode per specification
    dynamicColor: Boolean = false, // Keep Bombay Nest brand identity consistent
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
