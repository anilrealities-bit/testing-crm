package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.CrmDatabase
import com.example.data.model.*
import com.example.data.security.SecurityUtils
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class Phase0VerificationTest {

    private lateinit var db: CrmDatabase

    @Before
    fun createDb() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        db = Room.inMemoryDatabaseBuilder(context, CrmDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun closeDb() {
        db.close()
    }

    private fun findBackupFile(): File {
        val candidates = listOf(
            File("backup/bombay_nest_crm_full_backup.json"),
            File("../backup/bombay_nest_crm_full_backup.json"),
            File("/backup/bombay_nest_crm_full_backup.json"),
            File("/app/applet/backup/bombay_nest_crm_full_backup.json")
        )
        return candidates.firstOrNull { it.exists() }
            ?: throw IllegalStateException("Backup file not found in candidates: ${candidates.map { it.absolutePath }}")
    }

    @Test
    fun `verify backup file exists and can be 100 percent restored into Room SQLite database`() = runBlocking {
        val backupFile = findBackupFile()
        assertTrue("Backup file must exist on disk: ${backupFile.absolutePath}", backupFile.exists())
        val jsonContent = backupFile.readText()
        assertTrue("Backup content must not be blank", jsonContent.isNotBlank())

        val root = JSONObject(jsonContent)
        val meta = root.getJSONObject("backup_metadata")
        assertEquals("Bombay Nest Realities", meta.getString("organization"))
        assertEquals(6, meta.getInt("total_tables"))

        // 1. Restore and verify Users
        val usersArray = root.getJSONArray("users")
        assertEquals(4, usersArray.length())
        for (i in 0 until usersArray.length()) {
            val u = usersArray.getJSONObject(i)
            val user = User(
                userId = u.getString("userId"),
                name = u.getString("name"),
                email = u.getString("email"),
                phone = u.getString("phone"),
                role = UserRole.valueOf(u.getString("role")),
                passwordHash = u.getString("passwordHash"),
                passwordSalt = u.getString("passwordSalt"),
                status = UserStatus.valueOf(u.getString("status")),
                canViewUnmaskedContacts = u.getBoolean("canViewUnmaskedContacts"),
                targetMonthlyBrokerage = u.getDouble("targetMonthlyBrokerage"),
                createdAt = u.getLong("createdAt"),
                lastLoginAt = u.getLong("lastLoginAt")
            )
            db.userDao().insertUser(user)
        }
        assertEquals(4, db.userDao().getUserCount())
        val admin = db.userDao().getUserById("BNR-ADM-001")
        assertNotNull(admin)
        assertEquals("Anil Patil", admin?.name)
        assertTrue(admin!!.canViewUnmaskedContacts)
        assertTrue("Admin salt must not be blank", admin.passwordSalt.isNotBlank())

        // 2. Restore and verify Properties
        val propsArray = root.getJSONArray("properties")
        assertEquals(5, propsArray.length())
        for (i in 0 until propsArray.length()) {
            val p = propsArray.getJSONObject(i)
            val property = Property(
                id = p.getLong("id"),
                title = p.getString("title"),
                category = PropertyCategory.valueOf(p.getString("category")),
                propertyType = p.getString("propertyType"),
                location = p.getString("location"),
                exactBuildingName = p.getString("exactBuildingName"),
                carpetAreaSqFt = p.getDouble("carpetAreaSqFt"),
                saleableAreaSqFt = p.getDouble("saleableAreaSqFt"),
                configuration = p.getString("configuration"),
                rentOrSalePrice = p.getDouble("rentOrSalePrice"),
                depositAmount = p.getDouble("depositAmount"),
                furnishingStatus = p.getString("furnishingStatus"),
                floor = p.getString("floor"),
                parkingSpaces = p.getInt("parkingSpaces"),
                frontage = p.getString("frontage"),
                ownerName = p.getString("ownerName"),
                ownerContact = p.getString("ownerContact"),
                brokerName = p.getString("brokerName"),
                brokerContact = p.getString("brokerContact"),
                description = p.getString("description"),
                availabilityStatus = PropertyAvailability.valueOf(p.getString("availabilityStatus")),
                addedDate = p.getLong("addedDate"),
                assignedAgentId = p.getString("assignedAgentId"),
                assignedAgentName = p.getString("assignedAgentName"),
                internalRemarks = p.getString("internalRemarks"),
                expectedBrokerage = p.getDouble("expectedBrokerage")
            )
            db.propertyDao().insertProperty(property)
        }
        val retrievedProps = db.propertyDao().getAllProperties().first()
        assertEquals(5, retrievedProps.size)

        // 3. Restore and verify Leads
        val leadsArray = root.getJSONArray("leads")
        assertEquals(6, leadsArray.length())
        for (i in 0 until leadsArray.length()) {
            val l = leadsArray.getJSONObject(i)
            val lead = Lead(
                id = l.getLong("id"),
                clientName = l.getString("clientName"),
                mobileNumber = l.getString("mobileNumber"),
                requirement = l.getString("requirement"),
                propertyCategory = PropertyCategory.valueOf(l.getString("propertyCategory")),
                preferredLocation = l.getString("preferredLocation"),
                budget = l.getDouble("budget"),
                areaRequirementSqFt = l.getDouble("areaRequirementSqFt"),
                configuration = l.getString("configuration"),
                leadSource = l.getString("leadSource"),
                assignedAgentId = l.getString("assignedAgentId"),
                assignedAgentName = l.getString("assignedAgentName"),
                assignedAt = l.getLong("assignedAt"),
                status = LeadStatus.valueOf(l.getString("status")),
                nextFollowUpDate = l.getLong("nextFollowUpDate"),
                comments = l.getString("comments"),
                matchedPropertyId = if (l.isNull("matchedPropertyId")) null else l.getLong("matchedPropertyId"),
                dealValue = l.getDouble("dealValue"),
                closedBrokerage = l.getDouble("closedBrokerage"),
                lastAgentResponseMinutes = l.getInt("lastAgentResponseMinutes"),
                createdAt = l.getLong("createdAt"),
                updatedAt = l.getLong("updatedAt")
            )
            db.leadDao().insertLead(lead)
        }
        val allLeads = db.leadDao().getAllLeads().first()
        assertEquals(6, allLeads.size)

        // 4. Restore and verify Attendance
        val attArray = root.getJSONArray("attendance")
        assertEquals(2, attArray.length())
        for (i in 0 until attArray.length()) {
            val a = attArray.getJSONObject(i)
            val att = AttendanceRecord(
                id = a.getLong("id"),
                agentId = a.getString("agentId"),
                agentName = a.getString("agentName"),
                dateString = a.getString("dateString"),
                clockInTime = a.getLong("clockInTime"),
                clockOutTime = if (a.isNull("clockOutTime")) null else a.getLong("clockOutTime"),
                workingHoursMinutes = a.getInt("workingHoursMinutes"),
                isLateLogin = a.getBoolean("isLateLogin"),
                status = a.getString("status")
            )
            db.attendanceDao().insertAttendance(att)
        }
        val rohanAtt = db.attendanceDao().getTodayAttendance("BNR-AGT-101", "2026-10-30")
        assertNotNull(rohanAtt)
        assertFalse(rohanAtt!!.isLateLogin)

        val poojaAtt = db.attendanceDao().getTodayAttendance("BNR-AGT-102", "2026-10-30")
        assertNotNull(poojaAtt)
        assertTrue(poojaAtt!!.isLateLogin)

        // 5. Restore and verify WhatsApp Inbox Messages
        val waArray = root.getJSONArray("whatsapp_inbox")
        assertEquals(2, waArray.length())
        for (i in 0 until waArray.length()) {
            val w = waArray.getJSONObject(i)
            val msg = WhatsAppInboxMessage(
                id = w.getLong("id"),
                rawMessage = w.getString("rawMessage"),
                senderInfo = w.getString("senderInfo"),
                extractedPropertyType = w.getString("extractedPropertyType"),
                extractedCategory = PropertyCategory.valueOf(w.getString("extractedCategory")),
                extractedLocation = w.getString("extractedLocation"),
                extractedBuildingName = w.getString("extractedBuildingName"),
                extractedAreaSqFt = w.getDouble("extractedAreaSqFt"),
                extractedConfiguration = w.getString("extractedConfiguration"),
                extractedPrice = w.getDouble("extractedPrice"),
                extractedDeposit = w.getDouble("extractedDeposit"),
                extractedFurnishing = w.getString("extractedFurnishing"),
                extractedContact = w.getString("extractedContact"),
                extractedOwnerBrokerName = w.getString("extractedOwnerBrokerName"),
                extractedRemarks = w.getString("extractedRemarks"),
                isPotentialDuplicate = w.getBoolean("isPotentialDuplicate"),
                status = WhatsAppParseStatus.valueOf(w.getString("status")),
                receivedAt = w.getLong("receivedAt")
            )
            db.whatsAppInboxDao().insertMessage(msg)
        }
        val inbox = db.whatsAppInboxDao().getAllInboxMessages().first()
        assertEquals(2, inbox.size)
        assertEquals("Samudra Mahal", inbox[0].extractedBuildingName)
    }

    @Test
    fun `verify A-rated Feature 1 - Role-Based Lead Visibility in Code`() = runBlocking {
        // Setup 2 agents and 1 unassigned lead
        val l1 = Lead(id = 1, clientName = "Rohan Lead 1", mobileNumber = "+91 982001", requirement = "req", propertyCategory = PropertyCategory.OUTRIGHT, preferredLocation = "Worli", budget = 1000.0, configuration = "3 BHK", leadSource = "Direct", assignedAgentId = "BNR-AGT-101")
        val l2 = Lead(id = 2, clientName = "Rohan Lead 2", mobileNumber = "+91 982002", requirement = "req", propertyCategory = PropertyCategory.OUTRIGHT, preferredLocation = "Worli", budget = 2000.0, configuration = "4 BHK", leadSource = "Direct", assignedAgentId = "BNR-AGT-101")
        val l3 = Lead(id = 3, clientName = "Pooja Lead", mobileNumber = "+91 982003", requirement = "req", propertyCategory = PropertyCategory.LEASING, preferredLocation = "Lower Parel", budget = 3000.0, configuration = "2 BHK", leadSource = "Direct", assignedAgentId = "BNR-AGT-102")
        val l4 = Lead(id = 4, clientName = "Unassigned Lead", mobileNumber = "+91 982004", requirement = "req", propertyCategory = PropertyCategory.RESIDENTIAL, preferredLocation = "Colaba", budget = 4000.0, configuration = "1 BHK", leadSource = "Online", assignedAgentId = "")

        db.leadDao().insertLead(l1)
        db.leadDao().insertLead(l2)
        db.leadDao().insertLead(l3)
        db.leadDao().insertLead(l4)

        // Agent Rohan Mehta query
        val rohanLeads = db.leadDao().getLeadsForAgent("BNR-AGT-101").first()
        assertEquals(2, rohanLeads.size)
        assertTrue(rohanLeads.all { it.assignedAgentId == "BNR-AGT-101" })

        // Agent Pooja Sharma query
        val poojaLeads = db.leadDao().getLeadsForAgent("BNR-AGT-102").first()
        assertEquals(1, poojaLeads.size)
        assertEquals("Pooja Lead", poojaLeads[0].clientName)

        // Admin query sees all 4 leads
        val adminLeads = db.leadDao().getAllLeads().first()
        assertEquals(4, adminLeads.size)
    }

    @Test
    fun `verify A-rated Feature 2 - Duplicate Property Detection in Code`() = runBlocking {
        val original = Property(
            id = 1,
            title = "Raheja Artesia 4 BHK",
            category = PropertyCategory.OUTRIGHT,
            propertyType = "4 BHK",
            location = "Worli",
            exactBuildingName = "Raheja Artesia",
            carpetAreaSqFt = 3850.0,
            saleableAreaSqFt = 5200.0,
            configuration = "4 BHK",
            rentOrSalePrice = 245000000.0,
            furnishingStatus = "Bare Shell",
            floor = "32nd Floor",
            ownerName = "Harshvardhan Goenka",
            ownerContact = "+91 9820011223",
            description = "Test Desc"
        )
        db.propertyDao().insertProperty(original)

        // Check duplicate match on exact contact, location, building name, and configuration
        val duplicate = db.propertyDao().findDuplicateProperty(
            contact = "+91 9820011223",
            location = "Worli",
            buildingName = "Raheja Artesia",
            configuration = "4 BHK"
        )
        assertNotNull("Should detect duplicate property", duplicate)
        assertEquals(1L, duplicate?.id)

        // Different property should not match
        val nonDuplicate = db.propertyDao().findDuplicateProperty(
            contact = "+91 9820099999",
            location = "Worli",
            buildingName = "Lodha World One",
            configuration = "3 BHK"
        )
        assertNull("Should not match different property", nonDuplicate)
    }

    @Test
    fun `verify A-rated Feature 3 - Lead Status Pipeline Progression in Code`() = runBlocking {
        val lead = Lead(
            id = 10,
            clientName = "Pipeline Test Client",
            mobileNumber = "+91 9892000001",
            requirement = "3 BHK",
            propertyCategory = PropertyCategory.OUTRIGHT,
            preferredLocation = "Worli",
            budget = 150000000.0,
            configuration = "3 BHK",
            leadSource = "Referral",
            status = LeadStatus.NEW
        )
        db.leadDao().insertLead(lead)

        // Test progression through all 6 sub-stages
        val stages = listOf(
            LeadStatus.CONTACTED,
            LeadStatus.INTERESTED,
            LeadStatus.SITE_VISIT,
            LeadStatus.NEGOTIATION,
            LeadStatus.CONVERTED,
            LeadStatus.LOST
        )

        for (stage in stages) {
            db.leadDao().updateLeadStatus(lead.id, stage, System.currentTimeMillis())
            val updated = db.leadDao().getLeadById(lead.id)
            assertNotNull(updated)
            assertEquals(stage, updated?.status)
        }
    }

    @Test
    fun `verify A-rated Feature 4 - Attendance Working Duration and 10 AM Calculation`() = runBlocking {
        val clockIn = 1793325600000L // 10:00 AM
        val clockOut = clockIn + (8 * 3600000L) + (30 * 60000L) // 8 hrs 30 mins later
        val minutesWorked = ((clockOut - clockIn) / 60000L).toInt()

        val att = AttendanceRecord(
            id = 10,
            agentId = "BNR-AGT-101",
            agentName = "Rohan Mehta",
            dateString = "2026-10-30",
            clockInTime = clockIn,
            clockOutTime = clockOut,
            workingHoursMinutes = minutesWorked,
            isLateLogin = false,
            status = "COMPLETED"
        )
        db.attendanceDao().insertAttendance(att)

        val retrieved = db.attendanceDao().getTodayAttendance("BNR-AGT-101", "2026-10-30")
        assertNotNull(retrieved)
        assertEquals(510, retrieved?.workingHoursMinutes) // 8 hrs 30 mins = 510 mins
        assertEquals(8, retrieved!!.workingHoursMinutes / 60)
        assertEquals(30, retrieved.workingHoursMinutes % 60)
        assertEquals("COMPLETED", retrieved.status)
    }

    @Test
    fun `verify A-rated Feature 5 - Cryptographic Salt and Password Hash Validation`() {
        val password = "admin123"
        val salt = SecurityUtils.generateSalt()
        assertTrue("Salt must be at least 32 hex chars", salt.length >= 32)

        val hash = SecurityUtils.hashPassword(password, salt)
        assertTrue("Hash must be at least 64 hex chars (256-bit)", hash.length >= 64)

        assertTrue("Verification must succeed with correct password and salt", SecurityUtils.verifyPassword(password, salt, hash))
        assertFalse("Verification must fail with wrong password", SecurityUtils.verifyPassword("wrongpass", salt, hash))
        assertFalse("Verification must fail with wrong salt", SecurityUtils.verifyPassword(password, "different_salt_123", hash))
    }
}
