package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.data.model.*
import com.example.ui.CrmViewModel
import com.example.ui.components.PropertyCategoryChip
import com.example.ui.components.formatDate
import com.example.ui.components.formatInr
import com.example.ui.theme.*

@Composable
fun WhatsAppInboxScreen(
    viewModel: CrmViewModel
) {
    val inboxMessages by viewModel.whatsAppInbox.collectAsState()
    val activeAgents by viewModel.activeAgents.collectAsState()

    var rawInputText by remember { mutableStateOf("") }
    var senderGroup by remember { mutableStateOf("South Mumbai Real Estate Network") }
    var showReviewDialog by remember { mutableStateOf<WhatsAppInboxMessage?>(null) }
    var showPasteSheet by remember { mutableStateOf(false) }

    val pendingMessages = inboxMessages.filter { it.status == WhatsAppParseStatus.PENDING_REVIEW }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MidnightNavy)
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            contentPadding = PaddingValues(top = 10.dp, bottom = 90.dp)
        ) {
            // Header Card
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
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    modifier = Modifier
                                        .size(36.dp)
                                        .clip(CircleShape)
                                        .background(SuccessGreen.copy(alpha = 0.2f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(imageVector = Icons.Default.Chat, contentDescription = null, tint = SuccessGreen)
                                }
                                Spacer(modifier = Modifier.width(10.dp))
                                Column {
                                    Text(
                                        text = "WHATSAPP INVENTORY INBOX",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = LuxuryGold
                                    )
                                    Text(
                                        text = "Automated Real Estate Parser & Insertion",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = CleanWhite
                                    )
                                }
                            }

                            Button(
                                onClick = { showPasteSheet = true },
                                colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                                shape = RoundedCornerShape(8.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                modifier = Modifier.testTag("open_whatsapp_paste_dialog")
                            ) {
                                Icon(imageVector = Icons.Default.Add, contentDescription = null, tint = MidnightNavyDark, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Import Msg", color = MidnightNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        Text(
                            text = "Forward or paste property broadcast messages from authorized broker groups. The parser automatically structures location, configuration, carpet area, price, and checks for duplicates.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MutedText
                        )
                    }
                }
            }

            // Pending Messages List
            item {
                Text(
                    text = "PENDING REVIEW (${pendingMessages.size})",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = LuxuryGold,
                    letterSpacing = 1.sp
                )
            }

            if (pendingMessages.isEmpty()) {
                item {
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Icon(imageVector = Icons.Default.DoneAll, contentDescription = null, tint = SuccessGreen, modifier = Modifier.size(42.dp))
                            Spacer(modifier = Modifier.height(8.dp))
                            Text("All WhatsApp messages processed!", color = CleanWhite, style = MaterialTheme.typography.titleSmall)
                            Text("Click 'Import Msg' to parse another forwarded broadcast.", color = MutedText, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            } else {
                items(pendingMessages, key = { it.id }) { msg ->
                    WhatsAppMessageCard(
                        message = msg,
                        onReview = { showReviewDialog = msg },
                        onDiscard = { viewModel.discardWhatsAppMessage(msg.id) }
                    )
                }
            }
        }
    }

    // Paste / Forward WhatsApp Message Dialog
    if (showPasteSheet) {
        Dialog(onDismissRequest = { showPasteSheet = false }) {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
                modifier = Modifier.fillMaxWidth().fillMaxHeight(0.85f).testTag("whatsapp_paste_dialog")
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "IMPORT WHATSAPP BROADCAST",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = LuxuryGold
                        )
                        IconButton(onClick = { showPasteSheet = false }) {
                            Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Sample Quick-Fill Template Buttons
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                rawInputText = """
                                    *DIRECT BROKER MANDATE | BANDRA WEST*
                                    Available for Outright sale:
                                    Building: Joy Legend, Pali Hill
                                    Type: 4 BHK Luxury Apartment
                                    Carpet Area: 2800 sq ft
                                    Floor: 14th Higher Floor
                                    Price: 32 Cr Negotiable
                                    Contact: 9820556677 (Karan Kapoor)
                                    Remarks: 3 covered car parks. Full ocean glimpse.
                                """.trimIndent()
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Pali Hill 4BHK", fontSize = 10.sp, color = LuxuryGold)
                        }

                        OutlinedButton(
                            onClick = {
                                rawInputText = """
                                    *COMMERCIAL LEASING | WORLI*
                                    Office available in Peninsula Corporate Park:
                                    Carpet: 3500 sq ft fitted
                                    Rent: 220/sqft (7.70 L / month)
                                    Deposit: 6 months
                                    Contact: 9819922334 (Sanjay Singhal)
                                """.trimIndent()
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Worli Office", fontSize = 10.sp, color = LuxuryGold)
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = senderGroup,
                        onValueChange = { senderGroup = it },
                        label = { Text("Sender / WhatsApp Group Source") },
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = rawInputText,
                        onValueChange = { rawInputText = it },
                        label = { Text("Paste Raw WhatsApp Broadcast Text *") },
                        placeholder = { Text("Paste forwarded WhatsApp text here...") },
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .testTag("whatsapp_raw_text_input"),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = LuxuryGold,
                            unfocusedBorderColor = MidnightNavyBorder,
                            focusedTextColor = CleanWhite,
                            unfocusedTextColor = CleanWhite
                        )
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    Button(
                        onClick = {
                            if (rawInputText.isNotBlank()) {
                                viewModel.importWhatsAppMessage(rawInputText, senderGroup)
                                rawInputText = ""
                                showPasteSheet = false
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().height(48.dp).testTag("parse_whatsapp_button")
                    ) {
                        Icon(imageVector = Icons.Default.AutoFixHigh, contentDescription = null, tint = MidnightNavyDark)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("PARSE & DETECT DUPLICATES", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }

    // Review & One-Click Insert Dialog
    showReviewDialog?.let { msg ->
        WhatsAppReviewDialog(
            message = msg,
            agents = activeAgents,
            onDismiss = { showReviewDialog = null },
            onApprove = { finalProperty ->
                viewModel.approveWhatsAppToInventory(msg, finalProperty)
                showReviewDialog = null
            }
        )
    }
}

@Composable
fun WhatsAppMessageCard(
    message: WhatsAppInboxMessage,
    onReview: () -> Unit,
    onDiscard: () -> Unit
) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
        border = androidx.compose.foundation.BorderStroke(
            1.dp,
            if (message.isPotentialDuplicate) AlertRed else MidnightNavyBorder
        ),
        modifier = Modifier.fillMaxWidth().testTag("whatsapp_card_${message.id}")
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PropertyCategoryChip(category = message.extractedCategory)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = message.extractedPropertyType,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = CleanWhite
                    )
                }

                if (message.isPotentialDuplicate) {
                    Surface(
                        color = AlertRed.copy(alpha = 0.2f),
                        shape = RoundedCornerShape(6.dp),
                        border = androidx.compose.foundation.BorderStroke(0.5.dp, AlertRed)
                    ) {
                        Text(
                            text = "DUPLICATE MATCH",
                            color = AlertRed,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = "${message.extractedBuildingName}, ${message.extractedLocation}",
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Bold,
                color = LuxuryGoldLight
            )

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = "${message.extractedConfiguration} • ${message.extractedAreaSqFt.toInt()} sqft • ${formatInr(message.extractedPrice)}",
                style = MaterialTheme.typography.bodySmall,
                color = LuxuryGold,
                fontWeight = FontWeight.SemiBold
            )

            Spacer(modifier = Modifier.height(6.dp))

            Text(
                text = "Contact: ${message.extractedContact} (${message.extractedOwnerBrokerName})",
                style = MaterialTheme.typography.bodySmall,
                color = MutedText
            )

            Spacer(modifier = Modifier.height(10.dp))

            // Raw Snippet Box
            Surface(
                color = MidnightNavyDark,
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = message.rawMessage.lines().take(3).joinToString("\n"),
                    style = MaterialTheme.typography.bodySmall,
                    color = CleanWhite.copy(alpha = 0.7f),
                    fontSize = 10.sp,
                    modifier = Modifier.padding(8.dp)
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDiscard,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = AlertRed),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Discard", fontSize = 11.sp)
                }

                Button(
                    onClick = onReview,
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(2f).testTag("review_approve_button_${message.id}")
                ) {
                    Icon(imageVector = Icons.Default.Check, contentDescription = null, tint = MidnightNavyDark, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Review & Approve", color = MidnightNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
fun WhatsAppReviewDialog(
    message: WhatsAppInboxMessage,
    agents: List<User>,
    onDismiss: () -> Unit,
    onApprove: (Property) -> Unit
) {
    var title by remember { mutableStateOf("${message.extractedBuildingName} ${message.extractedConfiguration}") }
    var category by remember { mutableStateOf(message.extractedCategory) }
    var location by remember { mutableStateOf(message.extractedLocation) }
    var building by remember { mutableStateOf(message.extractedBuildingName) }
    var carpet by remember { mutableStateOf(message.extractedAreaSqFt.toInt().toString()) }
    var price by remember { mutableStateOf(message.extractedPrice.toLong().toString()) }
    var contact by remember { mutableStateOf(message.extractedContact) }
    var ownerName by remember { mutableStateOf(message.extractedOwnerBrokerName) }
    var assignedAgent by remember { mutableStateOf(agents.firstOrNull()?.userId ?: "") }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().fillMaxHeight(0.85f).testTag("whatsapp_review_dialog")
        ) {
            Column(
                modifier = Modifier.fillMaxSize().padding(20.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("VERIFY & INSERT INVENTORY", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = LuxuryGold)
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
                            value = title,
                            onValueChange = { title = it },
                            label = { Text("Property Title") },
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                        )
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = building,
                                onValueChange = { building = it },
                                label = { Text("Building") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = location,
                                onValueChange = { location = it },
                                label = { Text("Location") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = carpet,
                                onValueChange = { carpet = it },
                                label = { Text("Carpet SqFt") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = price,
                                onValueChange = { price = it },
                                label = { Text("Price (₹)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = ownerName,
                                onValueChange = { ownerName = it },
                                label = { Text("Owner / Broker") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                            OutlinedTextField(
                                value = contact,
                                onValueChange = { contact = it },
                                label = { Text("Contact Number") },
                                modifier = Modifier.weight(1f),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                Button(
                    onClick = {
                        val agentObj = agents.firstOrNull { it.userId == assignedAgent }
                        val property = Property(
                            title = title,
                            category = category,
                            propertyType = "${message.extractedConfiguration} ${message.extractedPropertyType}",
                            location = location,
                            exactBuildingName = building,
                            carpetAreaSqFt = carpet.toDoubleOrNull() ?: 2000.0,
                            saleableAreaSqFt = (carpet.toDoubleOrNull() ?: 2000.0) * 1.35,
                            configuration = message.extractedConfiguration,
                            rentOrSalePrice = price.toDoubleOrNull() ?: 10000000.0,
                            depositAmount = message.extractedDeposit,
                            furnishingStatus = message.extractedFurnishing,
                            floor = "Mid Floor",
                            ownerName = ownerName,
                            ownerContact = contact,
                            description = "Extracted from WhatsApp: ${message.rawMessage.take(150)}...",
                            assignedAgentId = agentObj?.userId ?: "",
                            assignedAgentName = agentObj?.name ?: "",
                            internalRemarks = "Approved from WhatsApp Inventory Inbox."
                        )
                        onApprove(property)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("confirm_approve_to_inventory")
                ) {
                    Text("ONE-CLICK APPROVE TO INVENTORY", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
