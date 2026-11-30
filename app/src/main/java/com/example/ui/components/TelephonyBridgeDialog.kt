package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.window.Dialog
import com.example.data.model.Lead
import com.example.data.model.LeadStatus
import com.example.ui.theme.*
import kotlinx.coroutines.delay

@Composable
fun TelephonyBridgeDialog(
    lead: Lead,
    isUnmaskedPermitted: Boolean,
    onDismiss: () -> Unit,
    onCallFinished: (durationSeconds: Int, notes: String, newStatus: LeadStatus?) -> Unit
) {
    var callState by remember { mutableStateOf("CONNECTING") } // CONNECTING, IN_CALL, LOG_CALL
    var callDuration by remember { mutableStateOf(0) }
    var notes by remember { mutableStateOf("") }
    var selectedStatus by remember { mutableStateOf<LeadStatus?>(null) }

    LaunchedEffect(callState) {
        if (callState == "CONNECTING") {
            delay(1500)
            callState = "IN_CALL"
        } else if (callState == "IN_CALL") {
            while (true) {
                delay(1000)
                callDuration++
            }
        }
    }

    Dialog(onDismissRequest = {
        if (callState == "IN_CALL") callState = "LOG_CALL" else onDismiss()
    }) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().testTag("telephony_dialog")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.Security,
                            contentDescription = "Masked Privacy",
                            tint = LuxuryGold,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "PRIVACY CALL BRIDGE",
                            style = MaterialTheme.typography.labelMedium,
                            color = LuxuryGold,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.sp
                        )
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.size(28.dp)) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Pulsing Call Avatar
                Box(
                    modifier = Modifier
                        .size(80.dp)
                        .clip(CircleShape)
                        .background(if (callState == "IN_CALL") SuccessGreen.copy(alpha = 0.2f) else LuxuryGoldContainer)
                        .border(
                            2.dp,
                            if (callState == "IN_CALL") SuccessGreen else LuxuryGold,
                            CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (callState == "LOG_CALL") Icons.Default.CheckCircle else Icons.Default.PhoneInTalk,
                        contentDescription = null,
                        tint = if (callState == "IN_CALL") SuccessGreen else LuxuryGold,
                        modifier = Modifier.size(38.dp)
                    )
                }

                Spacer(modifier = Modifier.height(14.dp))

                Text(
                    text = lead.clientName,
                    style = MaterialTheme.typography.titleLarge,
                    color = CleanWhite,
                    fontWeight = FontWeight.Bold
                )

                val displayPhone = if (isUnmaskedPermitted) {
                    lead.mobileNumber
                } else {
                    "${lead.mobileNumber.take(7)} •••••"
                }

                Text(
                    text = displayPhone,
                    style = MaterialTheme.typography.bodyMedium,
                    color = LuxuryGoldLight,
                    fontWeight = FontWeight.SemiBold
                )

                Text(
                    text = "Outbound masked telephony proxy • Telephony ID: BNR-TRUNK-02",
                    style = MaterialTheme.typography.labelSmall,
                    color = MutedText,
                    fontSize = 10.sp,
                    modifier = Modifier.padding(top = 4.dp)
                )

                Spacer(modifier = Modifier.height(20.dp))

                when (callState) {
                    "CONNECTING" -> {
                        CircularProgressIndicator(
                            color = LuxuryGold,
                            modifier = Modifier.size(28.dp),
                            strokeWidth = 2.5.dp
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "Bridging secure call through Bombay Nest IVR...",
                            style = MaterialTheme.typography.bodySmall,
                            color = CleanWhite
                        )
                    }
                    "IN_CALL" -> {
                        val minutes = callDuration / 60
                        val seconds = callDuration % 60
                        Text(
                            text = String.format("%02d:%02d", minutes, seconds),
                            style = MaterialTheme.typography.displaySmall,
                            color = SuccessGreen,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Call in progress • Audio recording compliant",
                            style = MaterialTheme.typography.labelSmall,
                            color = MutedText
                        )

                        Spacer(modifier = Modifier.height(20.dp))

                        Button(
                            onClick = { callState = "LOG_CALL" },
                            colors = ButtonDefaults.buttonColors(containerColor = AlertRed),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth().testTag("end_call_button")
                        ) {
                            Icon(imageVector = Icons.Default.CallEnd, contentDescription = null)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("End Call & Log Notes", color = Color.White)
                        }
                    }
                    "LOG_CALL" -> {
                        Text(
                            text = "Call completed (${callDuration}s)",
                            style = MaterialTheme.typography.labelLarge,
                            color = SuccessGreen,
                            fontWeight = FontWeight.Bold
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        OutlinedTextField(
                            value = notes,
                            onValueChange = { notes = it },
                            label = { Text("Call Discussion & Next Action") },
                            placeholder = { Text("Client discussed budget, scheduled site visit, etc.") },
                            modifier = Modifier.fillMaxWidth().height(100.dp).testTag("call_notes_input"),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = LuxuryGold,
                                unfocusedBorderColor = MidnightNavyBorder,
                                focusedTextColor = CleanWhite,
                                unfocusedTextColor = CleanWhite
                            )
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        Text(
                            text = "Update Pipeline Status (Optional):",
                            style = MaterialTheme.typography.labelSmall,
                            color = MutedText,
                            modifier = Modifier.align(Alignment.Start)
                        )

                        Spacer(modifier = Modifier.height(6.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf(LeadStatus.INTERESTED, LeadStatus.SITE_VISIT, LeadStatus.NEGOTIATION).forEach { s ->
                                FilterChip(
                                    selected = selectedStatus == s,
                                    onClick = { selectedStatus = if (selectedStatus == s) null else s },
                                    label = { Text(s.name.replace("_", " "), fontSize = 10.sp) },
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
                                onCallFinished(callDuration, notes.ifBlank { "Virtual call completed with client." }, selectedStatus)
                                onDismiss()
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth().testTag("save_call_log_button")
                        ) {
                            Icon(imageVector = Icons.Default.Save, contentDescription = null, tint = MidnightNavyDark)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Save to CRM Call History", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
