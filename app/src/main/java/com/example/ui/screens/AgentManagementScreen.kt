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
import androidx.compose.ui.window.Dialog
import com.example.data.model.User
import com.example.data.model.UserRole
import com.example.data.model.UserStatus
import com.example.ui.CrmViewModel
import com.example.ui.components.formatInr
import com.example.ui.theme.*

@Composable
fun AgentManagementScreen(
    viewModel: CrmViewModel
) {
    val users by viewModel.allUsers.collectAsState()
    var showCreateDialog by remember { mutableStateOf(false) }
    var userForPasswordReset by remember { mutableStateOf<User?>(null) }
    var userForDeletion by remember { mutableStateOf<User?>(null) }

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

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "EMPLOYEE & AGENT MANAGEMENT",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold
                    )
                    Text(
                        text = "Role administration, credentials, and access control",
                        style = MaterialTheme.typography.bodySmall,
                        color = MutedText
                    )
                }

                Button(
                    onClick = { showCreateDialog = true },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    modifier = Modifier.testTag("open_create_employee_dialog")
                ) {
                    Icon(imageVector = Icons.Default.PersonAdd, contentDescription = null, tint = MidnightNavyDark, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("Add Agent", color = MidnightNavyDark, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = PaddingValues(bottom = 90.dp)
            ) {
                items(users, key = { it.userId }) { user ->
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
                        border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder),
                        modifier = Modifier.fillMaxWidth().testTag("user_row_${user.userId}")
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(
                                        modifier = Modifier
                                            .size(40.dp)
                                            .clip(CircleShape)
                                            .background(if (user.role == UserRole.ADMIN) LuxuryGoldContainer else SuccessGreen.copy(alpha = 0.2f))
                                            .border(1.dp, if (user.role == UserRole.ADMIN) LuxuryGold else SuccessGreen, CircleShape),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = user.name.take(1),
                                            fontWeight = FontWeight.Bold,
                                            color = if (user.role == UserRole.ADMIN) LuxuryGold else SuccessGreen
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Column {
                                        Text(
                                            text = user.name,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = CleanWhite
                                        )
                                        Text(
                                            text = "${user.userId} • ${user.email}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MutedText,
                                            fontSize = 11.sp
                                        )
                                    }
                                }

                                Surface(
                                    color = if (user.status == UserStatus.ACTIVE) SuccessGreen.copy(alpha = 0.2f) else AlertRed.copy(alpha = 0.2f),
                                    shape = RoundedCornerShape(6.dp)
                                ) {
                                    Text(
                                        text = user.status.name,
                                        color = if (user.status == UserStatus.ACTIVE) SuccessGreen else AlertRed,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Divider(color = MidnightNavyBorder)
                            Spacer(modifier = Modifier.height(10.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Role: ${when (user.role) { UserRole.ADMIN -> "Admin / Owner"; UserRole.MANAGER -> "Manager"; UserRole.SALES_AGENT -> "Associate" }}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = LuxuryGoldLight
                                    )
                                    Text(
                                        text = "Target Brokerage: ${formatInr(user.targetMonthlyBrokerage)}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MutedText,
                                        fontSize = 10.sp
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = if (user.canViewUnmaskedContacts) "Unmasked Contacts: Allowed" else "Unmasked Contacts: Masked",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = if (user.canViewUnmaskedContacts) WarningAmber else SuccessGreen,
                                            fontSize = 10.sp
                                        )
                                        if (user.userId != "BNR-ADM-001") {
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text(
                                                text = "• Toggle",
                                                color = LuxuryGold,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.clickable {
                                                    viewModel.updateContactPermission(user.userId, !user.canViewUnmaskedContacts)
                                                }
                                            )
                                        }
                                    }
                                }

                                if (user.userId != "BNR-ADM-001") {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        // Reset Password action
                                        IconButton(
                                            onClick = { userForPasswordReset = user },
                                            modifier = Modifier.size(32.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Key,
                                                contentDescription = "Assign Credentials",
                                                tint = LuxuryGold,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }

                                        // Activate / Deactivate button
                                        OutlinedButton(
                                            onClick = { viewModel.toggleEmployeeStatus(user) },
                                            colors = ButtonDefaults.outlinedButtonColors(
                                                contentColor = if (user.status == UserStatus.ACTIVE) AlertRed else SuccessGreen
                                            ),
                                            shape = RoundedCornerShape(8.dp),
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Text(if (user.status == UserStatus.ACTIVE) "Deactivate" else "Activate", fontSize = 10.sp)
                                        }

                                        // Delete user button
                                        IconButton(
                                            onClick = { userForDeletion = user },
                                            modifier = Modifier.size(32.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Default.Delete,
                                                contentDescription = "Delete User",
                                                tint = AlertRed,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateEmployeeDialog(
            onDismiss = { showCreateDialog = false },
            onCreate = { name, email, phone, role, pass, canViewUnmasked, target ->
                viewModel.createEmployeeAccount(name, email, phone, role, pass, canViewUnmasked, target)
                showCreateDialog = false
            }
        )
    }

    userForPasswordReset?.let { u ->
        ResetPasswordDialog(
            user = u,
            onDismiss = { userForPasswordReset = null },
            onReset = { newPass ->
                viewModel.resetEmployeePassword(
                    userId = u.userId,
                    newPass = newPass,
                    onSuccess = { userForPasswordReset = null },
                    onError = {}
                )
            }
        )
    }

    userForDeletion?.let { u ->
        AlertDialog(
            onDismissRequest = { userForDeletion = null },
            title = {
                Text("Confirm Account Deletion", color = AlertRed, fontWeight = FontWeight.Bold)
            },
            text = {
                Text(
                    text = "Are you sure you want to permanently delete ${u.name} (${u.userId})? Any active leads assigned to this agent will be unassigned and returned to the pool for reallocation.",
                    color = CleanWhite
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deleteEmployeeAccount(u)
                        userForDeletion = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = AlertRed)
                ) {
                    Text("Delete Account", color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { userForDeletion = null }) {
                    Text("Cancel", color = MutedText)
                }
            },
            containerColor = MidnightNavyCard
        )
    }
}

@Composable
fun ResetPasswordDialog(
    user: User,
    onDismiss: () -> Unit,
    onReset: (String) -> Unit
) {
    var newPassword by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().padding(16.dp)
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = "ASSIGN NEW CREDENTIALS",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = LuxuryGold
                )
                Text(
                    text = "Set a new secure password for ${user.name} (${user.userId})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedText
                )

                Spacer(modifier = Modifier.height(14.dp))

                OutlinedTextField(
                    value = newPassword,
                    onValueChange = {
                        newPassword = it
                        errorText = null
                    },
                    label = { Text("New Password") },
                    placeholder = { Text("Minimum 6 characters") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = LuxuryGold,
                        unfocusedBorderColor = MidnightNavyBorder,
                        focusedTextColor = CleanWhite,
                        unfocusedTextColor = CleanWhite
                    )
                )

                errorText?.let {
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(text = it, color = AlertRed, style = MaterialTheme.typography.bodySmall)
                }

                Spacer(modifier = Modifier.height(16.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) {
                        Text("Cancel", color = MutedText)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (newPassword.length < 6) {
                                errorText = "Password must be at least 6 characters"
                                return@Button
                            }
                            onReset(newPassword)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold)
                    ) {
                        Text("Save Password", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun CreateEmployeeDialog(
    onDismiss: () -> Unit,
    onCreate: (String, String, String, UserRole, String, Boolean, Double) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("+91 ") }
    var role by remember { mutableStateOf(UserRole.SALES_AGENT) }
    var password by remember { mutableStateOf("agent123") }
    var canViewUnmasked by remember { mutableStateOf(false) }
    var targetBrokerage by remember { mutableStateOf("800000") }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MidnightNavyCard),
            border = androidx.compose.foundation.BorderStroke(1.dp, LuxuryGold),
            modifier = Modifier.fillMaxWidth().testTag("create_employee_dialog")
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "NEW EMPLOYEE ONBOARDING",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = LuxuryGold
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(imageVector = Icons.Default.Close, contentDescription = "Close", tint = MutedText)
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Full Name *") },
                    modifier = Modifier.fillMaxWidth().testTag("new_employee_name"),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                )

                Spacer(modifier = Modifier.height(8.dp))

                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email Address *") },
                    modifier = Modifier.fillMaxWidth().testTag("new_employee_email"),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                )

                Spacer(modifier = Modifier.height(8.dp))

                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Mobile Number *") },
                    modifier = Modifier.fillMaxWidth(),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                )

                Spacer(modifier = Modifier.height(8.dp))

                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Assigned Login Password *") },
                    modifier = Modifier.fillMaxWidth().testTag("new_employee_password"),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = CleanWhite, unfocusedTextColor = CleanWhite)
                )

                Spacer(modifier = Modifier.height(10.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("Role:", style = MaterialTheme.typography.bodySmall, color = MutedText)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = role == UserRole.SALES_AGENT,
                                onClick = { role = UserRole.SALES_AGENT },
                                label = { Text("Sales Agent") },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = LuxuryGold,
                                    selectedLabelColor = MidnightNavyDark,
                                    containerColor = MidnightNavySurface,
                                    labelColor = CleanWhite
                                )
                            )
                            FilterChip(
                                selected = role == UserRole.ADMIN,
                                onClick = { role = UserRole.ADMIN },
                                label = { Text("Admin") },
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

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Allow Unmasked Contacts Access",
                        style = MaterialTheme.typography.bodySmall,
                        color = CleanWhite
                    )
                    Switch(
                        checked = canViewUnmasked,
                        onCheckedChange = { canViewUnmasked = it },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = LuxuryGold,
                            checkedTrackColor = LuxuryGoldContainer
                        )
                    )
                }

                Spacer(modifier = Modifier.height(16.dp))

                Button(
                    onClick = {
                        if (name.isBlank() || email.isBlank() || password.isBlank()) return@Button
                        onCreate(
                            name,
                            email,
                            phone,
                            role,
                            password,
                            canViewUnmasked,
                            targetBrokerage.toDoubleOrNull() ?: 800000.0
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = LuxuryGold),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp).testTag("save_new_employee_button")
                ) {
                    Text("GENERATE CREDENTIALS & SAVE", color = MidnightNavyDark, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
