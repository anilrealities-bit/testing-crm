package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.data.model.UserRole
import com.example.ui.CrmScreen
import com.example.ui.CrmViewModel
import com.example.ui.components.CrmBottomNav
import com.example.ui.components.LuxuryTopBar
import com.example.ui.screens.*
import com.example.ui.theme.MidnightNavy
import com.example.ui.theme.MyApplicationTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val viewModel: CrmViewModel = viewModel()
            val isDarkMode by viewModel.isDarkMode.collectAsStateWithLifecycle()
            MyApplicationTheme(darkTheme = isDarkMode) {
                BombayNestCrmApp(viewModel)
            }
        }
    }
}

@Composable
fun BombayNestCrmApp(viewModel: CrmViewModel) {
    val currentUser by viewModel.currentUser.collectAsStateWithLifecycle()
    val currentScreen by viewModel.currentScreen.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(snackbarMessage) {
        snackbarMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            viewModel.clearSnackbar()
        }
    }

    if (currentUser == null) {
        LoginScreen(
            viewModel = viewModel,
            onLoginSuccess = {
                // Screen is handled by ViewModel
            }
        )
    } else {
        val userRole = currentUser?.role ?: UserRole.SALES_AGENT

        // BackHandler: navigate back to Dashboard if in sub-screen
        val homeScreen = if (userRole == UserRole.ADMIN) CrmScreen.ADMIN_DASHBOARD else CrmScreen.AGENT_DASHBOARD
        BackHandler(enabled = currentScreen != homeScreen) {
            viewModel.navigateTo(homeScreen)
        }

        Scaffold(
            topBar = {
                LuxuryTopBar(viewModel = viewModel)
            },
            bottomBar = {
                CrmBottomNav(
                    currentScreen = currentScreen,
                    userRole = userRole,
                    onSelectScreen = { screen ->
                        viewModel.navigateTo(screen)
                    }
                )
            },
            snackbarHost = {
                SnackbarHost(hostState = snackbarHostState)
            },
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            containerColor = MaterialTheme.colorScheme.background
        ) { paddingValues ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .background(MaterialTheme.colorScheme.background)
            ) {
                AnimatedContent(
                    targetState = currentScreen,
                    transitionSpec = { fadeIn() togetherWith fadeOut() },
                    label = "crm_screen_transition"
                ) { targetScreen ->
                    when (targetScreen) {
                        CrmScreen.ADMIN_DASHBOARD -> AdminDashboardScreen(
                            viewModel = viewModel,
                            onNavigate = { viewModel.navigateTo(it) }
                        )
                        CrmScreen.AGENT_DASHBOARD -> AgentDashboardScreen(
                            viewModel = viewModel,
                            onNavigate = { viewModel.navigateTo(it) }
                        )
                        CrmScreen.INVENTORY -> InventoryScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.LEAD_PIPELINE -> LeadPipelineScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.WHATSAPP_INBOX -> WhatsAppInboxScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.TWO_HOUR_UPDATES -> TwoHourUpdateScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.FOLLOW_UPS -> FollowUpsScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.AGENT_MANAGEMENT -> AgentManagementScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.REPORTS_ANALYTICS -> ReportsAnalyticsScreen(
                            viewModel = viewModel
                        )
                        CrmScreen.MORE_SETTINGS -> MoreSettingsScreen(
                            viewModel = viewModel,
                            onNavigate = { viewModel.navigateTo(it) }
                        )
                    }
                }
            }
        }
    }
}
