package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.model.*
import com.example.data.repository.CrmRepository
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

enum class CrmScreen {
    ADMIN_DASHBOARD,
    AGENT_DASHBOARD,
    INVENTORY,
    LEAD_PIPELINE,
    FOLLOW_UPS,
    WHATSAPP_INBOX,
    TWO_HOUR_UPDATES,
    AGENT_MANAGEMENT,
    REPORTS_ANALYTICS,
    MORE_SETTINGS
}

class CrmViewModel(application: Application) : AndroidViewModel(application) {
    val repository = CrmRepository(application)

    // Current Authenticated User Session
    private val _currentUser = MutableStateFlow<User?>(null)
    val currentUser: StateFlow<User?> = _currentUser.asStateFlow()

    // Navigation Screen
    private val _currentScreen = MutableStateFlow(CrmScreen.ADMIN_DASHBOARD)
    val currentScreen: StateFlow<CrmScreen> = _currentScreen.asStateFlow()

    // Data streams from repository
    val allUsers: StateFlow<List<User>> = repository.userDao.getAllUsers()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val activeAgents: StateFlow<List<User>> = repository.userDao.getActiveAgents()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allProperties: StateFlow<List<Property>> = repository.propertyDao.getAllProperties()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allLeads: StateFlow<List<Lead>> = repository.leadDao.getAllLeads()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allActivities: StateFlow<List<AgentActivity>> = repository.activityDao.getAllActivities()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val allAttendance: StateFlow<List<AttendanceRecord>> = repository.attendanceDao.getAllAttendance()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val whatsAppInbox: StateFlow<List<WhatsAppInboxMessage>> = repository.whatsAppInboxDao.getAllInboxMessages()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // 2-Hour Mandatory Update State
    private val _isTwoHourUpdateOverdue = MutableStateFlow(false)
    val isTwoHourUpdateOverdue: StateFlow<Boolean> = _isTwoHourUpdateOverdue.asStateFlow()

    private val _minutesUntilUpdate = MutableStateFlow(120L)
    val minutesUntilUpdate: StateFlow<Long> = _minutesUntilUpdate.asStateFlow()

    // Active attendance for current user
    private val _todayAttendance = MutableStateFlow<AttendanceRecord?>(null)
    val todayAttendance: StateFlow<AttendanceRecord?> = _todayAttendance.asStateFlow()

    // Search & Filter States
    var selectedCategory = MutableStateFlow<PropertyCategory?>(null)
    var propertySearchQuery = MutableStateFlow("")
    var leadSearchQuery = MutableStateFlow("")
    var selectedLeadStatus = MutableStateFlow<LeadStatus?>(null)

    // Alert & Dialog Feedback
    private val _snackbarMessage = MutableStateFlow<String?>(null)
    val snackbarMessage: StateFlow<String?> = _snackbarMessage.asStateFlow()

    private val _passwordChangeRequired = MutableStateFlow<User?>(null)
    val passwordChangeRequired: StateFlow<User?> = _passwordChangeRequired.asStateFlow()
    private var pendingRememberMe: Boolean = true

    // Independent theme preference per employee (Default: false = Light Mode)
    private val _isDarkMode = MutableStateFlow(false)
    val isDarkMode: StateFlow<Boolean> = _isDarkMode.asStateFlow()

    init {
        viewModelScope.launch {
            // Do not seed demo users, properties or leads into a production-authenticated app.
            // Local Room data is retained; shared server-backed sync is introduced in the next phase.
            // Check for existing persistent login session
            val savedUser = repository.restoreSavedSession()
            if (savedUser != null) {
                _currentUser.value = savedUser
                _isDarkMode.value = repository.sessionManager.getThemePreference(savedUser.userId)
                _currentScreen.value = if (savedUser.role == UserRole.ADMIN) CrmScreen.ADMIN_DASHBOARD else CrmScreen.AGENT_DASHBOARD
                checkTwoHourCompliance()
                loadTodayAttendance()
            } else {
                _currentUser.value = null
                _isDarkMode.value = repository.sessionManager.getThemePreference(null)
            }
        }

        // Periodic ticker to check 2-hour compliance every minute
        viewModelScope.launch {
            while (true) {
                delay(60000L)
                checkTwoHourCompliance()
            }
        }
    }

    /**
     * Toggles between Light and Dark mode for active employee.
     * Saved independently per employee ID and updates UI instantly.
     */
    fun toggleTheme() {
        setDarkMode(!_isDarkMode.value)
    }

    /**
     * Explicitly sets theme mode for active employee.
     */
    fun setDarkMode(dark: Boolean) {
        _isDarkMode.value = dark
        val userId = _currentUser.value?.userId
        repository.sessionManager.setThemePreference(userId, dark)
        _snackbarMessage.value = if (dark) "Switched to Luxury Dark Mode" else "Switched to Crisp Light Mode"
    }

    fun navigateTo(screen: CrmScreen) {
        // Enforce 2-hour compliance for Sales Agents
        val user = _currentUser.value
        if (user != null && user.role == UserRole.SALES_AGENT && _isTwoHourUpdateOverdue.value) {
            if (screen != CrmScreen.TWO_HOUR_UPDATES && screen != CrmScreen.AGENT_DASHBOARD) {
                _snackbarMessage.value = "Access restricted: 2-Hour Mandatory Lead Update is overdue!"
                _currentScreen.value = CrmScreen.TWO_HOUR_UPDATES
                return
            }
        }

        // Role-Based Route Protection: Agents cannot access Admin-only modules
        if (user != null && user.role != UserRole.ADMIN) {
            if (screen == CrmScreen.ADMIN_DASHBOARD || screen == CrmScreen.AGENT_MANAGEMENT || screen == CrmScreen.REPORTS_ANALYTICS) {
                _snackbarMessage.value = "Access denied: Admin/Manager privileges required."
                _currentScreen.value = CrmScreen.AGENT_DASHBOARD
                return
            }
        }

        _currentScreen.value = screen
    }

    /**
     * Local account switching bypasses the server's authenticated identity.
     * Require a fresh server login instead of changing the client-side role.
     */
    fun switchUser(user: User) {
        _snackbarMessage.value = "For account security, sign out and sign in with ${user.name}'s own CRM credentials."
    }

    fun loginWithCredentials(
        userIdOrEmail: String,
        pass: String,
        rememberMe: Boolean = true,
        onSuccess: () -> Unit,
        onError: (String) -> Unit
    ) {
        viewModelScope.launch {
            val result = repository.authenticateUser(userIdOrEmail, pass)
            result.onSuccess { user ->
                if (user.mustChangePasswordOnFirstLogin) {
                    pendingRememberMe = rememberMe
                    _passwordChangeRequired.value = user
                    _snackbarMessage.value = "Set a permanent password to finish activating your account."
                    onSuccess()
                    return@onSuccess
                }
                _currentUser.value = user
                repository.sessionManager.saveSession(user.userId, user.role.name, rememberMe)
                _isDarkMode.value = repository.sessionManager.getThemePreference(user.userId)
                _currentScreen.value = if (user.role == UserRole.ADMIN) CrmScreen.ADMIN_DASHBOARD else CrmScreen.AGENT_DASHBOARD
                checkTwoHourCompliance()
                loadTodayAttendance()
                _snackbarMessage.value = "Welcome back, ${user.name}!"
                onSuccess()
            }.onFailure { err ->
                onError(err.message ?: "Authentication failed.")
            }
        }
    }

    fun completeFirstLoginPasswordChange(
        temporaryPassword: String,
        newPassword: String,
        onSuccess: () -> Unit,
        onError: (String) -> Unit
    ) {
        val pendingUser = _passwordChangeRequired.value
        if (pendingUser == null) {
            onError("No first-login password change is pending. Please sign in again.")
            return
        }
        viewModelScope.launch {
            val result = repository.completeFirstLoginPasswordChange(
                userId = pendingUser.userId,
                temporaryPassword = temporaryPassword,
                newPassword = newPassword,
                rememberMe = pendingRememberMe
            )
            result.onSuccess { user ->
                _passwordChangeRequired.value = null
                _currentUser.value = user
                _isDarkMode.value = repository.sessionManager.getThemePreference(user.userId)
                _currentScreen.value = if (user.role == UserRole.ADMIN) CrmScreen.ADMIN_DASHBOARD else CrmScreen.AGENT_DASHBOARD
                checkTwoHourCompliance()
                loadTodayAttendance()
                _snackbarMessage.value = "Permanent password saved. Welcome, ${user.name}!"
                onSuccess()
            }.onFailure { error ->
                onError(error.message ?: "Unable to update your password.")
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            runCatching { repository.logoutServerSession() }
            _currentUser.value = null
            _isDarkMode.value = repository.sessionManager.getThemePreference(null)
            _snackbarMessage.value = "Logged out securely."
        }
    }

    private fun checkTwoHourCompliance() {
        val user = _currentUser.value ?: return
        if (user.role != UserRole.SALES_AGENT) {
            _isTwoHourUpdateOverdue.value = false
            _minutesUntilUpdate.value = 120L
            return
        }
        viewModelScope.launch {
            val (isDue, remaining) = repository.checkAgentTwoHourUpdateDue(user.userId)
            _isTwoHourUpdateOverdue.value = isDue
            _minutesUntilUpdate.value = remaining
        }
    }

    private fun loadTodayAttendance() {
        val user = _currentUser.value ?: return
        viewModelScope.launch {
            val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
            _todayAttendance.value = repository.attendanceDao.getTodayAttendance(user.userId, todayStr)
        }
    }

    fun clockIn() {
        val user = _currentUser.value ?: return
        viewModelScope.launch {
            val rec = repository.clockInAgent(user.userId, user.name)
            _todayAttendance.value = rec
            _snackbarMessage.value = if (rec.isLateLogin) "Clocked in at ${SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date(rec.clockInTime))} (Late Login recorded)" else "Clocked in successfully (On Time)"
        }
    }

    fun clockOut() {
        val user = _currentUser.value ?: return
        viewModelScope.launch {
            repository.clockOutAgent(user.userId)
            loadTodayAttendance()
            _snackbarMessage.value = "Clocked out successfully."
        }
    }

    // --- Property Management Operations ---
    fun addProperty(
        property: Property,
        onSuccess: () -> Unit,
        onDuplicate: (Property) -> Unit
    ) {
        viewModelScope.launch {
            val dup = repository.checkPropertyDuplicate(
                contact = property.ownerContact,
                location = property.location,
                buildingName = property.exactBuildingName,
                config = property.configuration
            )
            if (dup != null) {
                onDuplicate(dup)
                return@launch
            }
            repository.propertyDao.insertProperty(property)
            _snackbarMessage.value = "Property '${property.title}' added to inventory."
            onSuccess()
        }
    }

    fun updateProperty(property: Property) {
        viewModelScope.launch {
            repository.propertyDao.updateProperty(property)
            _snackbarMessage.value = "Property '${property.title}' updated."
        }
    }

    fun updatePropertyAvailability(propertyId: Long, status: PropertyAvailability) {
        viewModelScope.launch {
            repository.propertyDao.updateAvailability(propertyId, status)
            _snackbarMessage.value = "Property status updated to $status"
        }
    }

    // --- Lead Pipeline Operations ---
    fun addLead(lead: Lead, onSuccess: () -> Unit) {
        viewModelScope.launch {
            val id = repository.leadDao.insertLead(lead)
            if (lead.assignedAgentId.isNotBlank()) {
                repository.activityDao.insertActivity(
                    AgentActivity(
                        agentId = lead.assignedAgentId,
                        agentName = lead.assignedAgentName,
                        leadId = id,
                        leadName = lead.clientName,
                        activityType = ActivityType.LEAD_ASSIGNED,
                        notes = "Lead allocated to ${lead.assignedAgentName} via Admin Panel."
                    )
                )
            }
            _snackbarMessage.value = "Lead '${lead.clientName}' added to pipeline."
            onSuccess()
        }
    }

    fun updateLead(lead: Lead) {
        viewModelScope.launch {
            repository.leadDao.updateLead(lead.copy(updatedAt = System.currentTimeMillis()))
            _snackbarMessage.value = "Lead '${lead.clientName}' updated."
        }
    }

    fun updateLeadStatus(lead: Lead, newStatus: LeadStatus, remarks: String) {
        viewModelScope.launch {
            val user = _currentUser.value ?: return@launch
            repository.leadDao.updateLeadStatus(lead.id, newStatus, System.currentTimeMillis())
            repository.activityDao.insertActivity(
                AgentActivity(
                    agentId = user.userId,
                    agentName = user.name,
                    leadId = lead.id,
                    leadName = lead.clientName,
                    activityType = ActivityType.STATUS_CHANGE,
                    notes = "Pipeline advanced from ${lead.status} to $newStatus: $remarks"
                )
            )
            _snackbarMessage.value = "Lead moved to $newStatus"
        }
    }

    fun assignLead(leadId: Long, agent: User) {
        viewModelScope.launch {
            val lead = repository.leadDao.getLeadById(leadId) ?: return@launch
            val now = System.currentTimeMillis()
            repository.leadDao.assignLead(leadId, agent.userId, agent.name, now)
            repository.activityDao.insertActivity(
                AgentActivity(
                    agentId = agent.userId,
                    agentName = agent.name,
                    leadId = leadId,
                    leadName = lead.clientName,
                    activityType = ActivityType.LEAD_ASSIGNED,
                    notes = "Lead reassigned to ${agent.name} with instant push notification."
                )
            )
            _snackbarMessage.value = "Lead assigned to ${agent.name}."
        }
    }

    // --- Two-Hour Mandatory Update Submission ---
    fun submitTwoHourUpdate(leadId: Long, leadName: String, notes: String, nextFollowUp: Long?, onSuccess: () -> Unit) {
        viewModelScope.launch {
            val user = _currentUser.value ?: return@launch
            repository.activityDao.insertActivity(
                AgentActivity(
                    agentId = user.userId,
                    agentName = user.name,
                    leadId = leadId,
                    leadName = leadName,
                    activityType = ActivityType.TWO_HOUR_UPDATE,
                    notes = "Mandatory 2-Hour Update: $notes",
                    nextFollowUpDate = nextFollowUp,
                    timestamp = System.currentTimeMillis()
                )
            )
            // Update lead's updated timestamp and follow-up
            val lead = repository.leadDao.getLeadById(leadId)
            if (lead != null) {
                repository.leadDao.updateLead(
                    lead.copy(
                        comments = "${lead.comments}\n[${SimpleDateFormat("dd/MM hh:mm a", Locale.getDefault()).format(Date())}] $notes",
                        nextFollowUpDate = nextFollowUp ?: lead.nextFollowUpDate,
                        updatedAt = System.currentTimeMillis()
                    )
                )
            }
            checkTwoHourCompliance()
            _snackbarMessage.value = "2-Hour Mandatory Update recorded successfully. Full access unlocked."
            onSuccess()
        }
    }

    // --- Log Masked Phone Call Activity ---
    fun logCallActivity(lead: Lead, durationSeconds: Int, notes: String, newStatus: LeadStatus? = null) {
        viewModelScope.launch {
            val user = _currentUser.value ?: return@launch
            repository.activityDao.insertActivity(
                AgentActivity(
                    agentId = user.userId,
                    agentName = user.name,
                    leadId = lead.id,
                    leadName = lead.clientName,
                    activityType = ActivityType.CALL_LOG,
                    callDurationSeconds = durationSeconds,
                    notes = "Virtual Masked Telephony Call (${durationSeconds}s): $notes",
                    timestamp = System.currentTimeMillis()
                )
            )
            val updatedComments = "${lead.comments}\n[Call Log: ${durationSeconds}s]: $notes"
            repository.leadDao.updateLead(
                lead.copy(
                    comments = updatedComments,
                    status = newStatus ?: lead.status,
                    updatedAt = System.currentTimeMillis()
                )
            )
            _snackbarMessage.value = "Call of ${durationSeconds}s logged to lead record."
        }
    }

    // --- WhatsApp Inbox Operations ---
    fun importWhatsAppMessage(rawText: String, sender: String) {
        viewModelScope.launch {
            val parsed = repository.parseWhatsAppMessage(rawText, sender)
            // Check for duplicates
            val dup = repository.checkPropertyDuplicate(
                contact = parsed.extractedContact,
                location = parsed.extractedLocation,
                buildingName = parsed.extractedBuildingName,
                config = parsed.extractedConfiguration
            )
            val messageToInsert = if (dup != null) {
                parsed.copy(
                    isPotentialDuplicate = true,
                    duplicateReason = "Potential match: '${dup.title}' (ID: ${dup.id}) with same building/contact."
                )
            } else {
                parsed
            }
            repository.whatsAppInboxDao.insertMessage(messageToInsert)
            _snackbarMessage.value = "WhatsApp message parsed and added to inbox for review."
        }
    }

    fun approveWhatsAppToInventory(msg: WhatsAppInboxMessage, editedProperty: Property) {
        viewModelScope.launch {
            val id = repository.propertyDao.insertProperty(editedProperty)
            repository.whatsAppInboxDao.updateStatus(msg.id, WhatsAppParseStatus.APPROVED_INSERTED)
            _snackbarMessage.value = "Approved! Property inserted into inventory with ID #$id"
        }
    }

    fun discardWhatsAppMessage(msgId: Long) {
        viewModelScope.launch {
            repository.whatsAppInboxDao.updateStatus(msgId, WhatsAppParseStatus.DISCARDED)
            _snackbarMessage.value = "Message discarded."
        }
    }

    // --- Employee Management (Admin only) ---
    fun createEmployeeAccount(
        name: String,
        email: String,
        phone: String,
        role: UserRole,
        pass: String,
        canViewUnmasked: Boolean,
        targetBrokerage: Double,
        onSuccess: (User) -> Unit = {},
        onError: (String) -> Unit = {}
    ) {
        viewModelScope.launch {
            val result = repository.createUserAccount(
                name = name,
                email = email,
                phone = phone,
                role = role,
                plainPassword = pass,
                canViewUnmasked = canViewUnmasked,
                targetBrokerage = targetBrokerage
            )
            result.onSuccess { newUser ->
                _snackbarMessage.value = "Employee account created! User ID: ${newUser.userId}"
                onSuccess(newUser)
            }.onFailure { err ->
                val msg = err.message ?: "Failed to create employee account"
                _snackbarMessage.value = msg
                onError(msg)
            }
        }
    }

    fun deleteEmployeeAccount(user: User) {
        viewModelScope.launch {
            val result = repository.deleteUserAccount(user.userId)
            result.onSuccess {
                _snackbarMessage.value = "Employee ${user.name} (${user.userId}) deleted and leads unassigned."
            }.onFailure { err ->
                _snackbarMessage.value = err.message ?: "Could not delete user."
            }
        }
    }

    fun resetEmployeePassword(userId: String, newPass: String, onSuccess: () -> Unit, onError: (String) -> Unit) {
        viewModelScope.launch {
            val result = repository.resetUserPassword(userId, newPass)
            result.onSuccess {
                _snackbarMessage.value = "Password updated securely for $userId"
                onSuccess()
            }.onFailure { err ->
                val msg = err.message ?: "Failed to update password."
                _snackbarMessage.value = msg
                onError(msg)
            }
        }
    }

    fun updateContactPermission(userId: String, canView: Boolean) {
        viewModelScope.launch {
            repository.updateUserContactPermission(userId, canView)
            _snackbarMessage.value = "Privacy permissions updated."
        }
    }

    fun toggleEmployeeStatus(user: User) {
        viewModelScope.launch {
            val newStatus = if (user.status == UserStatus.ACTIVE) UserStatus.INACTIVE else UserStatus.ACTIVE
            repository.userDao.updateUserStatus(user.userId, newStatus)
            _snackbarMessage.value = "${user.name} is now $newStatus"
        }
    }

    fun clearSnackbar() {
        _snackbarMessage.value = null
    }
}
