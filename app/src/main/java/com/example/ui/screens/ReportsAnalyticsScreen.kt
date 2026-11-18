package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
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
import com.example.ui.CrmViewModel
import com.example.ui.components.formatInr
import com.example.ui.theme.*

@Composable
fun ReportsAnalyticsScreen(
    viewModel: CrmViewModel
) {
    val properties by viewModel.allProperties.collectAsState()
    val leads by viewModel.allLeads.collectAsState()
    val agents by viewModel.activeAgents.collectAsState()

    var showExportDialog by remember { mutableStateOf(false) }

    val totalDealsClosed = leads.count { it.status == LeadStatus.CONVERTED }
    val totalBrokerageRevenue = leads.filter { it.status == LeadStatus.CONVERTED }.sumOf { it.closedBrokerage }
    val pipelinePotentialBrokerage = properties.filter { it.availabilityStatus == PropertyAvailability.UNDER_OFFER }.sumOf { it.expectedBrokerage }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MidnightNavy)
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(top = 10.dp, bottom = 90.dp)
    ) {
        // Executive Header Card
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "EXECUTIVE BUSINESS REPORTS",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = LuxuryGold
                            )
                            Text(
                                text = "South Mumbai Real Estate Revenue & Conversions",
                                style = MaterialTheme.typography.bodySmall,
                                color = CleanWhite
                            )
                        }

                        Button(
                            onClick = { showExportDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.testTag("export_complete_report_button")
                        ) {
                            Icon(imageVector = Icons.Default.Download, contentDescription = null, tint = MidnightNavyDark, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Export", color = MidnightNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text("Total Closed Revenue", style = MaterialTheme.typography.labelSmall, color = MutedText)
                            Text(formatInr(totalBrokerageRevenue), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = SuccessGreen)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("Pipeline Under Offer", style = MaterialTheme.typography.labelSmall, color = MutedText)
                            Text(formatInr(pipelinePotentialBrokerage), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = LuxuryGold)
                        }
                    }
                }
            }
        }

        // Section: Lead Pipeline Funnel Breakdown
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "LEAD CONVERSION FUNNEL",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold,
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    val stages = listOf(
                        Triple(LeadStatus.NEW, "New Inbound Inquiries", InfoBlue),
                        Triple(LeadStatus.CONTACTED, "Contacted & Qualified", WarningAmber),
                        Triple(LeadStatus.INTERESTED, "Interested Mandates", LuxuryGold),
                        Triple(LeadStatus.SITE_VISIT, "Site Visits Inspected", Color(0xFFBB6BD9)),
                        Triple(LeadStatus.NEGOTIATION, "Price Negotiations", Color(0xFFFF9800)),
                        Triple(LeadStatus.CONVERTED, "Closed & Registered Deals", SuccessGreen)
                    )

                    stages.forEach { (status, label, color) ->
                        val count = leads.count { it.status == status }
                        val pct = if (leads.isNotEmpty()) (count.toFloat() / leads.size) else 0f

                        Column(modifier = Modifier.padding(vertical = 4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(label, style = MaterialTheme.typography.bodySmall, color = CleanWhite)
                                Text("$count (${(pct * 100).toInt()}%)", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = color)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            LinearProgressIndicator(
                                progress = { pct },
                                color = color,
                                trackColor = MidnightNavySurface,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(4.dp))
                            )
                        }
                    }
                }
            }
        }

        // Section: Lead Source Distribution
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "LEAD SOURCE CHANNELS",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold,
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    val sources = listOf("WhatsApp Broadcast", "HNI Referral", "Housing.com", "99acres", "Direct Walk-in")
                    sources.forEach { src ->
                        val count = leads.count { it.leadSource.contains(src.take(6), ignoreCase = true) }
                        val pct = if (leads.isNotEmpty()) (count.toFloat() / leads.size) else 0f
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(src, style = MaterialTheme.typography.bodySmall, color = CleanWhite)
                            Surface(
                                color = MidnightNavySurface,
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = "$count leads (${(pct * 100).toInt()}%)",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = LuxuryGoldLight,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        // Section: Agent Conversion Metrics
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "AGENT PERFORMANCE & TARGET TRACKING",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold,
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    agents.forEach { agent ->
                        val agentLeads = leads.filter { it.assignedAgentId == agent.userId }
                        val closed = agentLeads.filter { it.status == LeadStatus.CONVERTED }.sumOf { it.closedBrokerage }
                        val targetPct = if (agent.targetMonthlyBrokerage > 0) ((closed / agent.targetMonthlyBrokerage) * 100).toInt() else 0

                        Column(modifier = Modifier.padding(vertical = 6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(agent.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = CleanWhite)
                                Text("${formatInr(closed)} / ${formatInr(agent.targetMonthlyBrokerage)} ($targetPct%)", style = MaterialTheme.typography.labelSmall, color = if (targetPct >= 100) SuccessGreen else LuxuryGold)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            LinearProgressIndicator(
                                progress = { (targetPct / 100f).coerceIn(0f, 1f) },
                                color = if (targetPct >= 100) SuccessGreen else LuxuryGold,
                                trackColor = MidnightNavySurface,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(4.dp))
                            )
                        }
                    }
                }
            }
        }
    }

    if (showExportDialog) {
        val summaryReport = """
            BOMBAY NEST REALITIES - EXECUTIVE BUSINESS SUMMARY REPORT
            Generated on: ${java.util.Date()}
            -----------------------------------------------------
            Total Leads in System: ${leads.size}
            Total Active Inventory: ${properties.size}
            Deals Closed: $totalDealsClosed
            Total Closed Brokerage Revenue: ${formatInr(totalBrokerageRevenue)}
            Pipeline In Negotiation / Under Offer: ${formatInr(pipelinePotentialBrokerage)}

            Agent Performance:
            ${agents.joinToString("\n") { a -> "- ${a.name} (${a.userId}): Target ${formatInr(a.targetMonthlyBrokerage)}" }}
        """.trimIndent()

        AlertDialog(
            onDismissRequest = { showExportDialog = false },
            title = { Text("Executive CRM Summary Report", color = LuxuryGold, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = summaryReport,
                    onValueChange = {},
                    readOnly = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(240.dp),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                )
            },
            confirmButton = {
                Button(
                    onClick = { showExportDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold)
                ) {
                    Text("Done", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            },
            containerColor = MidnightNavyCard
        )
    }
}
