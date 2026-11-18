package com.example.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.CrmViewModel
import com.example.ui.theme.*

@Composable
fun LoginScreen(
    viewModel: CrmViewModel,
    onLoginSuccess: () -> Unit
) {
    var userIdOrEmail by remember { mutableStateOf("BNR-ADM-001") }
    var password by remember { mutableStateOf("admin123") }
    var rememberMe by remember { mutableStateOf(true) }
    var passwordVisible by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    var showForgotPasswordDialog by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(DeepNavy, PrimaryNavyBlue, DeepNavy)
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp, vertical = 16.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Spacer(modifier = Modifier.height(12.dp))

            // Official Golden Logo Crest at Top
            Box(
                modifier = Modifier
                    .size(96.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .background(Color(0xFF0C2B59).copy(alpha = 0.5f))
                    .border(1.5.dp, PremiumGold.copy(alpha = 0.6f), RoundedCornerShape(22.dp))
                    .padding(10.dp),
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = painterResource(id = R.drawable.bnr_crest_gold_clean),
                    contentDescription = "Bombay Nest Realities Golden Logo",
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Fit
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            // Brand Name: "Bombay Nest" in white, "Realities" in premium golden colour
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Text(
                    text = "BOMBAY NEST ",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    letterSpacing = 1.5.sp
                )
                Text(
                    text = "REALITIES",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.Bold,
                    color = PremiumGold,
                    letterSpacing = 1.5.sp
                )
            }

            Text(
                text = "Delivering Dreams, Building Trust",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.85f),
                letterSpacing = 0.8.sp,
                modifier = Modifier.padding(top = 2.dp)
            )

            Text(
                text = "South Mumbai Luxury Real Estate CRM",
                style = MaterialTheme.typography.labelSmall,
                color = MutedText,
                letterSpacing = 0.5.sp,
                modifier = Modifier.padding(top = 4.dp)
            )

            Spacer(modifier = Modifier.height(24.dp))

            // Elegant White Login Card
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "EMPLOYEE PORTAL LOGIN",
                        style = MaterialTheme.typography.labelLarge,
                        color = PrimaryNavyBlue,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.sp
                    )

                    Text(
                        text = "Enter your assigned credentials to access CRM",
                        style = MaterialTheme.typography.bodySmall,
                        color = LightMutedText,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 2.dp)
                    )

                    Spacer(modifier = Modifier.height(18.dp))

                    // Employee ID / User ID field
                    OutlinedTextField(
                        value = userIdOrEmail,
                        onValueChange = {
                            userIdOrEmail = it
                            errorMessage = null
                        },
                        label = { Text("Employee ID / Email") },
                        placeholder = { Text("BNR-ADM-001 or email") },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Badge,
                                contentDescription = null,
                                tint = PrimaryNavyBlue
                            )
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("login_userid_input"),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = PrimaryNavyBlue,
                            unfocusedBorderColor = Color(0xFFD6DCE7),
                            focusedLabelColor = PrimaryNavyBlue,
                            unfocusedLabelColor = LightMutedText,
                            focusedTextColor = DarkText,
                            unfocusedTextColor = DarkText,
                            focusedContainerColor = Color(0xFFF9FAFC),
                            unfocusedContainerColor = Color(0xFFF9FAFC)
                        )
                    )

                    Spacer(modifier = Modifier.height(14.dp))

                    // Password field
                    OutlinedTextField(
                        value = password,
                        onValueChange = {
                            password = it
                            errorMessage = null
                        },
                        label = { Text("Password") },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Lock,
                                contentDescription = null,
                                tint = PrimaryNavyBlue
                            )
                        },
                        trailingIcon = {
                            IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                Icon(
                                    imageVector = if (passwordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                    contentDescription = if (passwordVisible) "Hide password" else "Show password",
                                    tint = LightMutedText
                                )
                            }
                        },
                        visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("login_password_input"),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = PrimaryNavyBlue,
                            unfocusedBorderColor = Color(0xFFD6DCE7),
                            focusedLabelColor = PrimaryNavyBlue,
                            unfocusedLabelColor = LightMutedText,
                            focusedTextColor = DarkText,
                            unfocusedTextColor = DarkText,
                            focusedContainerColor = Color(0xFFF9FAFC),
                            unfocusedContainerColor = Color(0xFFF9FAFC)
                        )
                    )

                    Spacer(modifier = Modifier.height(8.dp))

                    // Persistent Login Session Toggle & Forgot Password
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = rememberMe,
                                onCheckedChange = { rememberMe = it },
                                colors = CheckboxDefaults.colors(
                                    checkedColor = PrimaryNavyBlue,
                                    checkmarkColor = Color.White
                                )
                            )
                            Text(
                                text = "Keep me signed in",
                                style = MaterialTheme.typography.bodySmall,
                                color = DarkText,
                                fontSize = 12.sp
                            )
                        }

                        TextButton(
                            onClick = { showForgotPasswordDialog = true },
                            modifier = Modifier.testTag("forgot_password_button")
                        ) {
                            Text(
                                text = "Forgot Password?",
                                color = PrimaryNavyBlue,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 12.sp
                            )
                        }
                    }

                    errorMessage?.let { err ->
                        Spacer(modifier = Modifier.height(8.dp))
                        Surface(
                            color = AlertRed.copy(alpha = 0.12f),
                            shape = RoundedCornerShape(8.dp),
                            border = androidx.compose.foundation.BorderStroke(0.5.dp, AlertRed),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = err,
                                color = AlertRed,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(16.dp))

                    // Premium Gold / Navy Sign In Button
                    Button(
                        onClick = {
                            if (userIdOrEmail.isBlank() || password.isBlank()) {
                                errorMessage = "Please enter both User ID/Email and Password."
                                return@Button
                            }
                            isLoading = true
                            errorMessage = null
                            viewModel.loginWithCredentials(
                                userIdOrEmail = userIdOrEmail.trim(),
                                pass = password,
                                rememberMe = rememberMe,
                                onSuccess = {
                                    isLoading = false
                                    onLoginSuccess()
                                },
                                onError = {
                                    isLoading = false
                                    errorMessage = it
                                }
                            )
                        },
                        enabled = !isLoading,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = PremiumGold,
                            contentColor = DeepNavy
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("login_submit_button")
                    ) {
                        if (isLoading) {
                            CircularProgressIndicator(
                                color = DeepNavy,
                                modifier = Modifier.size(24.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Login,
                                    contentDescription = null,
                                    tint = DeepNavy,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = "SECURE SIGN IN",
                                    color = DeepNavy,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    letterSpacing = 1.sp
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Minimal clean quick fill for testing
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Fill: ",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedText,
                    fontSize = 12.sp
                )
                Text(
                    text = "Admin (Anil)",
                    style = MaterialTheme.typography.bodySmall,
                    color = PremiumGold,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                    modifier = Modifier
                        .clickable {
                            userIdOrEmail = "BNR-ADM-001"
                            password = "admin123"
                        }
                        .testTag("quick_login_admin")
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                )
                Text("•", color = MutedText, fontSize = 12.sp)
                Text(
                    text = "Agent (Rohan)",
                    style = MaterialTheme.typography.bodySmall,
                    color = PremiumGold,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 12.sp,
                    modifier = Modifier
                        .clickable {
                            userIdOrEmail = "BNR-AGT-101"
                            password = "agent123"
                        }
                        .testTag("quick_login_agent")
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            Text(
                text = "Worli Head Office: Unit 115, Tv Industrial Estate, Mumbai 400030",
                style = MaterialTheme.typography.bodySmall,
                color = MutedText,
                fontSize = 10.sp,
                textAlign = TextAlign.Center
            )

            Spacer(modifier = Modifier.height(8.dp))
        }
    }

    // Forgot Password & Access Recovery Dialog
    if (showForgotPasswordDialog) {
        AlertDialog(
            onDismissRequest = { showForgotPasswordDialog = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = Icons.Default.LockReset,
                        contentDescription = null,
                        tint = PremiumGold,
                        modifier = Modifier.size(24.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Password Recovery",
                        color = PremiumGold,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.titleMedium
                    )
                }
            },
            text = {
                Column {
                    Text(
                        text = "For security and data integrity, Bombay Nest Realities user credentials are systematically provisioned and reset by the Admin / Owner.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = DeepNavy,
                        border = androidx.compose.foundation.BorderStroke(1.dp, MidnightNavyBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(
                                text = "Admin Support Contact:",
                                style = MaterialTheme.typography.labelMedium,
                                color = PremiumGold,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Anil Patil (Founder / Admin)\nPhone: +91 9892000580 / +91 9892398400\nEmail: anilrealities@gmail.com\nOffice: Unit 115, 1st Floor, Tv Industrial Estate, Worli, Mumbai",
                                style = MaterialTheme.typography.bodySmall,
                                color = Color.White.copy(alpha = 0.9f)
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "Default passwords for initial setup:\nAdmin: admin123 | Agent: agent123",
                        style = MaterialTheme.typography.labelSmall,
                        color = LightGold
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = { showForgotPasswordDialog = false },
                    colors = ButtonDefaults.buttonColors(containerColor = PremiumGold)
                ) {
                    Text("OK", color = DeepNavy, fontWeight = FontWeight.Bold)
                }
            },
            containerColor = MidnightNavyCard
        )
    }
}
