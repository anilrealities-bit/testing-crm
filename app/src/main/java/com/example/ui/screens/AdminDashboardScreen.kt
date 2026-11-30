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
import com.example.ui.CrmScreen
import com.example.ui.CrmViewModel
import com.example.ui.components.*
import com.example.ui.theme.*
import java.util.*

@Composable
fun AdminDashboardScreen(
    viewModel: CrmViewModel,
    onNavigate: (CrmScreen) -> Unit
) {
    val properties by viewModel.allProperties.collectAsState()
    val leads by viewModel.allLeads.collectAsState()
    val agents by viewModel.activeAgents.collectAsState()

    // Essential Metrics Calculations
    val totalLeads = leads.size
    val todayMs = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
    }.timeInMillis
    val todayLeads = leads.count { it.createdAt >= todayMs }
    val activeInventory = properties.count { it.availabilityStatus != PropertyAvailability.ARCHIVED }
    val availableProperties = properties.count { it.availabilityStatus == PropertyAvailability.AVAILABLE }
    val siteVisits = leads.count { it.status == LeadStatus.SITE_VISIT }
    val totalBrokerage = leads.filter { it.status == LeadStatus.CONVERTED }.sumOf { it.closedBrokerage }

    val urgentLeads = leads.filter { it.status != LeadStatus.CONVERTED && it.status != LeadStatus.LOST }.take(3)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(top = 16.dp, bottom = 96.dp)
    ) {
        // Essential 4-KPI Grid
        item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    LuxuryStatCard(
                        title = "TOTAL LEADS",
                        value = totalLeads.toString(),
                        subtitle = if (todayLeads > 0) "+$todayLeads today" else "All active",
                        icon = Icons.Default.Groups,
                        iconColor = LuxuryGold,
                        modifier = Modifier.weight(1f).testTag("kpi_total_leads"),
                        onClick = { onNavigate(CrmScreen.LEAD_PIPELINE) }
                    )
                    LuxuryStatCard(
                        title = "ACTIVE INVENTORY",
                        value = activeInventory.toString(),
                        subtitle = "$availableProperties Available",
                        icon = Icons.Default.Apartment,
                        iconColor = SuccessGreen,
                        modifier = Modifier.weight(1f).testTag("kpi_active_inventory"),
                        onClick = { onNavigate(CrmScreen.INVENTORY) }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    LuxuryStatCard(
                        title = "SITE VISITS",
                        value = siteVisits.toString(),
                        subtitle = "Scheduled visits",
                        icon = Icons.Default.Visibility,
                        iconColor = Color(0xFFBB6BD9),
                        modifier = Modifier.weight(1f).testTag("kpi_site_visits"),
                        onClick = { onNavigate(CrmScreen.FOLLOW_UPS) }
                    )
                    LuxuryStatCard(
                        title = "BROKERAGE CLOSED",
                        value = formatInr(totalBrokerage),
                        subtitle = "Target: ₹ 25 L",
                        icon = Icons.Default.CheckCircle,
                        iconColor = LuxuryGold,
                        modifier = Modifier.weight(1f).testTag("kpi_closed_brokerage"),
                        onClick = { onNavigate(CrmScreen.REPORTS_ANALYTICS) }
                    )
                }
            }
        }

        // Essential Primary Actions
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Button(
                    onClick = { onNavigate(CrmScreen.LEAD_PIPELINE) },
                    modifier = Modifier.weight(1f).height(46.dp).testTag("admin_action_add_lead"),
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryNavyBlue),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(imageVector = Icons.Default.Add, contentDescription = null, tint = LuxuryGold, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Add Lead", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color.White)
                }

                OutlinedButton(
                    onClick = { onNavigate(CrmScreen.INVENTORY) },
                    modifier = Modifier.weight(1f).height(46.dp).testTag("admin_action_add_property"),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface),
                    border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(imageVector = Icons.Default.Apartment, contentDescription = null, tint = LuxuryGold, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Add Property", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                }
            }
        }

        // Priority Follow-ups
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Priority Follow-ups",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "View All",
                    style = MaterialTheme.typography.bodySmall,
                    color = LuxuryGold,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clickable { onNavigate(CrmScreen.FOLLOW_UPS) }
                )
            }
        }

        items(urgentLeads) { lead ->
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onNavigate(CrmScreen.FOLLOW_UPS) }
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = lead.clientName,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            LeadStatusChip(lead.status)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "${lead.preferredLocation} • Budget: ${formatInr(lead.budget)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Icon(
                        imageVector = Icons.Default.ChevronRight,
                        contentDescription = "Details",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f),
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }

        // Active Agents
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Sales Agents",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Manage",
                    style = MaterialTheme.typography.bodySmall,
                    color = LuxuryGold,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.clickable { onNavigate(CrmScreen.AGENT_MANAGEMENT) }
                )
            }
        }

        items(agents) { agent ->
            val agentLeadsCount = leads.count { it.assignedAgentId == agent.userId }
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .background(LuxuryGold.copy(alpha = 0.15f))
                                .border(1.dp, LuxuryGold.copy(alpha = 0.4f), CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = agent.name.take(1),
                                fontWeight = FontWeight.Bold,
                                color = LuxuryGold,
                                fontSize = 14.sp
                            )
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            Text(
                                text = agent.name,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "$agentLeadsCount Active Leads",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontSize = 12.sp
                            )
                        }
                    }

                    Surface(
                        color = SuccessGreen.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = "Active",
                            color = SuccessGreen,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }
            }
        }
    }
}
