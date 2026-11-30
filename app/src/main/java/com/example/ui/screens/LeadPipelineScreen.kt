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
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.data.model.*
import com.example.ui.CrmViewModel
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun LeadPipelineScreen(
    viewModel: CrmViewModel
) {
    val leads by viewModel.allLeads.collectAsState()
    val activeAgents by viewModel.activeAgents.collectAsState()
    val currentUser by viewModel.currentUser.collectAsState()

    var selectedStatusFilter by remember { mutableStateOf<LeadStatus?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var showAddLeadDialog by remember { mutableStateOf(false) }
    var selectedLeadForDetail by remember { mutableStateOf<Lead?>(null) }
    var leadForTelephonyCall by remember { mutableStateOf<Lead?>(null) }
    var leadForReassignment by remember { mutableStateOf<Lead?>(null) }
    var showCsvExportDialog by remember { mutableStateOf(false) }

    val isAgent = currentUser?.role == UserRole.SALES_AGENT
    val filteredLeads = leads.filter { lead ->
        val matchesRole = if (isAgent) lead.assignedAgentId == currentUser?.userId || lead.assignedAgentId.isBlank() else true
        val matchesStatus = selectedStatusFilter == null || lead.status == selectedStatusFilter
        val matchesSearch = searchQuery.isBlank() ||
                lead.clientName.contains(searchQuery, ignoreCase = true) ||
                lead.preferredLocation.contains(searchQuery, ignoreCase = true) ||
                lead.configuration.contains(searchQuery, ignoreCase = true) ||
                lead.assignedAgentName.contains(searchQuery, ignoreCase = true)
        matchesRole && matchesStatus && matchesSearch
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp)
        ) {
            Spacer(modifier = Modifier.height(12.dp))

            // Search Bar & CSV Action
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search client, location, config...") },
                    leadingIcon = {
                        Icon(imageVector = Icons.Default.Search, contentDescription = null, tint = LuxuryGold)
                    },
                    trailingIcon = {
                        if (searchQuery.isNotBlank()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(imageVector = Icons.Default.Close, contentDescription = "Clear", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    },
                    singleLine = true,
                    modifier = Modifier.weight(1f).testTag("lead_search_input"),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = LuxuryGold,
                        unfocusedBorderColor = MaterialTheme.colorScheme.outline,
                        focusedTextColor = MaterialTheme.colorScheme.onSurface,
                        unfocusedTextColor = MaterialTheme.colorScheme.onSurface,
                        focusedContainerColor = MaterialTheme.colorScheme.surface,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface
                    ),
                    shape = RoundedCornerShape(10.dp)
                )

                IconButton(
                    onClick = { showCsvExportDialog = true },
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(10.dp))
                        .testTag("export_leads_csv_button")
                ) {
                    Icon(imageVector = Icons.Default.FileDownload, contentDescription = "Export CSV", tint = LuxuryGold)
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Lead Pipeline Stages Filter: ALL, NEW, CONTACTED, INTERESTED, SITE_VISIT, NEGOTIATION, CONVERTED, LOST
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                item {
                    FilterChip(
                        selected = selectedStatusFilter == null,
                        onClick = { selectedStatusFilter = null },
                        label = { Text("ALL (${leads.size})") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = LuxuryGold,
                            selectedLabelColor = MidnightNavyDark,
                            containerColor = MidnightNavyCard,
                            labelColor = CleanWhite
                        )
                    )
                }

                items(LeadStatus.values()) { status ->
                    val count = leads.count { it.status == status }
                    FilterChip(
                        selected = selectedStatusFilter == status,
                        onClick = { selectedStatusFilter = status },
                        label = { Text("${status.name.replace("_", " ")} ($count)") },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = LuxuryGold,
                            selectedLabelColor = MidnightNavyDark,
                            containerColor = MidnightNavyCard,
                            labelColor = CleanWhite
                        )
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Lead Cards List
            if (filteredLeads.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(imageVector = Icons.Default.Groups, contentDescription = null, tint = MutedText, modifier = Modifier.size(54.dp))
                        Spacer(modifier = Modifier.height(10.dp))
                        Text("No leads in this pipeline stage", color = CleanWhite, style = MaterialTheme.typography.titleMedium)
                        Text("Add a new client lead using the + button.", color = MutedText, style = MaterialTheme.typography.bodySmall)
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    contentPadding = PaddingValues(bottom = 90.dp)
                ) {
                    items(filteredLeads, key = { it.id }) { lead ->
                        LeadCard(
                            lead = lead,
                            canViewUnmasked = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
                            isAdmin = currentUser?.role == UserRole.ADMIN,
                            onClick = { selectedLeadForDetail = lead },
                            onCallClick = { leadForTelephonyCall = lead },
                            onAssignClick = { leadForReassignment = lead }
                        )
                    }
                }
            }
        }

        // Add Lead FAB
        FloatingActionButton(
            onClick = { showAddLeadDialog = true },
            containerColor = LuxuryGold,
            contentColor = MidnightNavyDark,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 20.dp, bottom = 84.dp)
                .testTag("add_lead_fab")
        ) {
            Icon(imageVector = Icons.Default.PersonAdd, contentDescription = "Add Lead")
        }
    }

    // Add Lead Dialog
    if (showAddLeadDialog) {
        AddLeadDialog(
            agents = activeAgents,
            onDismiss = { showAddLeadDialog = false },
            onSave = { newLead ->
                viewModel.addLead(newLead) {
                    showAddLeadDialog = false
                }
            }
        )
    }

    // Lead Detail & Pipeline Status Advance Dialog
    selectedLeadForDetail?.let { lead ->
        LeadDetailDialog(
            lead = lead,
            canViewUnmasked = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
            isAdmin = currentUser?.role == UserRole.ADMIN,
            onDismiss = { selectedLeadForDetail = null },
            onStatusChange = { newStatus, remarks ->
                viewModel.updateLeadStatus(lead, newStatus, remarks)
                selectedLeadForDetail = lead.copy(status = newStatus)
            },
            onCallClick = {
                selectedLeadForDetail = null
                leadForTelephonyCall = lead
            }
        )
    }

    // Two-Way Call Masking Telephony Dialog
    leadForTelephonyCall?.let { lead ->
        TelephonyBridgeDialog(
            lead = lead,
            isUnmaskedPermitted = currentUser?.role == UserRole.ADMIN || currentUser?.canViewUnmaskedContacts == true,
            onDismiss = { leadForTelephonyCall = null },
            onCallFinished = { duration, notes, newStatus ->
                viewModel.logCallActivity(lead, duration, notes, newStatus)
                leadForTelephonyCall = null
            }
        )
    }

    // Reassign Lead Dialog (Admin)
    leadForReassignment?.let { lead ->
        ReassignLeadDialog(
            lead = lead,
            agents = activeAgents,
            onDismiss = { leadForReassignment = null },
            onAssign = { agent ->
                viewModel.assignLead(lead.id, agent)
                leadForReassignment = null
            }
        )
    }

    // CSV Export Dialog Viewer
    if (showCsvExportDialog) {
        val csvData = viewModel.repository.generateLeadsCsv(leads)
        AlertDialog(
            onDismissRequest = { showCsvExportDialog = false },
            title = {
                Text("Export Leads to CSV / Excel", color = LuxuryGold, fontWeight = FontWeight.Bold)
            },
            text = {
                Column {
                    Text(
                        text = "Bombay Nest Realities Client Leads (${leads.size} leads formatted):",
                        style = MaterialTheme.typography.bodySmall,
                        color = CleanWhite
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedTextField(
                        value = csvData,
                        onValueChange = {},
                        readOnly = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(200.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = CleanWhite,
                            unfocusedTextColor = CleanWhite
                        )
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = { showCsvExportDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold)
                ) {
                    Text("Close Export", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            },
            containerColor = MidnightNavyCard
        )
    }
}

@Composable
fun LeadCard(
    lead: Lead,
    canViewUnmasked: Boolean,
    isAdmin: Boolean,
    onClick: () -> Unit,
    onCallClick: () -> Unit,
    onAssignClick: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .testTag("lead_card_${lead.id}")
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = lead.clientName,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(4.dp)
                    ) {
                        Text(
                            text = lead.leadSource,
                            style = MaterialTheme.typography.labelSmall,
                            color = LuxuryGold,
                            fontSize = 9.sp,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }

                LeadStatusChip(status = lead.status)
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Phone number with privacy masking + Call action
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                val displayPhone = if (canViewUnmasked) lead.mobileNumber else "${lead.mobileNumber.take(7)} •••••"
                Text(
                    text = displayPhone,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                // Virtual Call Button
                FilledTonalButton(
                    onClick = onCallClick,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = SuccessGreen.copy(alpha = 0.15f),
                        contentColor = SuccessGreen
                    ),
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier.testTag("call_lead_button_${lead.id}")
                ) {
                    Icon(imageVector = Icons.Default.Phone, contentDescription = null, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Masked Call", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            Text(
                text = "${lead.configuration} • ${lead.preferredLocation} • Budget ${formatInr(lead.budget)}",
                style = MaterialTheme.typography.bodySmall,
                color = LuxuryGold,
                fontWeight = FontWeight.Medium
            )

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = lead.requirement,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            Spacer(modifier = Modifier.height(8.dp))
            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
            Spacer(modifier = Modifier.height(8.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(imageVector = Icons.Default.Person, contentDescription = null, tint = LuxuryGold, modifier = Modifier.size(14.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = if (lead.assignedAgentName.isNotBlank()) lead.assignedAgentName else "Unassigned",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (lead.assignedAgentName.isNotBlank()) MaterialTheme.colorScheme.onSurface else AlertRed,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                if (isAdmin) {
                    TextButton(
                        onClick = onAssignClick,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text("Reassign", color = LuxuryGold, fontSize = 11.sp)
                    }
                } else {
                    Text(
                        text = "Follow-up: ${formatDate(lead.nextFollowUpDate)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MutedText,
                        fontSize = 10.sp
                    )
                }
            }
        }
    }
}

@Composable
fun AddLeadDialog(
    agents: List<User>,
    onDismiss: () -> Unit,
    onSave: (Lead) -> Unit
) {
    var clientName by remember { mutableStateOf("") }
    var mobileNumber by remember { mutableStateOf("+91 ") }
    var requirement by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(PropertyCategory.OUTRIGHT) }
    var location by remember { mutableStateOf("Worli") }
    var budget by remember { mutableStateOf("250000000") }
    var configuration by remember { mutableStateOf("4 BHK") }
    var source by remember { mutableStateOf("HNI Referral") }
    var assignedAgent by remember { mutableStateOf(agents.firstOrNull()?.userId ?: "") }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().fillMaxHeight(0.9f).testTag("add_lead_dialog")
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("ADD NEW CLIENT LEAD", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = LuxuryGold)
                    IconButton(onClick = onDismiss) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        OutlinedTextField(
                            value = clientName,
                            onValueChange = { clientName = it },
                            label = { Text("Client Full Name *") },
                            modifier = Modifier.fillMaxWidth().testTag("lead_name_input"),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = mobileNumber,
                            onValueChange = { mobileNumber = it },
                            label = { Text("Mobile Number *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            modifier = Modifier.fillMaxWidth().testTag("lead_phone_input"),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }
                    item {
                        Text("Category", style = MaterialTheme.typography.labelSmall, color = MutedText)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            PropertyCategory.values().forEach { cat ->
                                FilterChip(
                                    selected = category == cat,
                                    onClick = { category = cat },
                                    label = { Text(cat.name, fontSize = 10.sp) },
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
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = location,
                                onValueChange = { location = it },
                                label = { Text("Preferred Location *") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = configuration,
                                onValueChange = { configuration = it },
                                label = { Text("Config (e.g. 4 BHK)") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = budget,
                                onValueChange = { budget = it },
                                label = { Text("Budget (₹) *") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = source,
                                onValueChange = { source = it },
                                label = { Text("Lead Source") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = requirement,
                            onValueChange = { requirement = it },
                            label = { Text("Detailed Requirement") },
                            placeholder = { Text("Sea-facing, high floor, private lift, immediate move-in") },
                            modifier = Modifier.fillMaxWidth().height(80.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Button(
                    onClick = {
                        if (clientName.isBlank() || mobileNumber.isBlank()) return@Button
                        val agentObj = agents.firstOrNull { it.userId == assignedAgent }
                        val lead = Lead(
                            clientName = clientName,
                            mobileNumber = mobileNumber,
                            requirement = requirement,
                            propertyCategory = category,
                            preferredLocation = location,
                            budget = budget.toDoubleOrNull() ?: 200000000.0,
                            configuration = configuration,
                            leadSource = source,
                            assignedAgentId = agentObj?.userId ?: "",
                            assignedAgentName = agentObj?.name ?: "",
                            assignedAt = if (agentObj != null) System.currentTimeMillis() else 0L,
                            status = LeadStatus.NEW,
                            nextFollowUpDate = System.currentTimeMillis() + 86400000L
                        )
                        onSave(lead)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("save_lead_button")
                ) {
                    Text("CREATE INBOUND LEAD", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
fun LeadDetailDialog(
    lead: Lead,
    canViewUnmasked: Boolean,
    isAdmin: Boolean,
    onDismiss: () -> Unit,
    onStatusChange: (LeadStatus, String) -> Unit,
    onCallClick: () -> Unit
) {
    var remarks by remember { mutableStateOf("") }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().fillMaxHeight(0.85f)
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    LeadStatusChip(status = lead.status)
                    IconButton(onClick = onDismiss) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                Text(
                    text = lead.clientName,
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = CleanWhite
                )

                val displayPhone = if (canViewUnmasked) lead.mobileNumber else "${lead.mobileNumber.take(7)} ••••• (Privacy Masked)"
                Text(
                    text = displayPhone,
                    style = MaterialTheme.typography.bodyMedium,
                    color = LuxuryGoldLight
                )

                Spacer(modifier = Modifier.height(14.dp))

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Surface(
                            color = MidnightNavySurface,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column {
                                    Text("Budget", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text(formatInr(lead.budget), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = LuxuryGold)
                                }
                                Column {
                                    Text("Location", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text(lead.preferredLocation, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = CleanWhite)
                                }
                                Column {
                                    Text("Source", style = MaterialTheme.typography.labelSmall, color = MutedText)
                                    Text(lead.leadSource, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, color = CleanWhite)
                                }
                            }
                        }
                    }

                    item {
                        Text("Requirement Notes", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                        Text(lead.requirement, style = MaterialTheme.typography.bodySmall, color = CleanWhite)
                    }

                    if (lead.comments.isNotBlank()) {
                        item {
                            Text("Call & Activity History", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                            Surface(
                                color = MidnightNavyDark,
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = lead.comments,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = CleanWhite.copy(alpha = 0.9f),
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }
                    }

                    item {
                        Text("Advance Pipeline Stage", style = MaterialTheme.typography.labelMedium, color = LuxuryGold, fontWeight = FontWeight.Bold)
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            listOf(LeadStatus.CONTACTED, LeadStatus.INTERESTED, LeadStatus.SITE_VISIT, LeadStatus.NEGOTIATION, LeadStatus.CONVERTED).forEach { st ->
                                FilterChip(
                                    selected = lead.status == st,
                                    onClick = { onStatusChange(st, "Advanced stage to ${st.name}") },
                                    label = { Text(st.name.replace("_", " "), fontSize = 10.sp) },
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
                }

                Spacer(modifier = Modifier.height(10.dp))

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = onCallClick,
                        colors = ButtonDefaults.buttonColors(containerColor = SuccessGreen),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(imageVector = Icons.Default.PhoneInTalk, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Call via Bridge", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun ReassignLeadDialog(
    lead: Lead,
    agents: List<User>,
    onDismiss: () -> Unit,
    onAssign: (User) -> Unit
) {
    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = "REASSIGN LEAD",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = LuxuryGold
                )
                Text(
                    text = "Assign ${lead.clientName} to an active sales agent with immediate push alert.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedText
                )

                Spacer(modifier = Modifier.height(14.dp))

                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(agents) { agent ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MidnightNavySurface,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onAssign(agent) }
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(32.dp)
                                            .clip(CircleShape)
                                            .background(LuxuryGoldContainer),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(agent.name.take(1), color = LuxuryGold, fontWeight = FontWeight.Bold)
                                    }
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Column {
                                        Text(agent.name, style = MaterialTheme.typography.titleSmall, color = CleanWhite)
                                        Text(agent.userId, style = MaterialTheme.typography.bodySmall, color = MutedText, fontSize = 10.sp)
                                    }
                                }
                                Icon(imageVector = Icons.Default.Check, contentDescription = null, tint = LuxuryGold)
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End)) {
                    Text("Cancel", color = MutedText)
                }
            }
        }
    }
}
