package com.example.data.local

import androidx.room.*
import com.example.data.model.*
import kotlinx.coroutines.flow.Flow

@Dao
interface UserDao {
    @Query("SELECT * FROM users ORDER BY role ASC, name ASC")
    fun getAllUsers(): Flow<List<User>>

    @Query("SELECT * FROM users WHERE status = 'ACTIVE' ORDER BY name ASC")
    fun getActiveAgents(): Flow<List<User>>

    @Query("SELECT * FROM users WHERE userId = :userId LIMIT 1")
    suspend fun getUserById(userId: String): User?

    @Query("SELECT * FROM users WHERE email = :email LIMIT 1")
    suspend fun getUserByEmail(email: String): User?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertUser(user: User)

    @Update
    suspend fun updateUser(user: User)

    @Query("UPDATE users SET lastLoginAt = :timestamp WHERE userId = :userId")
    suspend fun updateLastLogin(userId: String, timestamp: Long)

    @Query("UPDATE users SET status = :status WHERE userId = :userId")
    suspend fun updateUserStatus(userId: String, status: UserStatus)

    @Query("UPDATE users SET passwordHash = :passwordHash, passwordSalt = :salt WHERE userId = :userId")
    suspend fun updatePassword(userId: String, passwordHash: String, salt: String)

    @Query("UPDATE users SET canViewUnmaskedContacts = :canView WHERE userId = :userId")
    suspend fun updateContactPermission(userId: String, canView: Boolean)

    @Delete
    suspend fun deleteUser(user: User)

    @Query("DELETE FROM users WHERE userId = :userId")
    suspend fun deleteUserById(userId: String)

    @Query("SELECT COUNT(*) FROM users")
    suspend fun getUserCount(): Int
}

@Dao
interface PropertyDao {
    @Query("SELECT * FROM properties WHERE availabilityStatus != 'ARCHIVED' ORDER BY addedDate DESC")
    fun getAllProperties(): Flow<List<Property>>

    @Query("SELECT * FROM properties WHERE category = :category AND availabilityStatus != 'ARCHIVED' ORDER BY addedDate DESC")
    fun getPropertiesByCategory(category: PropertyCategory): Flow<List<Property>>

    @Query("SELECT * FROM properties WHERE id = :id LIMIT 1")
    suspend fun getPropertyById(id: Long): Property?

    @Query("SELECT * FROM properties WHERE ownerContact = :contact OR (location = :location AND exactBuildingName = :buildingName AND configuration = :configuration) LIMIT 1")
    suspend fun findDuplicateProperty(contact: String, location: String, buildingName: String, configuration: String): Property?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertProperty(property: Property): Long

    @Update
    suspend fun updateProperty(property: Property)

    @Query("UPDATE properties SET availabilityStatus = :status WHERE id = :id")
    suspend fun updateAvailability(id: Long, status: PropertyAvailability)

    @Query("SELECT COUNT(*) FROM properties WHERE availabilityStatus != 'ARCHIVED'")
    fun getActivePropertyCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM properties WHERE availabilityStatus = 'AVAILABLE'")
    fun getAvailablePropertyCount(): Flow<Int>
}

@Dao
interface LeadDao {
    @Query("SELECT * FROM leads ORDER BY updatedAt DESC")
    fun getAllLeads(): Flow<List<Lead>>

    @Query("SELECT * FROM leads WHERE assignedAgentId = :agentId ORDER BY updatedAt DESC")
    fun getLeadsForAgent(agentId: String): Flow<List<Lead>>

    @Query("SELECT * FROM leads WHERE status = :status ORDER BY updatedAt DESC")
    fun getLeadsByStatus(status: LeadStatus): Flow<List<Lead>>

    @Query("SELECT * FROM leads WHERE id = :id LIMIT 1")
    suspend fun getLeadById(id: Long): Lead?

    @Query("SELECT * FROM leads WHERE mobileNumber = :phone LIMIT 1")
    suspend fun getLeadByPhone(phone: String): Lead?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLead(lead: Lead): Long

    @Update
    suspend fun updateLead(lead: Lead)

    @Query("UPDATE leads SET assignedAgentId = :agentId, assignedAgentName = :agentName, assignedAt = :assignedAt, status = 'CONTACTED', updatedAt = :assignedAt WHERE id = :leadId")
    suspend fun assignLead(leadId: Long, agentId: String, agentName: String, assignedAt: Long)

    @Query("UPDATE leads SET status = :status, updatedAt = :timestamp WHERE id = :leadId")
    suspend fun updateLeadStatus(leadId: Long, status: LeadStatus, timestamp: Long)

    @Query("SELECT COUNT(*) FROM leads")
    fun getTotalLeadCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM leads WHERE assignedAgentId = '' OR assignedAgentId IS NULL")
    fun getUnassignedLeadCount(): Flow<Int>
}

@Dao
interface ActivityDao {
    @Query("SELECT * FROM agent_activities ORDER BY timestamp DESC")
    fun getAllActivities(): Flow<List<AgentActivity>>

    @Query("SELECT * FROM agent_activities WHERE agentId = :agentId ORDER BY timestamp DESC")
    fun getActivitiesForAgent(agentId: String): Flow<List<AgentActivity>>

    @Query("SELECT * FROM agent_activities WHERE leadId = :leadId ORDER BY timestamp DESC")
    fun getActivitiesForLead(leadId: Long): Flow<List<AgentActivity>>

    @Query("SELECT * FROM agent_activities WHERE agentId = :agentId AND activityType = 'TWO_HOUR_UPDATE' ORDER BY timestamp DESC LIMIT 1")
    suspend fun getLatestTwoHourUpdate(agentId: String): AgentActivity?

    @Query("SELECT * FROM agent_activities WHERE agentId = :agentId ORDER BY timestamp DESC LIMIT 1")
    suspend fun getLatestActivity(agentId: String): AgentActivity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertActivity(activity: AgentActivity): Long
}

@Dao
interface AttendanceDao {
    @Query("SELECT * FROM attendance ORDER BY clockInTime DESC")
    fun getAllAttendance(): Flow<List<AttendanceRecord>>

    @Query("SELECT * FROM attendance WHERE agentId = :agentId AND dateString = :dateString LIMIT 1")
    suspend fun getTodayAttendance(agentId: String, dateString: String): AttendanceRecord?

    @Query("SELECT * FROM attendance WHERE agentId = :agentId ORDER BY clockInTime DESC")
    fun getAttendanceForAgent(agentId: String): Flow<List<AttendanceRecord>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAttendance(record: AttendanceRecord): Long

    @Update
    suspend fun updateAttendance(record: AttendanceRecord)
}

@Dao
interface WhatsAppInboxDao {
    @Query("SELECT * FROM whatsapp_inbox ORDER BY receivedAt DESC")
    fun getAllInboxMessages(): Flow<List<WhatsAppInboxMessage>>

    @Query("SELECT * FROM whatsapp_inbox WHERE status = 'PENDING_REVIEW' ORDER BY receivedAt DESC")
    fun getPendingMessages(): Flow<List<WhatsAppInboxMessage>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMessage(message: WhatsAppInboxMessage): Long

    @Update
    suspend fun updateMessage(message: WhatsAppInboxMessage)

    @Query("UPDATE whatsapp_inbox SET status = :status WHERE id = :id")
    suspend fun updateStatus(id: Long, status: WhatsAppParseStatus)
}
