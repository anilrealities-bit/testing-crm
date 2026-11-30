package com.example.ui.components

import androidx.compose.animation.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.*
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.model.*
import com.example.ui.CrmScreen
import com.example.ui.CrmViewModel
import com.example.ui.theme.*
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.*

fun formatInr(amount: Double): String {
    return when {
        amount >= 10000000.0 -> String.format(Locale.US, "₹ %.2f Cr", amount / 10000000.0)
        amount >= 100000.0 -> String.format(Locale.US, "₹ %.2f L", amount / 100000.0)
        amount > 0 -> {
            val nf = NumberFormat.getCurrencyInstance(Locale("en", "IN"))
            nf.maximumFractionDigits = 0
            nf.format(amount)
        }
        else -> "₹ 0"
    }
}

fun formatDate(timestamp: Long): String {
    if (timestamp <= 0L) return "N/A"
    val sdf = SimpleDateFormat("dd MMM, hh:mm a", Locale.getDefault())
    return sdf.format(Date(timestamp))
}

@Composable
fun LuxuryTopBar(
    viewModel: CrmViewModel,
    onMenuClick: () -> Unit = {}
) {
    val currentUser by viewModel.currentUser.collectAsState()
    val allUsers by viewModel.allUsers.collectAsState()
    var showUserMenu by remember { mutableStateOf(false) }

    Surface(
        color = PrimaryNavyBlue,
        tonalElevation = 6.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.fillMaxWidth().statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFF0C2B59))
                            .border(1.dp, PremiumGold.copy(alpha = 0.6f), RoundedCornerShape(10.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.bnr_crest_gold_clean),
                            contentDescription = "Bombay Nest Realities Emblem",
                            modifier = Modifier.size(34.dp),
                            contentScale = ContentScale.Fit
                        )
                    }

                    Spacer(modifier = Modifier.width(12.dp))

                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "BOMBAY NEST ",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                letterSpacing = 1.2.sp
                            )
                            Text(
                                text = "REALITIES",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = PremiumGold,
                                letterSpacing = 1.2.sp
                            )
                        }
                        Text(
                            text = "South Mumbai Real Estate CRM",
                            style = MaterialTheme.typography.labelSmall,
                            color = MutedText,
                            letterSpacing = 0.5.sp,
                            fontSize = 9.sp
                        )
                    }
                }

                // Top Bar Actions: Settings Icon & User Profile Pill
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = { viewModel.navigateTo(CrmScreen.MORE_SETTINGS) },
                        modifier = Modifier.testTag("top_bar_settings_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = "Settings",
                            tint = PremiumGold,
                            modifier = Modifier.size(22.dp)
                        )
                    }

                    Spacer(modifier = Modifier.width(4.dp))

                    // Active User Pill with Switcher
                    currentUser?.let { user ->
                        Box {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = if (user.role == UserRole.ADMIN) LuxuryGoldContainer else Color(0xFF0C2B59),
                                border = BorderStroke(
                                    1.dp,
                                    if (user.role == UserRole.ADMIN) LuxuryGold else MidnightNavyBorder
                                ),
                                modifier = Modifier
                                    .clickable { showUserMenu = true }
                                    .testTag("user_profile_pill")
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(22.dp)
                                            .clip(CircleShape)
                                            .background(if (user.role == UserRole.ADMIN) LuxuryGold else SuccessGreen),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = user.name.take(1),
                                            style = MaterialTheme.typography.labelSmall,
                                            fontWeight = FontWeight.Bold,
                                            color = MidnightNavyDark
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Column {
                                        Text(
                                            text = user.name.split(" ").first(),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = CleanWhite,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = if (user.role == UserRole.ADMIN) "Admin / Owner" else "Sales Agent",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = LuxuryGold,
                                            fontSize = 9.sp
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Icon(
                                        imageVector = Icons.Default.ArrowDropDown,
                                        contentDescription = "Switch User",
                                        tint = LuxuryGold,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }

                            // Switch Session Dropdown Menu
                            DropdownMenu(
                                expanded = showUserMenu,
                                onDismissRequest = { showUserMenu = false },
                                modifier = Modifier.background(MidnightNavySurface)
                            ) {
                                Text(
                                    text = "SETTINGS & SESSIONS",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = LuxuryGold,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                                )
                                HorizontalDivider(color = MidnightNavyBorder)

                                DropdownMenuItem(
                                    text = {
                                        Column {
                                            Text("Settings & Theme", color = CleanWhite, fontWeight = FontWeight.SemiBold)
                                            Text(
                                                text = if (viewModel.isDarkMode.collectAsState().value) "Theme: Dark Mode" else "Theme: Light Mode (Default)",
                                                color = LuxuryGold,
                                                style = MaterialTheme.typography.labelSmall
                                            )
                                        }
                                    },
                                    onClick = {
                                        viewModel.navigateTo(CrmScreen.MORE_SETTINGS)
                                        showUserMenu = false
                                    },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.Default.Tune,
                                            contentDescription = "Settings",
                                            tint = LuxuryGold
                                        )
                                    },
                                    modifier = Modifier.testTag("menu_settings_item")
                                )

                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            text = if (viewModel.isDarkMode.collectAsState().value) "Switch to Light Mode" else "Switch to Dark Mode",
                                            color = CleanWhite
                                        )
                                    },
                                    onClick = {
                                        viewModel.toggleTheme()
                                        showUserMenu = false
                                    },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = if (viewModel.isDarkMode.collectAsState().value) Icons.Default.LightMode else Icons.Default.DarkMode,
                                            contentDescription = "Toggle Theme",
                                            tint = LuxuryGold
                                        )
                                    },
                                    modifier = Modifier.testTag("menu_toggle_theme")
                                )

                                HorizontalDivider(color = MidnightNavyBorder)

                                Text(
                                    text = "SWITCH USER ROLE",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MutedText,
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                                )
                                allUsers.forEach { u ->
                                    DropdownMenuItem(
                                        text = {
                                            Column {
                                                Text(
                                                    text = u.name,
                                                    color = CleanWhite,
                                                    fontWeight = FontWeight.Medium
                                                )
                                                Text(
                                                    text = "${u.role} • ${u.userId}",
                                                    color = MutedText,
                                                    style = MaterialTheme.typography.labelSmall
                                                )
                                            }
                                        },
                                        onClick = {
                                            viewModel.switchUser(u)
                                            showUserMenu = false
                                        },
                                        leadingIcon = {
                                            Icon(
                                                imageVector = if (u.role == UserRole.ADMIN) Icons.Default.AdminPanelSettings else Icons.Default.Person,
                                                contentDescription = null,
                                                tint = if (u.role == UserRole.ADMIN) LuxuryGold else SuccessGreen
                                            )
                                        }
                                    )
                                }
                                HorizontalDivider(color = MidnightNavyBorder)
                                DropdownMenuItem(
                                    text = { Text("Log Out", color = AlertRed) },
                                    onClick = {
                                        viewModel.logout()
                                        showUserMenu = false
                                    },
                                    leadingIcon = {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Filled.Logout,
                                            contentDescription = "Logout",
                                            tint = AlertRed
                                        )
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun TwoHourComplianceBanner(
    isOverdue: Boolean,
    minutesUntilUpdate: Long,
    onTakeAction: () -> Unit
) {
    if (isOverdue) {
        Surface(
            color = AlertRed.copy(alpha = 0.95f),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable { onTakeAction() }
                .testTag("mandatory_update_overdue_banner")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Default.Warning,
                    contentDescription = "Warning",
                    tint = Color.White,
                    modifier = Modifier.size(24.dp)
                )
                Spacer(modifier = Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "MANDATORY 2-HOUR UPDATE OVERDUE!",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Text(
                        text = "CRM features restricted. Tap to log immediate activity update.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.9f)
                    )
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    } else if (minutesUntilUpdate <= 30) {
        Surface(
            color = WarningAmber.copy(alpha = 0.2f),
            border = BorderStroke(1.dp, WarningAmber),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 6.dp)
                .clip(RoundedCornerShape(12.dp))
                .clickable { onTakeAction() }
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Default.Timer,
                    contentDescription = "Timer",
                    tint = WarningAmber,
                    modifier = Modifier.size(20.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = "Next 2-Hour Lead Update due in $minutesUntilUpdate min",
                    style = MaterialTheme.typography.bodySmall,
                    color = CleanWhite,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = "Update Now",
                    style = MaterialTheme.typography.labelSmall,
                    color = LuxuryGold,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
fun LuxuryStatCard(
    title: String,
    value: String,
    subtitle: String = "",
    icon: ImageVector,
    iconColor: Color = LuxuryGold,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null
) {
    Card(
        modifier = modifier
            .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(iconColor.copy(alpha = 0.15f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = iconColor,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = value,
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            if (subtitle.isNotBlank()) {
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = iconColor,
                    fontSize = 11.sp
                )
            }
        }
    }
}

@Composable
fun LeadStatusChip(status: LeadStatus) {
    val (bgColor, textColor) = when (status) {
        LeadStatus.NEW -> Pair(InfoBlue.copy(alpha = 0.2f), InfoBlue)
        LeadStatus.CONTACTED -> Pair(WarningAmber.copy(alpha = 0.2f), WarningAmber)
        LeadStatus.INTERESTED -> Pair(LuxuryGold.copy(alpha = 0.2f), LuxuryGold)
        LeadStatus.SITE_VISIT -> Pair(Color(0xFF9B51E0).copy(alpha = 0.2f), Color(0xFFBB6BD9))
        LeadStatus.NEGOTIATION -> Pair(Color(0xFFFF9800).copy(alpha = 0.2f), Color(0xFFFFB74D))
        LeadStatus.CONVERTED -> Pair(SuccessGreen.copy(alpha = 0.2f), SuccessGreen)
        LeadStatus.LOST -> Pair(AlertRed.copy(alpha = 0.2f), AlertRed)
    }

    Surface(
        color = bgColor,
        shape = RoundedCornerShape(6.dp),
        border = BorderStroke(0.5.dp, textColor.copy(alpha = 0.5f))
    ) {
        Text(
            text = status.name.replace("_", " "),
            color = textColor,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
fun PropertyCategoryChip(category: PropertyCategory) {
    Surface(
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(6.dp),
        border = BorderStroke(1.dp, PremiumGold.copy(alpha = 0.4f))
    ) {
        Text(
            text = category.name,
            color = PremiumGold,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
fun CrmBottomNav(
    currentScreen: CrmScreen,
    userRole: UserRole,
    onSelectScreen: (CrmScreen) -> Unit
) {
    val isDark = MaterialTheme.colorScheme.background == DeepNavy
    val selectedIndicator = if (isDark) PremiumGold else PrimaryNavyBlue
    val selectedIcon = if (isDark) DeepNavy else Color.White
    val selectedText = if (isDark) PremiumGold else PrimaryNavyBlue
    val unselectedColor = MaterialTheme.colorScheme.onSurfaceVariant

    NavigationBar(
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        tonalElevation = 8.dp,
        modifier = Modifier.navigationBarsPadding()
    ) {
        if (userRole == UserRole.ADMIN) {
            NavigationBarItem(
                selected = currentScreen == CrmScreen.ADMIN_DASHBOARD,
                onClick = { onSelectScreen(CrmScreen.ADMIN_DASHBOARD) },
                icon = {
                    Icon(
                        imageVector = if (currentScreen == CrmScreen.ADMIN_DASHBOARD) Icons.Default.Dashboard else Icons.Outlined.Dashboard,
                        contentDescription = "Dashboard"
                    )
                },
                label = { Text("Dashboard", fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = selectedIcon,
                    selectedTextColor = selectedText,
                    indicatorColor = selectedIndicator,
                    unselectedIconColor = unselectedColor,
                    unselectedTextColor = unselectedColor
                )
            )
        } else {
            NavigationBarItem(
                selected = currentScreen == CrmScreen.AGENT_DASHBOARD,
                onClick = { onSelectScreen(CrmScreen.AGENT_DASHBOARD) },
                icon = {
                    Icon(
                        imageVector = if (currentScreen == CrmScreen.AGENT_DASHBOARD) Icons.Default.Home else Icons.Outlined.Home,
                        contentDescription = "My Hub"
                    )
                },
                label = { Text("My Hub", fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = selectedIcon,
                    selectedTextColor = selectedText,
                    indicatorColor = selectedIndicator,
                    unselectedIconColor = unselectedColor,
                    unselectedTextColor = unselectedColor
                )
            )
        }

        NavigationBarItem(
            selected = currentScreen == CrmScreen.INVENTORY,
            onClick = { onSelectScreen(CrmScreen.INVENTORY) },
            icon = {
                Icon(
                    imageVector = if (currentScreen == CrmScreen.INVENTORY) Icons.Default.Apartment else Icons.Outlined.Apartment,
                    contentDescription = "Inventory"
                )
            },
            label = { Text("Inventory", fontSize = 10.sp) },
            colors = NavigationBarItemDefaults.colors(
                selectedIconColor = selectedIcon,
                selectedTextColor = selectedText,
                indicatorColor = selectedIndicator,
                unselectedIconColor = unselectedColor,
                unselectedTextColor = unselectedColor
            )
        )

        NavigationBarItem(
            selected = currentScreen == CrmScreen.LEAD_PIPELINE,
            onClick = { onSelectScreen(CrmScreen.LEAD_PIPELINE) },
            icon = {
                Icon(
                    imageVector = if (currentScreen == CrmScreen.LEAD_PIPELINE) Icons.Default.FilterList else Icons.Outlined.FilterList,
                    contentDescription = "Pipeline"
                )
            },
            label = { Text("Leads", fontSize = 10.sp) },
            colors = NavigationBarItemDefaults.colors(
                selectedIconColor = selectedIcon,
                selectedTextColor = selectedText,
                indicatorColor = selectedIndicator,
                unselectedIconColor = unselectedColor,
                unselectedTextColor = unselectedColor
            )
        )

        if (userRole == UserRole.ADMIN) {
            NavigationBarItem(
                selected = currentScreen == CrmScreen.REPORTS_ANALYTICS,
                onClick = { onSelectScreen(CrmScreen.REPORTS_ANALYTICS) },
                icon = {
                    Icon(
                        imageVector = if (currentScreen == CrmScreen.REPORTS_ANALYTICS) Icons.Default.Assessment else Icons.Outlined.Assessment,
                        contentDescription = "Reports"
                    )
                },
                label = { Text("Reports", fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = selectedIcon,
                    selectedTextColor = selectedText,
                    indicatorColor = selectedIndicator,
                    unselectedIconColor = unselectedColor,
                    unselectedTextColor = unselectedColor
                )
            )
        } else {
            NavigationBarItem(
                selected = currentScreen == CrmScreen.TWO_HOUR_UPDATES,
                onClick = { onSelectScreen(CrmScreen.TWO_HOUR_UPDATES) },
                icon = {
                    Icon(
                        imageVector = Icons.Default.AccessTime,
                        contentDescription = "2h Updates"
                    )
                },
                label = { Text("2h Update", fontSize = 10.sp) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = selectedIcon,
                    selectedTextColor = selectedText,
                    indicatorColor = selectedIndicator,
                    unselectedIconColor = unselectedColor,
                    unselectedTextColor = unselectedColor
                )
            )
        }

        // More Tab (Settings, Theme, WA Inbox, Follow-ups, Profile)
        NavigationBarItem(
            selected = currentScreen == CrmScreen.MORE_SETTINGS,
            onClick = { onSelectScreen(CrmScreen.MORE_SETTINGS) },
            icon = {
                Icon(
                    imageVector = if (currentScreen == CrmScreen.MORE_SETTINGS) Icons.Default.Menu else Icons.Outlined.Menu,
                    contentDescription = "More"
                )
            },
            label = { Text("More", fontSize = 10.sp) },
            colors = NavigationBarItemDefaults.colors(
                selectedIconColor = selectedIcon,
                selectedTextColor = selectedText,
                indicatorColor = selectedIndicator,
                unselectedIconColor = unselectedColor,
                unselectedTextColor = unselectedColor
            ),
            modifier = Modifier.testTag("nav_more_settings")
        )
    }
}
