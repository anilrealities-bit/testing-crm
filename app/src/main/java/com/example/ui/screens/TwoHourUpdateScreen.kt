package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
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
import com.example.ui.CrmViewModel
import com.example.ui.components.formatDate
import com.example.ui.theme.*

@Composable
fun TwoHourUpdateScreen(
    viewModel: CrmViewModel
) {
    val currentUser by viewModel.currentUser.collectAsState()
    val leads by viewModel.allLeads.collectAsState()
    val allActivities by viewModel.allActivities.collectAsState()
    val agents by viewModel.activeAgents.collectAsState()
    val isOverdue by viewModel.isTwoHourUpdateOverdue.collectAsState()
    val minutesUntilUpdate by viewModel.minutesUntilUpdate.collectAsState()

    val isAdmin = currentUser?.role == UserRole.ADMIN
    val myLeads = if (isAdmin) leads else leads.filter { it.assignedAgentId == currentUser?.userId }

    var selectedLeadId by remember { mutableStateOf(myLeads.firstOrNull()?.id ?: 0L) }
    var updateNotes by remember { mutableStateOf("") }
    var selectedFollowUpHours by remember { mutableStateOf(4) } // in hours from now

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MidnightNavy)
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        contentPadding = PaddingValues(top = 10.dp, bottom = 90.dp)
    ) {
        // Compliance Status Banner Card
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(
                    1.5.dp,
                    if (isOverdue) AlertRed else if (minutesUntilUpdate <= 30) WarningAmber else LuxuryGold
                ),
                modifier = Modifier.fillMaxWidth().testTag("two_hour_compliance_card")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .background(if (isOverdue) AlertRed.copy(alpha = 0.2f) else SuccessGreen.copy(alpha = 0.2f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = if (isOverdue) Icons.Default.Warning else Icons.Default.CheckCircle,
                                    contentDescription = null,
                                    tint = if (isOverdue) AlertRed else SuccessGreen
                                )
                            }
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = "2-HOUR MANDATORY UPDATE SYSTEM",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = LuxuryGold,
                                    letterSpacing = 1.sp
                                )
                                Text(
                                    text = if (isOverdue) "COMPLIANCE STATUS: OVERDUE" else "COMPLIANCE STATUS: ACTIVE",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isOverdue) AlertRed else SuccessGreen
                                )
                            }
                        }

                        if (!isAdmin) {
                            Surface(
                                color = MidnightNavySurface,
                                shape = RoundedCornerShape(10.dp),
                                border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder)
                            ) {
                                Text(
                                    text = if (isOverdue) "OVERDUE" else "$minutesUntilUpdate min left",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isOverdue) AlertRed else LuxuryGold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    Text(
                        text = "Company policy requires all active sales agents to log a client or pipeline update every 2 hours starting from login. If pending, CRM access is gated until an activity is filed.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MutedText
                    )
                }
            }
        }

        // Agent Mandatory Submission Form
        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth().testTag("two_hour_form_card")
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "LOG 2-HOUR LEAD ACTIVITY UPDATE",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold,
                        letterSpacing = 1.sp
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Text("Select Assigned Client Lead *", style = MaterialTheme.typography.labelSmall, color = MutedText)
                    Spacer(modifier = Modifier.height(6.dp))

                    if (myLeads.isEmpty()) {
                        Text("No assigned leads found. Ask Admin to allocate leads.", style = MaterialTheme.typography.bodySmall, color = AlertRed)
                    } else {
                        LazyRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            items(myLeads) { lead ->
                                FilterChip(
                                    selected = selectedLeadId == lead.id,
                                    onClick = { selectedLeadId = lead.id },
                                    label = { Text(lead.clientName, fontSize = 11.sp) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = LuxuryGold,
                                        selectedLabelColor = MidnightNavyDark,
                                        containerColor = MidnightNavySurface,
                                        labelColor = CleanWhite
                                    )
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = updateNotes,
                        onValueChange = { updateNotes = it },
                        label = { Text("Client Update / Activity Notes *") },
                        placeholder = { Text("Spoke to client regarding Raheja Artesia site visit, follow-up scheduled...") },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(110.dp)
                            .testTag("two_hour_notes_input"),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = LuxuryGold,
                            unfocusedBorderColor = MidnightNavyBorder,
                            focusedTextColor = CleanWhite,
                            unfocusedTextColor = CleanWhite
                        )
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Text("Schedule Next Follow-Up", style = MaterialTheme.typography.labelSmall, color = MutedText)
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(2, 4, 24, 48).forEach { hrs ->
                            FilterChip(
                                selected = selectedFollowUpHours == hrs,
                                onClick = { selectedFollowUpHours = hrs },
                                label = { Text(if (hrs < 24) "+${hrs}h" else "+${hrs / 24} day") },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = LuxuryGold,
                                    selectedLabelColor = MidnightNavyDark,
                                    containerColor = MidnightNavySurface,
                                    labelColor = CleanWhite
                                )
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    Button(
                        onClick = {
                            if (updateNotes.isBlank()) return@Button
                            val leadObj = myLeads.firstOrNull { it.id == selectedLeadId } ?: myLeads.firstOrNull()
                            if (leadObj != null) {
                                val nextFollowUp = System.currentTimeMillis() + selectedFollowUpHours * 3600000L
                                viewModel.submitTwoHourUpdate(
                                    leadId = leadObj.id,
                                    leadName = leadObj.clientName,
                                    notes = updateNotes,
                                    nextFollowUp = nextFollowUp,
                                    onSuccess = {
                                        updateNotes = ""
                                    }
                                )
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("submit_two_hour_update_button")
                    ) {
                        Icon(imageVector = Icons.Default.Send, contentDescription = null, tint = MidnightNavyDark)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "SUBMIT 2-HOUR UPDATE & UNLOCK",
                            color = MidnightNavyDark,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.5.sp
                        )
                    }
                }
            }
        }

        // Section: Activity Audit History Trail
        item {
            Text(
                text = "RECENT 2-HOUR ACTIVITY AUDIT LOG",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = LuxuryGold,
                letterSpacing = 1.sp
            )

            Spacer(modifier = Modifier.height(6.dp))

            val twoHourUpdates = allActivities.filter { it.activityType == ActivityType.TWO_HOUR_UPDATE }
            if (twoHourUpdates.isEmpty()) {
                Text("No 2-hour updates recorded yet.", color = MutedText, style = MaterialTheme.typography.bodySmall)
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    twoHourUpdates.forEach { act ->
                        Card(
                            shape = RoundedCornerShape(10.dp),
                            colors = CardDefaults.cardColors(containerColor = MidnightNavySurface),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "${act.agentName} → ${act.leadName}",
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = CleanWhite
                                    )
                                    Text(
                                        text = formatDate(act.timestamp),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = LuxuryGold,
                                        fontSize = 10.sp
                                    )
                                }

                                Spacer(modifier = Modifier.height(4.dp))

                                Text(
                                    text = act.notes,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CleanWhite.copy(alpha = 0.85f)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
