package com.example.data.model

import androidx.room.Entity
import androidx.room.PrimaryKey

enum class UserRole {
    ADMIN,
    MANAGER,
    SALES_AGENT
}

enum class UserStatus {
    ACTIVE,
    INACTIVE
}

@Entity(tableName = "users")
data class User(
    @PrimaryKey
    val userId: String, // e.g., "BNR-ADM-001", "BNR-AGT-101"
    val name: String,
    val email: String,
    val phone: String,
    val role: UserRole,
    val passwordHash: String, // SHA-256 salted cryptographic hash
    val passwordSalt: String = "", // Cryptographic salt per account
    val status: UserStatus = UserStatus.ACTIVE,
    val canViewUnmaskedContacts: Boolean = false,
    val mustChangePasswordOnFirstLogin: Boolean = false,
    val targetMonthlyBrokerage: Double = 500000.0,
    val createdAt: Long = System.currentTimeMillis(),
    val lastLoginAt: Long = 0L,
    val lastActivityAt: Long = 0L
)

enum class PropertyCategory {
    RESIDENTIAL,
    COMMERCIAL,
    LEASING,
    OUTRIGHT
}

enum class PropertyAvailability {
    AVAILABLE,
    UNDER_OFFER,
    RENTED,
    SOLD,
    ARCHIVED
}

@Entity(tableName = "properties")
data class Property(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val title: String,
    val category: PropertyCategory,
    val propertyType: String, // e.g. "3 BHK Luxury Apartment", "Penthouse", "Grade-A Commercial Office"
    val location: String, // e.g. "Worli", "Lower Parel", "Bandra West", "Prabhadevi"
    val exactBuildingName: String, // e.g. "Raheja Artesia", "Lodha World One", "Palais Royale"
    val carpetAreaSqFt: Double,
    val saleableAreaSqFt: Double,
    val configuration: String, // e.g. "3 BHK", "4 BHK", "Commercial Bare Shell"
    val rentOrSalePrice: Double, // In INR (e.g. 45000000 for 4.5 Cr, or 250000 for 2.5L/mo)
    val depositAmount: Double = 0.0,
    val furnishingStatus: String, // "Fully Furnished", "Semi Furnished", "Unfurnished", "Bare Shell"
    val floor: String, // e.g. "24th Floor", "Higher Floor"
    val parkingSpaces: Int = 2,
    val frontage: String = "", // For commercial retail/showrooms
    val ownerName: String,
    val ownerContact: String,
    val brokerName: String = "",
    val brokerContact: String = "",
    val photoResourceName: String = "logo_mark_navy",
    val description: String,
    val availabilityStatus: PropertyAvailability = PropertyAvailability.AVAILABLE,
    val addedDate: Long = System.currentTimeMillis(),
    val assignedAgentId: String = "",
    val assignedAgentName: String = "",
    val internalRemarks: String = "",
    val expectedBrokerage: Double = 0.0
)

enum class LeadStatus {
    NEW,
    CONTACTED,
    INTERESTED,
    SITE_VISIT,
    NEGOTIATION,
    CONVERTED,
    LOST
}

@Entity(tableName = "leads")
data class Lead(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val clientName: String,
    val mobileNumber: String,
    val requirement: String,
    val propertyCategory: PropertyCategory,
    val preferredLocation: String,
    val budget: Double,
    val areaRequirementSqFt: Double = 0.0,
    val configuration: String,
    val leadSource: String, // "WhatsApp", "Housing.com", "99acres", "HNI Referral", "Direct Walk-in"
    val assignedAgentId: String = "",
    val assignedAgentName: String = "",
    val assignedAt: Long = 0L,
    val status: LeadStatus = LeadStatus.NEW,
    val nextFollowUpDate: Long = 0L,
    val comments: String = "",
    val matchedPropertyId: Long? = null,
    val dealValue: Double = 0.0,
    val closedBrokerage: Double = 0.0,
    val lastAgentResponseMinutes: Int = 0,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

enum class ActivityType {
    CALL_LOG,
    SITE_VISIT_SCHEDULED,
    SITE_VISIT_COMPLETED,
    NEGOTIATION_UPDATE,
    FOLLOW_UP_LOG,
    TWO_HOUR_UPDATE,
    STATUS_CHANGE,
    LEAD_ASSIGNED
}

@Entity(tableName = "agent_activities")
data class AgentActivity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val agentId: String,
    val agentName: String,
    val leadId: Long? = null,
    val leadName: String = "",
    val propertyId: Long? = null,
    val propertyTitle: String = "",
    val activityType: ActivityType,
    val notes: String,
    val timestamp: Long = System.currentTimeMillis(),
    val callDurationSeconds: Int = 0,
    val nextFollowUpDate: Long? = null
)

@Entity(tableName = "attendance")
data class AttendanceRecord(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val agentId: String,
    val agentName: String,
    val dateString: String, // "YYYY-MM-DD"
    val clockInTime: Long,
    val clockOutTime: Long? = null,
    val workingHoursMinutes: Int = 0,
    val isLateLogin: Boolean = false, // True if after 10:00 AM
    val status: String = "PRESENT"
)

enum class WhatsAppParseStatus {
    PENDING_REVIEW,
    APPROVED_INSERTED,
    DISCARDED,
    DUPLICATE_FLAGGED
}

@Entity(tableName = "whatsapp_inbox")
data class WhatsAppInboxMessage(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val rawMessage: String,
    val senderInfo: String = "WhatsApp Forward / Group",
    val extractedPropertyType: String = "",
    val extractedCategory: PropertyCategory = PropertyCategory.RESIDENTIAL,
    val extractedLocation: String = "",
    val extractedBuildingName: String = "",
    val extractedAreaSqFt: Double = 0.0,
    val extractedConfiguration: String = "",
    val extractedPrice: Double = 0.0,
    val extractedDeposit: Double = 0.0,
    val extractedFurnishing: String = "Furnished",
    val extractedContact: String = "",
    val extractedOwnerBrokerName: String = "",
    val extractedRemarks: String = "",
    val isPotentialDuplicate: Boolean = false,
    val duplicateReason: String = "",
    val status: WhatsAppParseStatus = WhatsAppParseStatus.PENDING_REVIEW,
    val receivedAt: Long = System.currentTimeMillis()
)
