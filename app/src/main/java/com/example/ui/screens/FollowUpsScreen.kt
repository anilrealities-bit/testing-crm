package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.material3.TabRowDefaults.tabIndicatorOffset
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.*
import com.example.ui.CrmViewModel
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun FollowUpsScreen(
    viewModel: CrmViewModel
) {
    val leads by viewModel.allLeads.collectAsState()
    val currentUser by viewModel.currentUser.collectAsState()

    var selectedTab by remember { mutableStateOf(0) } // 0: Today's, 1: Overdue, 2: Upcoming, 3: Site Visits
    var activeCallLead by remember { mutableStateOf<Lead?>(null) }

    val now = System.currentTimeMillis()
    val endOfToday = now + 86400000L

    val isAgent = currentUser?.role == UserRole.SALES_AGENT
    val accessibleLeads = if (isAgent) leads.filter { it.assignedAgentId == currentUser?.userId } else leads

    val overdueFollowUps = accessibleLeads.filter {
        it.nextFollowUpDate in 1 until now && it.status != LeadStatus.CONVERTED && it.status != LeadStatus.LOST
    }
    val todayFollowUps = accessibleLeads.filter {
        it.nextFollowUpDate in now..endOfToday && it.status != LeadStatus.CONVERTED && it.status != LeadStatus.LOST
    }
    val upcomingFollowUps = accessibleLeads.filter {
        it.nextFollowUpDate > endOfToday && it.status != LeadStatus.CONVERTED && it.status != LeadStatus.LOST
    }
    val siteVisitLeads = accessibleLeads.filter { it.status == LeadStatus.SITE_VISIT }

    val displayedList = when (selectedTab) {
        0 -> todayFollowUps
        1 -> overdueFollowUps
        2 -> upcomingFollowUps
        else -> siteVisitLeads
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MidnightNavy)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp)
        ) {
            Spacer(modifier = Modifier.height(10.dp))

            Text(
                text = "FOLLOW-UP & SITE VISIT CALENDAR",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = LuxuryGold
            )
            Text(
                text = "Client negotiation reminders and inspection scheduling",
                style = MaterialTheme.typography.bodySmall,
                color = MutedText
            )

            Spacer(modifier = Modifier.height(12.dp))

            // Navigation Tabs
            TabRow(
                selectedTabIndex = selectedTab,
                containerColor = MidnightNavyCard,
                contentColor = LuxuryGold,
                indicator = { tabPositions ->
                    TabRowDefaults.SecondaryIndicator(
                        Modifier.tabIndicatorOffset(tabPositions[selectedTab]),
                        color = LuxuryGold
                    )
                }
            ) {
                Tab(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    text = { Text("Today (${todayFollowUps.size})", fontSize = 11.sp) }
                )
                Tab(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    text = { Text("Overdue (${overdueFollowUps.size})", fontSize = 11.sp, color = if (overdueFollowUps.isNotEmpty()) AlertRed else MutedText) }
                )
                Tab(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    text = { Text("Upcoming", fontSize = 11.sp) }
                )
                Tab(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    text = { Text("Site Visits (${siteVisitLeads.size})", fontSize = 11.sp) }
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            if (displayedList.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(imageVector = Icons.Default.CalendarMonth, contentDescription = null, tint = MutedText, modifier = Modifier.size(54.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("No follow-ups in this queue", color = CleanWhite, style = MaterialTheme.typography.titleMedium)
                        Text("All scheduled appointments are up to date.", color = MutedText, style = MaterialTheme.typography.bodySmall)
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 90.dp)
                ) {
                    items(displayedList, key = { it.id }) { lead ->
                        Card(
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp,
                                if (selectedTab == 1) AlertRed else MidnightNavyBorder
                            ),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = lead.clientName,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = CleanWhite
                                    )
                                    LeadStatusChip(status = lead.status)
                                }

                                Spacer(modifier = Modifier.height(4.dp))

                                Text(
                                    text = "${lead.configuration} in ${lead.preferredLocation} • Budget ${formatInr(lead.budget)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = LuxuryGoldLight
                                )

                                Spacer(modifier = Modifier.height(6.dp))

                                Text(
                                    text = "Scheduled Follow-Up: ${formatDate(lead.nextFollowUpDate)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (lead.nextFollowUpDate < now) AlertRed else LuxuryGold,
                                    fontWeight = FontWeight.Bold
                                )

                                if (lead.comments.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        text = lead.comments.lines().takeLast(2).joinToString("\n"),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CleanWhite.copy(alpha = 0.85f),
                                        fontSize = 11.sp
                                    )
                                }

                                Spacer(modifier = Modifier.height(10.dp))

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Agent: ${lead.assignedAgentName}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MutedText
                                    )

                                    Button(
                                        onClick = { activeCallLead = lead },
                                        colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen),
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    ) {
                                        Icon(imageVector = Icons.Default.Phone, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("Call Client", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    activeCallLead?.let { lead ->
        TelephonyBridgeDialog(
            lead = lead,
            isUnmaskedPermitted = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
            onDismiss = { activeCallLead = null },
            onCallFinished = { duration, notes, newStatus ->
                viewModel.logCallActivity(lead, duration, notes, newStatus)
                activeCallLead = null
            }
        )
    }
}
