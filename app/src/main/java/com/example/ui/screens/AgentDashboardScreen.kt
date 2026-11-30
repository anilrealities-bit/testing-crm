package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.*
import com.example.ui.CrmScreen
import com.example.ui.CrmViewModel
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun AgentDashboardScreen(
    viewModel: CrmViewModel,
    onNavigate: (CrmScreen) -> Unit
) {
    val currentUser by viewModel.currentUser.collectAsState()
    val leads by viewModel.allLeads.collectAsState()
    val isTwoHourOverdue by viewModel.isTwoHourUpdateOverdue.collectAsState()
    val minutesUntilUpdate by viewModel.minutesUntilUpdate.collectAsState()
    val todayAttendance by viewModel.todayAttendance.collectAsState()

    val agentId = currentUser?.userId ?: ""
    val myLeads = leads.filter { it.assignedAgentId == agentId }
    val siteVisitCount = myLeads.count { it.status == LeadStatus.SITE_VISIT }
    val negotiationCount = myLeads.count { it.status == LeadStatus.NEGOTIATION }
    val convertedCount = myLeads.count { it.status == LeadStatus.CONVERTED }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(top = 16.dp, bottom = 96.dp)
    ) {
        // Two-Hour Compliance Status (Clean minimal alert)
        if (isTwoHourOverdue || minutesUntilUpdate < 60) {
            item {
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (isTwoHourOverdue) AlertRed.copy(alpha = 0.12f) else LuxuryGold.copy(alpha = 0.12f)
                    ),
                    border = androidx.compose.foundation.BorderStroke(
                        1.dp,
                        if (isTwoHourOverdue) AlertRed else LuxuryGold
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onNavigate(CrmScreen.TWO_HOUR_UPDATES) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Default.Schedule,
                                contentDescription = null,
                                tint = if (isTwoHourOverdue) AlertRed else LuxuryGold,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = if (isTwoHourOverdue) "Mandatory update overdue" else "Update due in ${minutesUntilUpdate}m",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = if (isTwoHourOverdue) AlertRed else LuxuryGold
                            )
                        }
                        Text(
                            text = "Log Now",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (isTwoHourOverdue) AlertRed else LuxuryGold
                        )
                    }
                }
            }
        }

        // Essential 4 KPIs
        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    LuxuryStatCard(
                        title = "MY LEADS",
                        value = myLeads.size.toString(),
                        subtitle = "Active clients",
                        icon = Icons.Default.AssignmentInd,
                        iconColor = LuxuryGold,
                        modifier = Modifier.weight(1f).testTag("kpi_agent_leads"),
                        onClick = { onNavigate(CrmScreen.LEAD_PIPELINE) }
                    )
                    LuxuryStatCard(
                        title = "SITE VISITS",
                        value = siteVisitCount.toString(),
                        subtitle = "Scheduled",
                        icon = Icons.Default.Visibility,
                        iconColor = Color(0xFFBB6BD9),
                        modifier = Modifier.weight(1f).testTag("kpi_agent_visits"),
                        onClick = { onNavigate(CrmScreen.FOLLOW_UPS) }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    LuxuryStatCard(
                        title = "NEGOTIATIONS",
                        value = negotiationCount.toString(),
                        subtitle = "Active deals",
                        icon = Icons.Default.Handshake,
                        iconColor = Color(0xFFFF9800),
                        modifier = Modifier.weight(1f).testTag("kpi_agent_negotiations"),
                        onClick = { onNavigate(CrmScreen.LEAD_PIPELINE) }
                    )
                    LuxuryStatCard(
                        title = "CLOSED WON",
                        value = convertedCount.toString(),
                        subtitle = "Completed",
                        icon = Icons.Default.CheckCircle,
                        iconColor = SuccessGreen,
                        modifier = Modifier.weight(1f).testTag("kpi_agent_closed"),
                        onClick = { onNavigate(CrmScreen.REPORTS_ANALYTICS) }
                    )
                }
            }
        }

        // Clock In / Out Bar
        item {
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "Daily Attendance",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (todayAttendance == null) "Not clocked in yet"
                            else if (todayAttendance?.clockOutTime == null) "Clocked In • Shift in progress"
                            else "Shift completed",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (todayAttendance == null) {
                        Button(
                            onClick = { viewModel.clockIn() },
                            colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("clock_in_button")
                        ) {
                            Text("Clock In", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    } else if (todayAttendance?.clockOutTime == null) {
                        OutlinedButton(
                            onClick = { viewModel.clockOut() },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = AlertRed),
                            border = androidx.compose.foundation.BorderStroke(1.dp, AlertRed),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("clock_out_button")
                        ) {
                            Text("Clock Out", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    }
                }
            }
        }

        // My Priority Leads
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "My Assigned Leads",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "View All (${myLeads.size})",
                    style = MaterialTheme.typography.bodySmall,
                    color = LuxuryGold,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clickable { onNavigate(CrmScreen.LEAD_PIPELINE) }
                )
            }
        }

        items(myLeads.take(4)) { lead ->
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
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
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        LeadStatusChip(lead.status)
                    }
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "${lead.preferredLocation} • ${formatInr(lead.budget)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}
